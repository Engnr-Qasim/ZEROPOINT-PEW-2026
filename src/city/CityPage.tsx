import { useEffect, useState } from 'react'
import { Search } from 'lucide-react'
import { Button } from '../components/ui/button'
import { Card } from '../components/ui/card'
import { Builder } from './Builder'
import { CityLab } from './CityLab'
import { CityMap, labLink } from './CityMap'
import { Cloud } from './Cloud'
import type { WorkspaceData } from './cloudRecords'
import { useCloudWorkspace } from './useCloudWorkspace'
import { validateModel } from './engine'
import type { Incident, Run } from './engine'
import { Hazards } from './Hazards'
import { seedModel } from './model'
import type { Model } from './model'
import { Assistant, Autopilot, Guide, Incidents, Report } from './Operations'
import { loadLocal, saveLocal } from './storage'
import { XRay } from './XRay'
import { DependencyDirectory, OrganizationDirectory } from './Directories'
import { Team } from './Team'
import { OrganizationProfile } from './OrganizationProfile'
import type { ActionPlan } from './XRay'

const modelKey = 'zp-model-v2', runKey = 'zp-runs-v2', incidentKey = 'zp-incidents-v2'
const planKey = 'zp-action-plan-v1'
const list = <T,>(value: T[]) => { if (!Array.isArray(value)) throw new Error('Expected a list.'); return value }
export function useWorkspace() {
  const [initial] = useState(() => {
    const model = loadLocal(localStorage, modelKey, seedModel, validateModel)
    const runs = loadLocal<Run[]>(localStorage, runKey, () => [], list)
    const incidents = loadLocal<Incident[]>(localStorage, incidentKey, () => [], list)
    const plan = loadLocal<ActionPlan>(localStorage, planKey, () => ({}))
    return { model: model.value, runs: runs.value, incidents: incidents.value, plan: plan.value, error: model.error || runs.error || incidents.error || plan.error }
  })
  const [model, setModel] = useState(initial.model)
  const [runs, setRuns] = useState(initial.runs)
  const [incidents, setIncidents] = useState(initial.incidents)
  const [plan, setPlan] = useState(initial.plan)
  const [error, setError] = useState(initial.error)
  const cloud = useCloudWorkspace()
  const localData: WorkspaceData = { model, runs, incidents, plan }
  const data = cloud.active?.snapshot.data ?? localData
  return {
    data, localData, cloud, error: cloud.error || error, privateMode: Boolean(cloud.active),
    readOnly: cloud.active?.snapshot.state.role === 'viewer',
    exitPrivate: cloud.exit,
    commitModel(value: Model) {
      if (cloud.active) return cloud.persist({ ...data, model: value })
      setModel(value); setError(saveLocal(localStorage, modelKey, value))
      return true
    },
    commitRuns(value: Run[]) {
      if (cloud.active) return cloud.persist({ ...data, runs: value })
      setRuns(value); setError(saveLocal(localStorage, runKey, value))
      return true
    },
    commitIncidents(value: Incident[]) {
      if (cloud.active) return cloud.persist({ ...data, incidents: value })
      setIncidents(value); setError(saveLocal(localStorage, incidentKey, value))
      return true
    },
    commitPlan(value: ActionPlan) {
      if (cloud.active) void cloud.persist({ ...data, plan: value })
      else { setPlan(value); setError(saveLocal(localStorage, planKey, value)) }
    },
  }
}
type Workspace = ReturnType<typeof useWorkspace>

export function CommandSearch({ model }: { model: Model }) {
  const [open, setOpen] = useState(false)
  const [query, setQuery] = useState('')
  useEffect(() => {
    function shortcut(event: KeyboardEvent) {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') { event.preventDefault(); setOpen(value => !value) }
      if (event.key === 'Escape') setOpen(false)
    }
    window.addEventListener('keydown', shortcut)
    return () => window.removeEventListener('keydown', shortcut)
  }, [])
  const commands = [
    { name: 'Peshawar Digital Twin', href: '#/city' }, { name: 'Advanced Simulation Lab', href: '#/city-lab' },
    { name: 'Competition Demo', href: '#/competition' }, { name: 'ZEROPOINT Autopilot', href: '#/autopilot' }, { name: 'ZEROPOINT X-RAY', href: '#/x-ray' },
    { name: 'Hazard Intelligence', href: '#/hazards' }, { name: 'Resilience Passport', href: '#/reports' },
    ...model.organizations.map(item => ({ name: item.name, href: '#/city/' + item.id })),
  ].filter(item => item.name.toLowerCase().includes(query.trim().toLowerCase())).slice(0, 12)
  return <><Button variant="ghost" aria-label="Search workspace" title="Search workspace (Ctrl+K)" onClick={() => setOpen(true)}><Search size={17}/></Button>
    {open && <div className="command-overlay" onClick={event => { if (event.target === event.currentTarget) setOpen(false) }}><Card className="city-padding command-palette" role="dialog" aria-label="Workspace search"><div className="city-filters"><input autoFocus placeholder="Find a site or module" aria-label="Search sites and modules" value={query} onChange={event => setQuery(event.target.value)}/><Button onClick={() => setOpen(false)}>Close</Button></div><div className="city-list">{commands.map(item => <a key={item.href} href={item.href} onClick={() => setOpen(false)}>{item.name}</a>)}{!commands.length && <p>No matching sites or modules.</p>}</div></Card></div>}
  </>
}

export const accountPages = ['auth', 'sign-in', 'create-workspace', 'forgot-password', 'reset-password', 'verify-email']
export const cityPages = ['city', 'city-lab', 'city-network', 'x-ray', 'autopilot', 'time-machine', 'competition', 'live-incidents', 'human', 'team', 'organization', 'organizations', 'hazards', 'solutions', 'recovery', 'resources', 'assistant', 'reports']
export function CityPage({ page, selected, workspace }: { page: string; selected?: string; workspace: Workspace }) {
  const { data: { model, runs, incidents }, error, commitModel, commitRuns, commitIncidents, cloud, readOnly } = workspace
  const locked = readOnly || cloud.saving || (workspace.privateMode && !cloud.online)
  const [loc, setLoc] = useState(selected?.split('?')[0] ?? (page === 'organization' ? '' : 'uet'))
  const site = model.organizations.find(item => item.id === loc)
  let content
  if (accountPages.includes(page)) content = <Cloud mode={page} data={workspace.localData} current={cloud.active?.access} workspaceStatus={cloud.active && { role: cloud.active.snapshot.state.role, sync: cloud.status, activity: cloud.active.snapshot.state.activity[0]?.created_at }} session={cloud.session} onSignIn={cloud.signIn} onSignOut={cloud.signOut} onOpen={cloud.open} onExit={cloud.exit}/>
  else if (page === 'city') content = <div className="city-stack">
    <div className="city-hero"><div><p className="eyebrow">KHYBER PAKHTUNKHWA · PAKISTAN</p><h1>Peshawar City Intelligence</h1><p>Explore the institutions and service relationships used in the resilience model.</p></div><Button asChild variant="primary"><a href={labLink('power')}>Simulate city disruption</a></Button></div>
    <CityMap model={model} org={site} select={id => { setLoc(id); window.history.replaceState(null, '', '#/city/' + id) }}/>
    <div className="metrics">{[['Mapped organizations', model.organizations.length], ['Modeled departments', model.records.filter(item => item.kind === 'Department').length], ['Fictional employees', model.records.filter(item => item.kind === 'Employee').length], ['Assumed dependencies', model.edges.length]].map(([label, count]) => <Card key={label} className="metric"><span className="metric-title">{label}</span><strong>{count}</strong></Card>)}</div>
  </div>
  else if (['organization', 'human', 'resources'].includes(page)) content = <div className="city-stack"><div className="city-hero"><div><p className="eyebrow">{cloud.active ? 'PRIVATE WORKSPACE MODEL' : 'EDITABLE LOCAL MODEL'}</p><h1>{page === 'human' ? 'Human Intelligence' : page === 'resources' ? 'Resource Management' : 'Organization Builder'}</h1><p>Manage personnel, departments, resources and dependencies in the active workspace.</p></div></div>{page === 'organization' && site && <OrganizationProfile key={site.id} model={model} organization={site} privateMode={workspace.privateMode}/>}<Builder model={model} current={site} commit={commitModel} view={page} locked={locked}/></div>
  else if (page === 'organizations') content = <OrganizationDirectory model={model}/>
  else if (page === 'team') content = <Team access={cloud.active?.access} owner={cloud.active?.snapshot.state.role === 'owner'} role={cloud.active?.snapshot.state.role} connection={cloud.status}/>
  else if (page === 'city-network') content = <DependencyDirectory model={model} initial={selected}/>
  else if (['city-lab', 'solutions', 'recovery', 'time-machine'].includes(page)) content = <CityLab model={model} initial={selected} runs={runs} mode={page} locked={locked} save={run => commitRuns(cloud.active ? [run, ...runs] : [run, ...runs].slice(0, 100))}/>
  else if (page === 'autopilot') content = <Autopilot model={model}/>
  else if (page === 'x-ray') content = <XRay model={model} initial={selected} plan={workspace.data.plan ?? {}} save={workspace.commitPlan} locked={locked}/>
  else if (page === 'live-incidents') content = <Incidents model={model} incidents={incidents} commit={commitIncidents} locked={locked} activity={cloud.active?.snapshot.state.activity} connection={cloud.status}/>
  else if (page === 'hazards') content = <Hazards/>
  else if (page === 'assistant') content = <Assistant model={model}/>
  else if (page === 'reports') content = <Report model={model} current={site} exercise={new URLSearchParams(selected?.split('?')[1]).get('exercise') ?? undefined} runs={runs} privateMode={workspace.privateMode}/>
  else content = <Guide runs={runs}/>
  return <>{error && <p className="city-error" role="alert">{error}</p>}{cloud.saving && <p role="status">Saving workspace changes…</p>}{content}</>
}


