import type { ProfileFields } from './profile.ts'

const env = (import.meta as ImportMeta & { env?: Record<string, string | undefined> }).env ?? {}
const key = env.VITE_SUPABASE_PUBLISHABLE_KEY
const endpoint = (() => {
  try {
    const url = new URL(env.VITE_SUPABASE_URL ?? '')
    if (url.protocol === 'https:' && !url.username && !url.password && url.pathname === '/' && !url.search && !url.hash) return url.origin
  } catch { /* Local mode is available without a valid endpoint. */ }
})()
const validKey = (() => {
  if (key?.startsWith('sb_publishable_')) return true
  try { return key && JSON.parse(atob(key.split('.')[1].replace(/-/g, '+').replace(/_/g, '/'))).role === 'anon' } catch { return false }
})()
export const configured = Boolean(endpoint && validKey)
export const cloudSessionKey = configured ? 'zp-cloud-session:' + endpoint : undefined
export type Session = { access_token: string; refresh_token?: string; expires_in?: number; user?: { id?: string; email?: string; user_metadata?: Partial<ProfileFields> } }
export type CloudAccess = { workspace: { id: string; name: string }; session: Session }

export class CloudError extends Error {
  readonly status: number
  readonly code?: string
  readonly retryAfterSeconds?: number
  constructor(status: number, code?: string, retryAfterSeconds?: number) {
    super(code === '40001' ? 'A record changed in another session. Review the refreshed value and try again.'
      : status === 401 ? 'Your session expired. Sign in again to reconnect.'
      : status === 403 ? 'Your account does not have permission for this operation.'
      : code === '23503' ? 'A record references an organization that is missing or still in use.'
      : code === '23514' || code === '22023' ? 'The database rejected an invalid record or oversized change.'
      : 'Supabase request failed (' + status + '). Check the account, workspace, and migrations.')
    this.status = status
    this.code = code
    this.retryAfterSeconds = retryAfterSeconds
  }
}

export function realtimeSignal(message: string, topic: string, joinRef: string | null, pendingHeartbeat: string | null) {
  const [, ref, channel, type, payload] = JSON.parse(message)
  if (channel === 'phoenix' && type === 'phx_reply' && pendingHeartbeat !== null && ref === pendingHeartbeat) return 'heartbeat'
  if (channel !== topic) return
  if (type === 'phx_reply' && ref === joinRef && (payload?.status !== 'ok' || !payload.response?.postgres_changes?.length)) return 'retry'
  if (type === 'system' && payload?.extension === 'postgres_changes') return payload.status === 'ok' ? 'connected' : 'retry'
  if (type === 'postgres_changes') return 'updated'
  if (type === 'phx_error' || type === 'phx_close') return 'retry'
}

export async function api<T>(path: string, token?: string, options?: RequestInit): Promise<T> {
  if (!configured || !key || !endpoint) throw new Error('Supabase environment variables are missing or invalid.')
  const timeout = AbortSignal.timeout(12000)
  const signal = options?.signal ? AbortSignal.any([options.signal, timeout]) : timeout
  const response = await fetch(endpoint + path, { ...options, signal, headers: { apikey: key, 'Content-Type': 'application/json', ...(token ? { Authorization: 'Bearer ' + token } : {}), ...options?.headers } })
  if (!response.ok) {
    const body = await response.json().catch(() => null)
    const retry = response.headers.get('Retry-After')
    const seconds = retry && (/^\d+$/.test(retry) ? Number(retry) : Math.ceil((Date.parse(retry) - Date.now()) / 1000))
    throw new CloudError(response.status, body?.code ?? body?.error_code, typeof seconds === 'number' && Number.isFinite(seconds) && seconds > 0 ? seconds : undefined)
  }
  const body = await response.text()
  return body ? JSON.parse(body) as T : undefined as T
}

export function rpc<T>(name: string, access: CloudAccess, args = {}) {
  return api<T>('/rest/v1/rpc/' + name, access.session.access_token, {
    method: 'POST', body: JSON.stringify({ target_workspace: access.workspace.id, ...args }),
  })
}

export function watchRecords(access: CloudAccess, onStatus: (text: string) => void, onChange: (source: 'realtime' | 'check') => void) {
  const url = new URL('/realtime/v1/websocket', endpoint)
  url.protocol = 'wss:'
  url.searchParams.set('apikey', key ?? '')
  url.searchParams.set('vsn', '2.0.0')
  const topic = 'realtime:records-' + access.workspace.id
  let socket: WebSocket | undefined
  let reconnect = 0, heartbeat = 0, watchdog = 0, attempt = 0, reference = 0
  let stopped = false

  function scheduleReconnect() {
    if (stopped) return
    onStatus('Realtime disconnected · checking for updates')
    reconnect = window.setTimeout(connect, Math.min(30000, 1000 * 2 ** Math.min(attempt++, 5)))
  }
  function connect() {
    let connection: WebSocket
    try { connection = new WebSocket(url) } catch { scheduleReconnect(); return }
    socket = connection
    const send = (join: string | null, channel: string, event: string, payload: object) => {
      const ref = String(++reference)
      connection.send(JSON.stringify([event === 'phx_join' ? ref : join, ref, channel, event, payload]))
      return ref
    }
    let joinRef: string | null = null, pendingHeartbeat: string | null = null
    onStatus(attempt ? 'Reconnecting to Realtime…' : 'Connecting to Realtime…')
    watchdog = window.setTimeout(() => connection.close(), 12000)
    connection.onopen = () => {
      joinRef = send(null, topic, 'phx_join', { config: { broadcast: { ack: false }, presence: { key: '' }, postgres_changes: [{ event: 'INSERT', schema: 'public', table: 'audit_logs', filter: 'workspace_id=eq.' + access.workspace.id }] }, access_token: access.session.access_token })
      heartbeat = window.setInterval(() => {
        if (pendingHeartbeat || connection.readyState !== WebSocket.OPEN) { connection.close(); return }
        pendingHeartbeat = send(null, 'phoenix', 'heartbeat', {})
      }, 20000)
    }
    connection.onmessage = event => {
      try {
        const signal = realtimeSignal(event.data, topic, joinRef, pendingHeartbeat)
        if (signal === 'heartbeat') pendingHeartbeat = null
        if (signal === 'connected') {
          window.clearTimeout(watchdog)
          attempt = 0
          onStatus('Realtime connected')
          onChange('check')
        }
        if (signal === 'updated') onChange('realtime')
        if (signal === 'retry') connection.close()
      } catch { connection.close() }
    }
    connection.onerror = () => connection.close()
    connection.onclose = () => {
      window.clearInterval(heartbeat)
      window.clearTimeout(watchdog)
      scheduleReconnect()
    }
  }
  connect()
  const poll = window.setInterval(() => onChange('check'), 15000)
  return () => {
    stopped = true
    window.clearTimeout(reconnect)
    window.clearTimeout(watchdog)
    window.clearInterval(heartbeat)
    window.clearInterval(poll)
    if (socket) { socket.onopen = null; socket.onmessage = null; socket.onerror = null; socket.onclose = null; socket.close() }
  }
}
