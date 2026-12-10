import { useEffect, useRef, useState } from 'react'
import type { FormEvent } from 'react'
import { ArrowLeft, ArrowRight, Building2, Crosshair, Eye, EyeOff, KeyRound, LockKeyhole, Mail, Plus, Search, ShieldCheck, UserRound } from 'lucide-react'
import { Button } from '../components/ui/button'
import { SecurityArt } from './SecurityArt'
import { Provenance } from '../components/ui/provenance'
import { validateModel } from './engine'
import { recordChanges } from './cloudRecords'
import type { WorkspaceData } from './cloudRecords'
import { api, configured, rpc } from './cloudTransport'
import type { CloudAccess, Session } from './cloudTransport'
import { readCloud } from './useCloudWorkspace'
import { authMessage, clearConfirmationToken, clearRecoveryToken, getConfirmationToken, getRecoveryToken } from './authFlow'
import { profileFields } from './profile'
import type { ProfileFields } from './profile'

export { configured }
type Workspace = CloudAccess['workspace']

function AuthBrand() {
  return <a className="auth-brand" href="#/" aria-label="ZEROPOINT home"><Crosshair size={23}/> ZERO<span>POINT</span></a>
}

function ProfileInputs({ initial }: { initial?: Partial<ProfileFields> }) {
  return <><div className="auth-name-row">
    <label className="auth-standard">First name<input name="first_name" autoComplete="given-name" required maxLength={60} defaultValue={initial?.first_name}/></label>
    <label className="auth-standard">Last name<input name="last_name" autoComplete="family-name" required maxLength={60} defaultValue={initial?.last_name}/></label>
  </div><label className="auth-standard">Username<input name="username" autoComplete="username" required pattern="[a-zA-Z0-9_]{3,24}" maxLength={24} defaultValue={initial?.username} aria-describedby="username-help"/><small id="username-help">3–24 letters, numbers, or underscores. Use your email to sign in.</small></label></>
}

function AuthFields({ mode, email }: { mode: string; email?: string }) {
  const [visible, setVisible] = useState(false)
  const [password, setPassword] = useState('')
  const [confirmation, setConfirmation] = useState('')
  const signup = mode === 'create-workspace', reset = mode === 'reset-password'
  const newPassword = signup || reset
  const strength = Number(password.length >= 8) + Number(password.length >= 12) + Number(/[A-Z]/.test(password) && /[a-z]/.test(password)) + Number(/[0-9]/.test(password) && /[^\w]/.test(password))
  return <>
    {signup && <ProfileInputs/>}
    {!reset && <label className="auth-field"><Mail size={17}/><input required name="email" type="email" autoComplete="email" placeholder=" " defaultValue={email}/><span>Email address</span></label>}
    {mode !== 'forgot-password' && mode !== 'verify-email' && <div className="auth-password"><label className="auth-field"><LockKeyhole size={17}/><input required name="password" type={visible ? 'text' : 'password'} autoComplete={newPassword ? 'new-password' : 'current-password'} minLength={newPassword ? 8 : undefined} placeholder=" " value={password} onChange={event => setPassword(event.target.value)}/><span>{reset ? 'New password' : 'Password'}</span></label><button type="button" title={visible ? 'Hide password' : 'Show password'} aria-label={visible ? 'Hide password' : 'Show password'} aria-pressed={visible} onClick={() => setVisible(value => !value)}>{visible ? <EyeOff size={17}/> : <Eye size={17}/>}</button></div>}
    {newPassword && <>
      <div className="auth-strength"><progress aria-label="Estimated password strength" value={strength} max={4}/><small>{password.length < 8 ? 'Use at least 8 characters.' : ['','Basic strength','Moderate strength','Strong','Very strong'][strength]}</small></div>
      <label className="auth-field"><KeyRound size={17}/><input required name="confirmation" type={visible ? 'text' : 'password'} autoComplete="new-password" placeholder=" " value={confirmation} aria-invalid={Boolean(confirmation && confirmation !== password)} aria-describedby="auth-match" onChange={event => setConfirmation(event.target.value)}/><span>Confirm password</span></label>
      <small id="auth-match" aria-live="polite">{confirmation ? confirmation === password ? 'Passwords match.' : 'Passwords do not match.' : ''}</small>
    </>}
  </>
}

export function Cloud({ mode, data, current, workspaceStatus, session: token, onSignIn, onSignOut, onOpen, onExit }: {
  mode: string; data: WorkspaceData; current?: CloudAccess; session?: Session
  workspaceStatus?: { role: string; sync: string; activity?: string }
  onSignIn: (session: Session) => void; onSignOut: () => void
  onOpen: (access: CloudAccess, snapshot: Awaited<ReturnType<typeof readCloud>>) => void; onExit: () => void
}) {
  const [workspaces, setWorkspaces] = useState<Workspace[]>(current ? [current.workspace] : [])
  const [selected, setSelected] = useState(current?.workspace.id ?? '')
  const [status, setStatus] = useState('')
  const [busy, setBusy] = useState(false)
  const [problem, setProblem] = useState(false)
  const [completion, setCompletion] = useState<'session' | 'email'>()
  const [confirmation, setConfirmation] = useState(getConfirmationToken)
  const [awaitingEmail, setAwaitingEmail] = useState(false)
  const [connection, setConnection] = useState(configured ? 'Checking connection' : 'Local demo available')
  const [query, setQuery] = useState('')
  const [creating, setCreating] = useState(false)
  const [email, setEmail] = useState('')
  const [profile, setProfile] = useState<Session['user']>()
  const [editingProfile, setEditingProfile] = useState(false)
  const inFlight = useRef(false)
  useEffect(() => {
    if (!configured) return
    let active = true
    void api('/auth/v1/settings').then(() => { if (active) setConnection('Supabase connected') }).catch(() => { if (active) setConnection('Connection unavailable') })
    return () => { active = false }
  }, [])
  useEffect(() => {
    if (!configured || !confirmation || mode !== 'verify-email') return
    const controller = new AbortController()
    void api<{ email_confirmed_at?: string }>('/auth/v1/user', confirmation, { signal: controller.signal }).then(user => {
      if (controller.signal.aborted) return
      if (user.email_confirmed_at) setCompletion('email')
      else { setProblem(true); setStatus('Your email is still awaiting confirmation. Request a new link below.') }
    }).catch(error => {
      if (controller.signal.aborted) return
      setProblem(true)
      setStatus(authMessage(error))
    }).finally(() => {
      if (controller.signal.aborted) return
      clearConfirmationToken()
      setConfirmation(undefined)
    })
    return () => controller.abort()
  }, [confirmation, mode])
  const workspace = workspaces.find(item => item.id === selected)
  useEffect(() => {
    if (!token || ['verify-email', 'forgot-password', 'reset-password'].includes(mode)) return
    const controller = new AbortController()
    void api<Workspace[]>('/rest/v1/workspaces?select=id,name&order=name', token.access_token, { signal: controller.signal }).then(rows => {
      if (controller.signal.aborted) return
      setWorkspaces(rows)
      setSelected(previous => rows.some(row => row.id === previous) ? previous : rows[0]?.id ?? '')
    }).catch(error => {
      if (controller.signal.aborted) return
      setProblem(true)
      setStatus(error instanceof Error ? error.message : 'The workspace list could not be loaded.')
    })
    return () => controller.abort()
  }, [mode, token])
  async function action(work: () => Promise<void>, authentication = false) {
    if (inFlight.current) return
    inFlight.current = true
    setBusy(true)
    setStatus('')
    setProblem(false)
    try { await work() } catch (error) {
      setProblem(true)
      setStatus(authentication ? authMessage(error) : error instanceof Error ? error.message : 'Workspace request failed.')
    } finally { inFlight.current = false; setBusy(false) }
  }
  async function list(next: Session) {
    const rows = await api<Workspace[]>('/rest/v1/workspaces?select=id,name&order=name', next.access_token)
    setWorkspaces(rows)
    setSelected(previous => rows.some(row => row.id === previous) ? previous : rows[0]?.id ?? '')
  }
  function authenticate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    const signup = mode === 'create-workspace'
    const reset = mode === 'reset-password'
    const password = String(form.get('password') ?? '')
    if ((signup || reset) && password !== form.get('confirmation')) { setProblem(true); setStatus('Passwords do not match.'); return }
    const email = String(form.get('email') ?? '').trim()
    const fields = signup ? profileFields(form) : undefined
    if (signup && !fields) { setProblem(true); setStatus('Enter your first and last names and a valid username.'); return }
    const redirect = encodeURIComponent(window.location.origin + window.location.pathname)
    void action(async () => {
      if (mode === 'verify-email') {
        await api('/auth/v1/resend?redirect_to=' + redirect, undefined, { method: 'POST', body: JSON.stringify({ type: 'signup', email }) })
        setStatus('If your account is awaiting confirmation, check your inbox and spam folder for a new link.')
        return
      }
      if (mode === 'forgot-password') {
        await api('/auth/v1/recover?redirect_to=' + redirect, undefined, { method: 'POST', body: JSON.stringify({ email }) })
        setStatus('If an account exists for this email, you’ll receive a password reset link. Check your inbox and spam folder.')
        return
      }
      if (reset) {
        const recovery = getRecoveryToken()
        if (!recovery) { setProblem(true); setStatus('Request a new recovery link to reset your password.'); return }
        await api('/auth/v1/user', recovery, { method: 'PUT', body: JSON.stringify({ password }) })
        clearRecoveryToken()
        await api('/auth/v1/logout?scope=local', recovery, { method: 'POST' }).catch(() => undefined)
        onSignOut()
        setProfile(undefined)
        setEditingProfile(false)
        window.location.hash = '#/sign-in'
        setStatus('Password updated. Sign in with your new password.')
        return
      }
      const next = await api<Session>(signup ? '/auth/v1/signup?redirect_to=' + redirect : '/auth/v1/token?grant_type=password', undefined, {
        method: 'POST', body: JSON.stringify({ email, password, ...(fields ? { data: fields } : {}) }),
      })
      if (!next.access_token) {
        if (!signup) throw new Error('No sign-in session returned')
        setEmail(email)
        setAwaitingEmail(true)
        window.location.hash = '#/verify-email'
        return
      }
      setCompletion('session')
      onSignIn(next)
      setProfile(next.user)
      setStatus('Signed in. Choose or create a workspace.')
    }, true)
  }
  function open(source?: 'local' | 'legacy') {
    if (!workspace || !token) return
    void action(async () => {
      const access = { workspace, session: token }
      let snapshot = await readCloud(access)
      if (source) {
        if (snapshot.state.records.length || snapshot.state.activity.length) throw new Error('Import is available for an empty workspace that has no record history.')
        let input = data
        if (source === 'legacy') {
          const rows = await api<Array<{ snapshot: WorkspaceData }>>('/rest/v1/workspace_snapshots?select=snapshot&workspace_id=eq.' + workspace.id, token.access_token)
          if (!rows[0]) throw new Error('This workspace has no legacy snapshot.')
          input = rows[0].snapshot
          validateModel(input.model)
          if (!Array.isArray(input.runs) || !Array.isArray(input.incidents)) throw new Error('Legacy snapshot has an invalid format.')
        }
        const changes = recordChanges([], input)
        if (changes.length) await rpc('write_workspace_records', access, { changes, require_empty: true })
        snapshot = await readCloud(access)
      }
      onOpen(access, snapshot)
      window.location.hash = '#/overview'
    })
  }
  const feedback = status && <p className="auth-feedback" data-error={problem} role={problem ? 'alert' : 'status'}>{status}</p>
  const reset = mode === 'reset-password', forgot = mode === 'forgot-password', signup = mode === 'create-workspace', verification = mode === 'verify-email'
  const title = reset ? 'Set a new password' : forgot ? 'Recover your access' : verification ? 'Confirm your email' : signup ? 'Create your ZEROPOINT account' : 'Welcome back'
  const welcome = mode === 'auth'
  const signedIn = completion === 'session' && Boolean(token) && !reset && !forgot && !verification && !welcome
  const emailConfirmed = completion === 'email' && verification
  function signOut() {
    if (!token) return
    void action(async () => {
      onSignOut()
      setProfile(undefined)
      setEditingProfile(false)
      setWorkspaces([])
      setSelected('')
      setQuery('')
      setCreating(false)
      await api('/auth/v1/logout?scope=local', token.access_token, { method: 'POST' })
      setStatus('Signed out of this workspace.')
    })
  }
  const account = profile ?? token?.user
  if (token && !signedIn && !welcome && !reset && !forgot && !verification) return <section className="auth-shell workspace-picker">
    <header className="auth-workspace-nav"><AuthBrand/><details className="auth-profile"><summary><UserRound size={16}/> {account?.user_metadata?.display_name || account?.email || 'Your account'}</summary><div className="auth-profile-menu"><Button disabled={busy} onClick={() => void action(async () => {
      setProfile(await api<Session['user']>('/auth/v1/user', token.access_token))
      setEditingProfile(true)
    }, true)}>Profile settings</Button><Button disabled={busy} onClick={signOut}>Sign out</Button></div></details></header>
    <div className="auth-workspace-content">
      {editingProfile && <section className="panel auth-profile-settings" aria-labelledby="profile-title"><h2 id="profile-title">Profile settings</h2><p>{account?.email}</p><form className="auth-form" onSubmit={event => {
        event.preventDefault()
        const fields = profileFields(new FormData(event.currentTarget))
        if (!fields) { setProblem(true); setStatus('Enter your first and last names and a valid username.'); return }
        void action(async () => {
          setProfile(await api<Session['user']>('/auth/v1/user', token.access_token, { method: 'PUT', body: JSON.stringify({ data: fields }) }))
          setEditingProfile(false)
          setStatus('Profile saved.')
        }, true)
      }}>{account?.id && <p>Account ID for workspace sharing <code>{account.id}</code></p>}<ProfileInputs initial={account?.user_metadata}/><div className="city-filters"><Button variant="primary" type="submit" disabled={busy}>Save profile</Button><Button type="button" disabled={busy} onClick={() => setEditingProfile(false)}>Cancel</Button><a href="#/forgot-password">Reset password</a></div></form></section>}
      <div className="auth-workspace-title"><div><p className="auth-eyebrow">PRIVATE WORKSPACES</p><h1>Intelligence Workspaces</h1><p>Open a workspace to explore your model and coordinate response.</p></div><div className="city-filters"><Provenance kind="private"/><Button variant="primary" disabled={busy} onClick={() => setCreating(value => !value)} aria-expanded={creating}><Plus size={16}/> Create New Workspace</Button></div></div>
      {creating && <form className="auth-create" onSubmit={event => {
        event.preventDefault()
        const name = String(new FormData(event.currentTarget).get('workspace')).trim()
        if (!name) return
        void action(async () => {
          const id = await api<string>('/rest/v1/rpc/create_workspace', token.access_token, { method: 'POST', body: JSON.stringify({ workspace_name: name }) })
          await list(token); setSelected(id); setCreating(false); setQuery(''); setStatus('Workspace created. Open it empty or copy your local demo records.')
        })
      }}><label className="auth-field"><Building2 size={17}/><input name="workspace" maxLength={100} required placeholder=" "/><span>Workspace name</span></label><Button type="submit" disabled={busy}>Create private workspace</Button></form>}
      {feedback}
      <div className="auth-workspace-tools"><label className="auth-field"><Search size={17}/><input type="search" value={query} onChange={event => setQuery(event.target.value)} placeholder=" "/><span>Search workspaces</span></label>
        <Button disabled={busy} onClick={() => void action(() => list(token))}>Refresh workspace list</Button>
      </div>
      <div className="auth-workspace-grid">{workspaces.filter(item => item.name.toLowerCase().includes(query.trim().toLowerCase())).map(item => {
        const status = item.id === current?.workspace.id ? workspaceStatus : undefined
        return <button type="button" key={item.id} className="auth-workspace-card" disabled={busy} aria-pressed={item.id === selected} onClick={() => setSelected(item.id)}>
          <span className="auth-tile"><Building2 size={21}/></span><strong>{item.name}</strong><span>Private workspace{status && ' · ' + status.role}</span>
          {status?.sync && <span>{status.sync}</span>}
          {status?.activity && <span>Last activity · {new Date(status.activity).toLocaleString()}</span>}
        </button>
      })}</div>
      {!workspaces.length ? <p className="auth-empty">No private workspaces yet. Create one to get started.</p> : !workspaces.some(item => item.name.toLowerCase().includes(query.trim().toLowerCase())) && <p className="auth-empty">No workspaces match your search.</p>}
      {workspace && <div className="auth-workspace-actions"><strong>{workspace.name}</strong><div className="city-filters"><Button disabled={busy} variant="primary" onClick={() => open()}>Open live workspace <ArrowRight size={16}/></Button><Button disabled={busy} onClick={() => open('local')}>Copy local demo into empty workspace</Button><Button disabled={busy} onClick={() => open('legacy')}>Import legacy snapshot once</Button></div></div>}
      <a className="auth-local-link" href="#/overview" onClick={onExit}>Open local demo workspace <ArrowRight size={15}/></a>
    </div>
  </section>
  const centered = welcome || verification || forgot || reset || signedIn || emailConfirmed
  const art = signedIn || emailConfirmed ? 'success' : welcome ? 'welcome' : verification ? 'mail' : forgot || reset ? 'key' : undefined
  const back = welcome ? '#/' : forgot || reset || verification ? '#/sign-in' : '#/auth'
  const description = reset ? 'Choose a new password for your ZEROPOINT account.'
    : forgot ? 'Enter your account email to request a secure reset link.'
    : verification ? awaitingEmail ? 'We sent a confirmation link to your email address. Open it to confirm your account.'
      : 'Open the confirmation link in your inbox to verify your email address.'
    : signup ? 'Set up an account to access private resilience workspaces.'
    : 'Sign in to access your infrastructure models and response activity.'
  return <section className="auth-shell auth-stage">
    <div className="auth-card" data-centered={centered} aria-busy={busy || Boolean(confirmation && verification)}>
      {!signedIn && !emailConfirmed && <a className="auth-back" href={back} onClick={() => setStatus('')}><ArrowLeft size={16}/> {welcome ? 'ZEROPOINT home' : 'Back'}</a>}
      {art && <SecurityArt kind={art}/>}
      <AuthBrand/>
      {signedIn || emailConfirmed ? <>
        <div className="auth-card-heading" role="status">
          <h1>{signedIn ? 'You’re signed in' : 'Email confirmed'}</h1>
          <p>{signedIn ? 'Your ZEROPOINT session is ready. Continue to choose a private workspace.' : 'Your email is verified. Continue to sign in to your ZEROPOINT account.'}</p>
        </div>
        {signedIn
          ? <button className="button auth-submit auth-continue" type="button" onClick={() => setCompletion(undefined)}>Continue <ArrowRight size={17}/></button>
          : <a className="button auth-submit auth-continue" href="#/sign-in" onClick={() => setCompletion(undefined)}>Continue <ArrowRight size={17}/></a>}
      </> : welcome ? <>
        <div className="auth-card-heading"><h1>Your resilience workspace awaits</h1><p>Access the Universal Resilience Intelligence Platform to model critical services and coordinate response.</p></div>
        <div className="auth-entry-actions"><a className="button auth-submit" href="#/sign-in">Sign In <ArrowRight size={17}/></a><a className="button auth-light-button" href="#/create-workspace">Create Account</a></div>
      </> : <>
        <div className="auth-card-heading" key={'heading-' + mode}><h1>{title}</h1><p>{confirmation && verification ? 'Checking your confirmation link…' : description}</p></div>
        {!configured ? <p className="auth-feedback">Account access is unavailable in this environment.</p> : reset && !getRecoveryToken() ? <p className="auth-feedback" data-error="true" role="alert">This recovery link is missing or expired. <a href="#/forgot-password">Request a new link</a>.</p> :
          !(confirmation && verification) && <form className="auth-form" onSubmit={authenticate} key={mode}>
            <AuthFields mode={mode} email={email || (forgot ? account?.email : undefined)}/>
            {!signup && !reset && !forgot && !verification && <a className="auth-forgot" href="#/forgot-password" onClick={() => setStatus('')}>Forgot password?</a>}
            <button type="submit" className="button auth-submit" disabled={busy}>{busy ? <><span className="auth-spinner"/> Please wait</> : <>{reset ? 'Update Password' : forgot ? 'Send Reset Link' : verification ? 'Resend verification email' : signup ? 'Create Account' : 'Sign In'} <ArrowRight size={17}/></>}</button>
          </form>}
        {feedback}
        <div className="auth-switch">{signup || reset || forgot || verification ? <a href="#/sign-in" onClick={() => setStatus('')}>Back to sign in</a> : <>New to ZEROPOINT? <a href="#/create-workspace" onClick={() => setStatus('')}>Create Account</a><a className="auth-verify-link" href="#/verify-email" onClick={() => setStatus('')}>Resend verification email</a></>}</div>
      </>}
    </div>
    {(welcome || mode === 'sign-in') && !signedIn && <a className="auth-local-link" href="#/overview" onClick={onExit}>Open local demo workspace <ArrowRight size={14}/></a>}
    {!welcome && !signedIn && !emailConfirmed && connection === 'Connection unavailable' && <p className="auth-connection" role="status"><ShieldCheck size={14}/> Connection unavailable</p>}
  </section>
}
