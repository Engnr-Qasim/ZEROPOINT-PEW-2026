import { useEffect, useRef, useState } from 'react'
import { decodeRecords, recordChanges } from './cloudRecords'
import type { CloudState, WorkspaceData } from './cloudRecords'
import { api, CloudError, cloudSessionKey, rpc, watchRecords } from './cloudTransport'
import type { CloudAccess, Session } from './cloudTransport'

type SavedSession = { session: Session; expiresAt: number; workspace?: CloudAccess['workspace'] }

function loadSession(): SavedSession | undefined {
  try {
    if (!cloudSessionKey) return
    const saved = JSON.parse(window.sessionStorage.getItem(cloudSessionKey) ?? 'null')
    if (typeof saved?.session?.access_token === 'string' && Number.isFinite(saved.expiresAt)) return saved
  } catch { /* The browser may disable storage. */ }
}

function storeSession(saved?: SavedSession) {
  try {
    if (!cloudSessionKey) return
    if (saved) window.sessionStorage.setItem(cloudSessionKey, JSON.stringify(saved))
    else window.sessionStorage.removeItem(cloudSessionKey)
  } catch { /* Keep the current session in memory. */ }
}

function withExpiry(session: Session): SavedSession {
  return { session, expiresAt: Date.now() + (session.expires_in ?? 3600) * 1000 }
}

export async function readCloud(access: CloudAccess) {
  const state = await rpc<CloudState | null>('read_workspace_records', access)
  if (!state) throw new CloudError(403)
  return { state, data: decodeRecords(state.records) }
}

export function useCloudWorkspace() {
  const [saved, setSaved] = useState(loadSession)
  const [resume, setResume] = useState(() => Boolean(saved?.workspace))
  const [active, setActive] = useState<{ access: CloudAccess; snapshot: Awaited<ReturnType<typeof readCloud>> }>()
  const [status, setStatus] = useState('')
  const [error, setError] = useState('')
  const [lastSaved, setLastSaved] = useState<number>()
  const [lastRealtime, setLastRealtime] = useState<number>()
  const [readFailed, setReadFailed] = useState(false)
  const [online, setOnline] = useState(() => navigator.onLine)
  const [saving, setSaving] = useState(false)
  const busy = useRef(false)
  const generation = useRef(0)
  const latestSession = useRef(saved?.session)
  const access = active?.access
  const session = saved?.session
  const expiresAt = saved?.expiresAt ?? 0

  useEffect(() => {
    const update = () => setOnline(navigator.onLine)
    window.addEventListener('online', update)
    window.addEventListener('offline', update)
    return () => {
      window.removeEventListener('online', update)
      window.removeEventListener('offline', update)
    }
  }, [])

  useEffect(() => { storeSession(saved) }, [saved])

  useEffect(() => {
    if (!session) return
    let stopped = false
    const controller = new AbortController()
    const token = session.refresh_token
    const clearExpired = () => {
      if (latestSession.current !== session) return
      latestSession.current = undefined
      storeSession()
      setSaved(undefined)
      setResume(false)
      setActive(undefined)
      setError('Your session expired. Sign in again to reconnect.')
    }
    let renewal = window.setTimeout(renew, Math.max(0, expiresAt - Date.now() - (token ? 60000 : 0)))
    function renew() {
      if (!token) { clearExpired(); return }
      void api<Session>('/auth/v1/token?grant_type=refresh_token', undefined, {
        method: 'POST', body: JSON.stringify({ refresh_token: token }), signal: controller.signal,
      }).then(next => {
        if (stopped || latestSession.current !== session) return
        latestSession.current = next
        setSaved(previous => previous && previous.session === session ? { ...withExpiry(next), workspace: previous.workspace } : previous)
        setActive(previous => previous && previous.access.session === session ? { ...previous, access: { ...previous.access, session: next } } : previous)
        setError(previous => previous === 'Session renewal failed. Retrying the connection.' ? '' : previous)
      }).catch(failure => {
        if (stopped) return
        if (failure instanceof CloudError && [400, 401, 403].includes(failure.status)) clearExpired()
        else {
          const remaining = expiresAt - Date.now()
          if (remaining <= 0) { clearExpired(); return }
          setError('Session renewal failed. Retrying the connection.')
          renewal = window.setTimeout(renew, Math.min(remaining, 15000))
        }
      })
    }
    return () => { stopped = true; window.clearTimeout(renewal); controller.abort() }
  }, [session, expiresAt])

  useEffect(() => {
    if (!resume || !saved?.workspace || (saved.session.refresh_token && saved.expiresAt <= Date.now() + 60000)) return
    let stopped = false
    const restored = { workspace: saved.workspace, session: saved.session }
    void readCloud(restored).then(snapshot => {
      if (!stopped) setActive({ access: restored, snapshot })
    }).catch(failure => {
      if (!stopped) {
        setError(failure instanceof Error ? failure.message : 'The private workspace could not be restored.')
        if (failure instanceof CloudError && failure.status === 403) setSaved({ ...saved, workspace: undefined })
      }
    }).finally(() => { if (!stopped) setResume(false) })
    return () => { stopped = true }
  }, [resume, saved])

  useEffect(() => {
    if (!access) return
    let stopped = false, reading = false, again = false
    async function refresh() {
      if (!access || stopped || busy.current) return
      if (reading) { again = true; return }
      reading = true
      const version = generation.current
      try {
        const snapshot = await readCloud(access)
        if (!stopped && version === generation.current && !busy.current) {
          setReadFailed(false)
          setActive(previous => {
            if (previous?.access !== access) return previous
            const before = previous.snapshot.state, after = snapshot.state
            const unchanged = before.role === after.role && before.activity[0]?.id === after.activity[0]?.id &&
              before.records.length === after.records.length &&
              before.records.every((row, index) => row.revision === after.records[index].revision)
            return unchanged ? previous : { access, snapshot }
          })
        }
      } catch (failure) {
        if (!stopped && version === generation.current) {
          setReadFailed(true)
          if (failure instanceof CloudError && [401, 403].includes(failure.status)) {
            setActive(previous => previous?.access === access ? undefined : previous)
            setSaved(previous => previous && { ...previous, workspace: undefined })
          }
          setError(failure instanceof Error ? failure.message : 'Cloud workspace could not be refreshed.')
        }
      } finally {
        reading = false
        if (again) { again = false; void refresh() }
      }
    }
    const stop = watchRecords(access, setStatus, source => {
      if (source === 'realtime') setLastRealtime(Date.now())
      void refresh()
    })
    return () => { stopped = true; stop() }
  }, [access])

  return {
    active, status, error, saving, online, readFailed, lastSaved, lastRealtime, restoring: resume, session,
    signIn(session: Session) {
      latestSession.current = session
      setSaved(withExpiry(session))
    },
    signOut() {
      generation.current++
      latestSession.current = undefined
      storeSession()
      setSaved(undefined)
      setResume(false)
      setActive(undefined)
      setError('')
    },
    open(next: CloudAccess, snapshot: Awaited<ReturnType<typeof readCloud>>) {
      const session = latestSession.current
      if (!session) return
      generation.current++
      setError('')
      setReadFailed(false)
      setLastSaved(undefined)
      setLastRealtime(undefined)
      setSaved(previous => ({ ...(previous ?? withExpiry(next.session)), workspace: next.workspace }))
      setActive({ access: { ...next, session }, snapshot })
    },
    exit() {
      generation.current++
      setSaved(previous => previous && { ...previous, workspace: undefined })
      setResume(false)
      setActive(undefined)
      setError('')
    },
    async persist(next: WorkspaceData) {
      if (!online || !active || busy.current || active.snapshot.state.role === 'viewer') return false
      const changes = recordChanges(active.snapshot.state.records, next)
      if (!changes.length) return true
      const version = ++generation.current
      busy.current = true
      setSaving(true)
      setError('')
      try {
        await rpc('write_workspace_records', active.access, { changes })
        if (version === generation.current) setLastSaved(Date.now())
        return true
      } catch (failure) {
        if (version === generation.current) setError(failure instanceof CloudError ? failure.message : 'Save could not be confirmed. Review the synced records before retrying.')
        return false
      } finally {
        try {
          const session = latestSession.current
          if (session && version === generation.current) {
            const snapshot = await readCloud({ ...active.access, session })
            if (version === generation.current) {
              setReadFailed(false)
              setActive(previous => previous?.access.workspace.id === active.access.workspace.id ? { ...previous, snapshot } : previous)
            }
          }
        } catch {
          if (version === generation.current) setReadFailed(true)
        } finally {
          busy.current = false
          setSaving(false)
        }
      }
    },
  }
}
