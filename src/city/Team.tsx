import { useEffect, useRef, useState } from 'react'
import { Button } from '../components/ui/button'
import { Card } from '../components/ui/card'
import { LoadingRows } from '../components/ui/loading'
import { api } from './cloudTransport'
import type { CloudAccess } from './cloudTransport'

type Member = { user_id: string; role: 'owner' | 'editor' | 'viewer' }

export function Team({ access, owner, role, connection }: { access?: CloudAccess; owner: boolean; role?: string; connection?: string }) {
  const [members, setMembers] = useState<Member[]>()
  const [message, setMessage] = useState('')
  const [problem, setProblem] = useState(false)
  const [busy, setBusy] = useState(false)
  const [remove, setRemove] = useState('')
  const inFlight = useRef(false)
  const workspaceId = access?.workspace.id
  const token = access?.session.access_token
  const route = '/rest/v1/workspace_members?workspace_id=eq.' + encodeURIComponent(workspaceId ?? '')
  useEffect(() => {
    if (!token || !workspaceId) return
    const controller = new AbortController()
    void api<Member[]>(route + '&select=user_id,role&order=role,user_id', token, { signal: controller.signal }).then(rows => {
      if (!controller.signal.aborted) setMembers(rows)
    }).catch(() => {
      if (!controller.signal.aborted) { setProblem(true); setMessage('Workspace memberships could not be loaded.') }
    })
    return () => controller.abort()
  }, [route, token, workspaceId])

  async function change(method: 'POST' | 'PATCH' | 'DELETE', userId: string, role?: 'editor' | 'viewer') {
    if (!owner || !token || !workspaceId || inFlight.current) return
    inFlight.current = true
    setBusy(true); setMessage(''); setProblem(false)
    try {
      const path = method === 'POST' ? '/rest/v1/workspace_members' : route + '&user_id=eq.' + encodeURIComponent(userId)
      const rows = await api<Member[]>(path, token, {
        method, headers: { Prefer: 'return=representation' },
        body: method === 'DELETE' ? undefined : JSON.stringify(method === 'POST' ? { workspace_id: workspaceId, user_id: userId, role } : { role }),
      })
      if (!rows?.length) throw Error('Membership changed or your account no longer has permission.')
      setMembers(await api<Member[]>(route + '&select=user_id,role&order=role,user_id', token))
      setRemove(''); setMessage('Workspace membership updated.')
    } catch (error) { setProblem(true); setMessage(error instanceof Error ? error.message : 'Membership could not be updated.') }
    finally { inFlight.current = false; setBusy(false) }
  }
  return <div className="city-stack"><div className="page-heading"><div><h1>Team Management</h1><p>Review who can view or edit this private workspace.</p></div></div>
    {!access ? <Card className="city-padding"><p>Open a private workspace to manage its members.</p><Button asChild><a href="#/sign-in">Open private workspace</a></Button></Card> : <Card className="city-padding city-stack">
      <div className="visual-header"><h2>{access.workspace.name}</h2><span className="pill">{role}</span></div>
      <p role="status">{connection || 'Connecting to Realtime…'}</p>
      {owner && <form className="city-filters" onSubmit={event => {
        event.preventDefault()
        const data = new FormData(event.currentTarget)
        void change('POST', String(data.get('user')).trim(), data.get('role') === 'editor' ? 'editor' : 'viewer')
      }}><label>Existing account user ID<input name="user" required pattern="[A-Fa-f0-9]{8}-[A-Fa-f0-9]{4}-[A-Fa-f0-9]{4}-[A-Fa-f0-9]{4}-[A-Fa-f0-9]{12}" title="Supabase user UUID"/></label><label>Role<select name="role"><option value="viewer">Viewer</option><option value="editor">Editor</option></select></label><Button type="submit" disabled={busy}>Add member</Button></form>}
      {message && <p role={problem ? 'alert' : 'status'}>{message}</p>}
      {members ? <div className="table-scroll" tabIndex={0} role="region" aria-label="Workspace members"><table className="data-table"><thead><tr><th scope="col">Account ID</th><th scope="col">Role</th><th scope="col">Access</th></tr></thead><tbody>{members.map(member => <tr key={member.user_id}><th scope="row">{member.user_id}</th><td>{member.role}</td><td>{owner && member.role !== 'owner' ? remove === member.user_id ? <><Button disabled={busy} onClick={() => void change('DELETE', member.user_id)}>Confirm removal</Button><Button onClick={() => setRemove('')}>Cancel</Button></> : <><Button disabled={busy} onClick={() => void change('PATCH', member.user_id, member.role === 'editor' ? 'viewer' : 'editor')}>Make {member.role === 'editor' ? 'viewer' : 'editor'}</Button><Button disabled={busy} onClick={() => setRemove(member.user_id)}>Remove access</Button></> : 'Managed by the workspace owner'}</td></tr>)}</tbody></table></div> : !problem && <LoadingRows label="Loading members"/>}
    </Card>}
  </div>
}
