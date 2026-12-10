import { useEffect, useState } from 'react'
import { Activity, ArrowUpRight, Bell, Building2, ChartNoAxesCombined, ChevronDown, Command, Crosshair, FlaskConical, GitFork, Globe2, History, LayoutDashboard, Map, Maximize, Menu, Minimize, Package, Play, Radio, ScanLine, Settings, Shield, Siren, Sparkles, UserRound, Users, Waves } from 'lucide-react'
import { GlobalExplorer } from './components/GlobalExplorer'
import { Globe } from './components/Globe'
import { Provenance } from './components/ui/provenance'
import { Simulation } from './components/Simulation'
import { Button } from './components/ui/button'
import { Card } from './components/ui/card'
import { scenarios } from './scenarios'
import type { Scenario } from './scenarios'
import { WorkspaceOverview } from './components/WorkspaceOverview'
import { readTheme, resolveTheme, themeKey } from './theme'
import type { Theme } from './theme'
import { accountPages, CityPage, CommandSearch, cityPages, useWorkspace } from './city/CityPage'
import { CloudCollaboration } from './city/CloudCollaboration'
import { Presentation } from './city/Presentation'

const groups = [
  { label: 'Command', items: [
    { id: 'overview', name: 'Dashboard', icon: LayoutDashboard },
    { id: 'live-incidents', name: 'Command Center', icon: Siren },
  ] },
  { label: 'Explore', items: [
    { id: 'global-explorer', name: 'Global Explorer', icon: Globe2 },
    { id: 'city', name: 'Peshawar Digital Twin', icon: Map },
    { id: 'organizations', name: 'Organizations', icon: Building2 },
    { id: 'city-network', name: 'Dependency Explorer', icon: GitFork },
    { id: 'hazards', name: 'Hazard Radar', icon: Waves },
  ] },
  { label: 'Analysis', items: [
    { id: 'x-ray', name: 'X-RAY', icon: ScanLine },
    { id: 'autopilot', name: 'Autopilot', icon: Activity },
    { id: 'assistant', name: 'Workspace Assistant', icon: Sparkles },
  ] },
  { label: 'Simulate & Recover', items: [
    { id: 'city-lab', name: 'Simulation Lab', icon: FlaskConical },
    { id: 'time-machine', name: 'Time Machine', icon: History },
    { id: 'solutions', name: 'Prevention Measures', icon: Shield },
    { id: 'recovery', name: 'Recovery Plans', icon: Activity },
  ] },
  { label: 'Reports & Presentation', items: [
    { id: 'reports', name: 'Reports', icon: ChartNoAxesCombined },
    { id: 'competition', name: 'Competition Demo', icon: Play },
    { id: 'presentation', name: 'Presentation', icon: Play },
  ] },
  { label: 'Workspace', items: [
    { id: 'organization', name: 'Workspace Builder', icon: Building2 },
    { id: 'human', name: 'People & Roles', icon: Users },
    { id: 'team', name: 'Team Management', icon: Users },
    { id: 'resources', name: 'Resources', icon: Package },
    { id: 'settings', name: 'Settings', icon: Settings },
  ] },
]
const modules = groups.flatMap(group => group.items)
const levelIcons = { Human: Users, Organization: Building2, City: Map }
const link = (page: string, id?: string) => '#/' + page + (id ? '/' + id : '')
const journey = [
  { title: 'Map', href: 'city', icon: Map, detail: 'Locate organizations, critical services and infrastructure.' },
  { title: 'X-RAY', href: 'x-ray', icon: ScanLine, detail: 'Find weak links and single points of failure.' },
  { title: 'Simulate', href: 'city-lab', icon: FlaskConical, detail: 'Choose initiating failures, severity and duration.' },
  { title: 'Cascade', href: 'city-network', icon: GitFork, detail: 'Trace the dependencies that carry disruption.' },
  { title: 'Prevent', href: 'solutions', icon: Shield, detail: 'Compare continuity with and without backup capacity.' },
  { title: 'Recover', href: 'recovery', icon: Activity, detail: 'Review recovery priorities and modeled restoration intervals.' },
]

function IntelligenceJourney({ describe = false }: { describe?: boolean }) {
  return <nav className={'intelligence-journey' + (describe ? ' journey-detailed' : '')} aria-label="Resilience workflow">
    {journey.map(({ title, href, icon: Icon, detail }) => <a key={title} href={link(href)}>
      <Icon size={17}/><strong>{title}</strong>{describe && <p>{detail}</p>}
    </a>)}
  </nav>
}
function Brand() {
  return <a className="brand" href="#/" aria-label="ZEROPOINT home"><span className="brand-mark"><Crosshair size={24}/></span> ZERO<span>POINT</span></a>
}
type ThemeProps = { theme: Theme; setTheme: (value: Theme) => void }
function ThemeControl({ theme, setTheme }: ThemeProps) {
  return <select className="theme-control" aria-label="Color theme" value={theme} onChange={event => setTheme(event.target.value as Theme)}><option value="light">Light</option><option value="dark">Dark</option><option value="system">System</option></select>
}
function ScenarioCards() {
  return <div className="scenario-grid">{scenarios.map(scenario => {
    const Icon = levelIcons[scenario.level as keyof typeof levelIcons]
    return <a key={scenario.id} className={'panel scenario-card ' + scenario.id} href={link('simulation', scenario.id)}>
      <div className="card-top"><span className="metric-icon"><Icon size={19}/></span><span className="label">{scenario.level}</span></div>
      <h3>{scenario.title}</h3><p>{scenario.summary}</p>
      <span className="card-action">Open scenario <ArrowUpRight size={15}/></span>
    </a>
  })}</div>
}
function Landing({ startDemo, ...appearance }: ThemeProps & { startDemo: () => void }) {
  return <div className="landing">
    <header className="landing-nav"><Brand/><nav aria-label="Main"><a href="#/capabilities">Capabilities</a><a href={link('overview')}>Demo</a><a href={link('city')}>Peshawar</a></nav><div><ThemeControl {...appearance}/><Button asChild><a href={link('auth')}>Account</a></Button></div></header>
    <main id="main">
      <section className="hero enterprise-hero">
        <div className="hero-copy">
          <p className="eyebrow">Universal Resilience Intelligence Platform</p>
          <h1>Understand what everything <em>depends on.</em></h1>
          <p>Map the services people rely on, trace cascading failures, and test how to prevent disruption before it spreads.</p>
          <div className="hero-actions"><Button asChild variant="primary"><a href="#/overview">Enter Command Center <ArrowUpRight size={16}/></a></Button><Button asChild><a href="#/city">Explore Digital Twin</a></Button><a className="entry-link" href="#/create-workspace">Create an account</a><a className="entry-link" href="#/sign-in" onClick={startDemo}>Start guided live demo <ArrowUpRight size={14}/></a></div>
        </div>
        <div className="hero-intelligence">
          <div className="visual-header"><div><Globe2 size={18}/><strong>Global city intelligence</strong></div><Provenance kind="reference"/></div>
          <Globe selected="peshawar" geographic ambient/>
          <div className="visual-footer"><div><strong>Peshawar</strong><small>Detailed digital twin · synthetic operations</small></div><Button asChild><a href="#/city">Open twin <ArrowUpRight size={15}/></a></Button></div>
        </div>
      </section>
      <section className="landing-section" id="capabilities"><div className="section-heading"><h2>How ZEROPOINT works</h2></div><IntelligenceJourney describe/></section>
      <section className="landing-section"><div className="product-preview panel"><div className="visual-header"><div><GitFork size={17}/><strong>Dependency simulation</strong></div><Provenance kind="synthetic"/></div><Simulation compact scenario={scenarios[0]}/></div></section>
      <section className="landing-section"><div className="section-heading"><div><h2>Explore a use case</h2></div></div><ScenarioCards/></section>
      <section className="landing-section product-transparency"><div><h2>How to interpret the data</h2><p>Demo records are synthetic. Public forecasts and recorded earthquakes appear separately in Hazard Radar with source and retrieval information.</p></div><div><h2>How results are calculated</h2><p>A deterministic graph calculates cascading loss. Private workspaces use Supabase for authenticated, versioned records and audit events.</p></div><div className="hero-actions"><Button asChild><a href="#/global-explorer">Explore the World</a></Button><Button asChild><a href="#/competition">Competition Demo</a></Button></div></section>
    </main>
    <footer className="landing-footer"><Brand/><span>Operational resilience planning</span></footer>
  </div>
}

function Dashboard({ page, scenario, citySelection, workspace, appearance, guided }: { page: string; scenario: Scenario; citySelection?: string; workspace: ReturnType<typeof useWorkspace>; appearance: ThemeProps; guided: boolean }) {
  const [expanded, setExpanded] = useState(false)
  const [menu, setMenu] = useState(false)
  const module = modules.find(item => item.id === page)
  const title = module?.name ?? (page === 'simulation' || page === 'dependencies' ? 'Classic Simulation Lab' : 'Page unavailable')
  const goScenario = (id: string) => { window.location.hash = link(page, id) }
  return <div className={expanded ? 'dash expanded' : 'dash'}>
    <aside className={menu ? 'sidebar open' : 'sidebar'}><Brand/>
      <a href="#/sign-in" className="workspace" aria-label="Switch workspace"><span className="metric-icon"><Command size={17}/></span><div><strong>{workspace.cloud.active?.access.workspace.name ?? 'Demo Workspace'}</strong><small>{workspace.privateMode ? workspace.cloud.active?.snapshot.state.role : 'Local environment'}</small></div></a>
      <nav aria-label="Command center">{groups.map(group => <div className="nav-group" key={group.label}><div className="label">{group.label}</div>
        {group.items.map(({ id, name, icon: Icon }) => <a key={id} className={page === id ? 'nav-active' : ''} aria-current={page === id ? 'page' : undefined} href={link(id, cityPages.includes(id) ? undefined : scenario.id)} onClick={() => setMenu(false)}><Icon size={16}/><span>{name}</span></a>)}
      </div>)}</nav>
      <div className="sidebar-end"><span className="status-dot"/> {workspace.privateMode ? 'Private workspace' : 'Demo data available'}</div>
    </aside>
    <div className="dash-body">
      <header className="topbar"><div><Button variant="ghost" className="mobile-menu" aria-label="Toggle navigation" aria-expanded={menu} onClick={() => setMenu(value => !value)}><Menu size={20}/></Button><span className="crumb"><a href="#/overview">Workspace</a> <span>/</span></span><strong>{title}</strong></div><div><span className="pill demo-pill"><Radio size={14}/> {workspace.privateMode ? 'Private workspace' : 'Demo mode'}</span><CommandSearch model={workspace.data.model}/><Button asChild variant="ghost"><a href="#/live-incidents" aria-label={workspace.data.incidents.filter(item => item.status !== 'Resolved').length + ' active incident notifications'} data-tooltip="Active incidents"><Bell size={17}/></a></Button><ThemeControl {...appearance}/><details className="shell-profile"><summary aria-label="Account menu" title="Account menu"><UserRound size={17}/></summary><div className="panel"><a href="#/sign-in">{workspace.privateMode ? 'Manage workspaces' : 'Sign in'}</a><a href="#/settings">Settings</a></div></details><Button variant="ghost" aria-label={expanded ? 'Restore navigation' : 'Expand command center'} onClick={() => { setExpanded(value => !value); setMenu(false) }}>{expanded ? <Minimize size={17}/> : <Maximize size={17}/>}</Button></div></header>
      <main className="dash-main" id="main" key={page + (workspace.cloud.active?.access.workspace.id ?? '')}>{guided && <DemoJourney page={page}/>} {workspace.privateMode && <div className="city-filters overview-actions"><p>{workspace.readOnly ? 'Viewer access · read only' : !workspace.cloud.online ? 'Offline: cloud edits paused' : 'Changes save to this private workspace.'}</p><Button asChild><a href="#/sign-in">Manage workspaces</a></Button><Button disabled={workspace.cloud.saving} onClick={workspace.exitPrivate}>Return to local demo</Button></div>}
        {page === 'overview' && workspace.privateMode && <CloudCollaboration cloud={workspace.cloud}/>}
        {page === 'overview' && !workspace.privateMode && <>
          <div className="page-heading"><div><div className="eyebrow"><span className="status-dot"/> RESILIENCE COMMAND CENTER</div><h1>Operational Overview</h1><p>Explore dependencies, simulate disruptions, and compare preventive measures.</p></div><Button asChild variant="primary"><a href={link('city-lab')}><FlaskConical size={17}/> Run Simulation</a></Button></div>
          <IntelligenceJourney/>
          <WorkspaceOverview workspace={workspace}/>
          <div className="city-filters overview-actions"><Button asChild><a href="#/city">Open Peshawar Digital Twin</a></Button><Button asChild><a href="#/competition">Guided Competition Demo</a></Button><Button asChild><a href="#/create-workspace">Private workspaces</a></Button></div>
          <div className="section-heading dash-section"><div><h2>Practice scenarios</h2></div></div><ScenarioCards/>
        </>}
        {page === 'global-explorer' && <GlobalExplorer selected={citySelection === 'hospital' ? 'singapore' : citySelection === 'university' ? 'london' : citySelection}/>}
        {(page === 'simulation' || page === 'dependencies') && <><div className="page-heading"><div><div className="eyebrow">{title.toUpperCase()}</div><h1>{scenario.title}</h1><p>{scenario.summary}</p></div><label className="scenario-select">Demo scenario<span><select value={scenario.id} onChange={event => goScenario(event.target.value)}>{scenarios.map(item => <option key={item.id} value={item.id}>{item.title}</option>)}</select><ChevronDown size={15}/></span></label></div><Simulation key={scenario.id} scenario={scenario}/></>}
        {page === 'settings' && <><div className="page-heading"><div><h1>Settings</h1><p>Manage display preferences, workspace access and your account.</p></div></div><div className="settings-grid">
          <Card className="settings-panel"><h2>Appearance</h2><p>Choose a theme for this browser.</p><div className="hero-actions"><ThemeControl {...appearance}/></div></Card>
          <Card className="settings-panel"><h2>Workspace</h2><p>{workspace.cloud.active?.access.workspace.name ?? 'Demo Workspace'}{workspace.cloud.active && ' · ' + workspace.cloud.active.snapshot.state.role}</p><div className="hero-actions"><Button asChild><a href="#/sign-in">Manage workspaces</a></Button><Button asChild><a href="#/team">Team management</a></Button></div></Card>
          <Card className="settings-panel"><h2>Account and session</h2><p>{workspace.cloud.session?.user?.email ?? 'Sign in to manage your private account.'}</p><div className="hero-actions"><Button asChild><a href="#/sign-in">{workspace.cloud.session ? 'Open account controls' : 'Sign in'}</a></Button><Button asChild><a href="#/forgot-password">Reset password</a></Button></div></Card>
        </div></>}
        {cityPages.includes(page) && <CityPage key={page + (citySelection ?? '')} page={page} selected={citySelection} workspace={workspace}/>}
        {!module && page !== 'simulation' && page !== 'dependencies' && <><div className="page-heading"><h1>{title}</h1></div><Card className="settings-panel"><h2>Choose a section</h2><p>The local demo includes the overview, global explorer, dependency model, simulation lab, and appearance settings.</p><Button asChild><a href={link('overview')}>Return to overview</a></Button></Card></>}
        <footer className="shell-status"><span>{workspace.privateMode ? 'Private workspace' : 'Synthetic demo workspace'}</span><span>{workspace.data.model.organizations.length} mapped organizations</span><span>{workspace.data.model.edges.length} modeled dependencies</span></footer>
      </main>
    </div>
  </div>
}

const demoStages = [
  ['Workspace', '#/overview', 'overview'],
  ['Peshawar', '#/city/power', 'city'],
  ['Organization', '#/organization/power', 'organization'],
  ['Dependencies', '#/city-network/power', 'city-network'],
  ['X-RAY', '#/x-ray/power', 'x-ray'],
  ['Power failure & cascade', '#/city-lab/power', 'city-lab'],
  ['Before / after', '#/solutions/power', 'solutions'],
  ['Recovery', '#/recovery/power?protected=1', 'recovery'],
  ['Passport', '#/reports/power?exercise=power', 'reports'],
] as const

function DemoJourney({ page }: { page: string }) {
  return <nav className="demo-journey" aria-label="Guided live demonstration">
    <div><strong>Peshawar power failure exercise</strong><Provenance kind="synthetic"/></div>
    <ol>{demoStages.map(([label, href, stage]) => <li key={stage}><a href={href} aria-current={stage === page ? 'step' : undefined}>{label}</a></li>)}</ol>
  </nav>
}

export default function App() {
  const workspace = useWorkspace()
  const [guided, setGuided] = useState(() => { try { return sessionStorage.getItem("zp-guided-demo") === "1" } catch { return false } })
  function startDemo() { setGuided(true); try { sessionStorage.setItem("zp-guided-demo", "1") } catch { /* The current tab can still continue. */ } }
  const [route, setRoute] = useState(window.location.hash)
  const [theme, setTheme] = useState(() => readTheme(localStorage))
  const appearance = { theme, setTheme }
  useEffect(() => {
    function update() { setRoute(window.location.hash); window.scrollTo(0, 0) }
    window.addEventListener('hashchange', update)
    return () => window.removeEventListener('hashchange', update)
  }, [])
  useEffect(() => {
    const media = window.matchMedia('(prefers-color-scheme: dark)')
    function apply() {
      const resolved = resolveTheme(theme, media.matches)
      document.documentElement.dataset.theme = resolved
      document.querySelector('meta[name="theme-color"]')?.setAttribute('content', resolved === 'dark' ? '#060E19' : '#EEF4FA')
    }
    apply()
    try { localStorage.setItem(themeKey, theme) } catch { /* Apply locally for this session. */ }
    if (theme === 'system') media.addEventListener('change', apply)
    return () => media.removeEventListener('change', apply)
  }, [theme])
  useEffect(() => {
    if (route === '#/capabilities') document.getElementById('capabilities')?.scrollIntoView()
  }, [route])
  const [page, scenarioId] = route.replace(/^#\/?/, '').split('/')
  const scenario = scenarios.find(item => item.id === scenarioId) ?? scenarios[1]
  if (workspace.cloud.restoring && page && !['capabilities', 'verify-email', 'forgot-password', 'reset-password'].includes(page)) return <main id="main" className="account-route"><p role="status">Restoring private workspace…</p></main>
  if (!page || page === 'capabilities') return <Landing {...appearance} startDemo={startDemo}/>
  if (page === 'presentation') return <Presentation workspace={workspace}/>
  if (accountPages.includes(page)) return <main id="main" className="account-route"><CityPage page={page} workspace={workspace}/></main>
  return <Dashboard page={page} scenario={scenario} citySelection={scenarioId} workspace={workspace} appearance={appearance} guided={guided}/>
}




