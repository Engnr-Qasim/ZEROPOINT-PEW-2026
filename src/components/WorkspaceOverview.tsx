import { useMemo, useState } from 'react'
import { Activity, ArrowUpRight, GitFork, MapPin } from 'lucide-react'
import { CityMap } from '../city/CityMap'
import { analyze, defaultInput, preciseContinuity } from '../city/engine'
import type { useWorkspace } from '../city/CityPage'
import { Card } from './ui/card'
import { Provenance } from './ui/provenance'

export function WorkspaceOverview({ workspace }: { workspace: ReturnType<typeof useWorkspace> }) {
  const { model, incidents, runs, plan } = workspace.data
  const [siteId, setSiteId] = useState('')
  const site = model.organizations.find(org => org.id === siteId) ?? model.organizations.find(org => org.id === 'uet') ?? model.organizations[0]
  const current = useMemo(() => analyze(model, { ...defaultInput, failures: [] }), [model])
  const continuity = preciseContinuity(current.graph, current.current.at(-1) ?? {})
  const weak = new Set(model.edges.filter(edge => edge.strength > 0 && (edge.backup ?? 0) < .25).map(edge => edge.from))
  const active = incidents.filter(item => item.status !== 'Resolved')
  const actions = Object.entries(plan ?? {}).filter(([, item]) => !['Rejected', 'Complete'].includes(item.status))
  const evidenceDate = [...runs.map(run => run.time), ...incidents.map(item => item.updated)].sort().at(-1)
  const names = new Map(current.graph.entities.map(node => [node.id, node.name]))
  const metrics = [
    ['Organizations', model.organizations.length, '#/organization', 'In the active model'],
    ['Dependencies', model.edges.length, '#/city-network', 'Directed links'],
    ['Active incidents', active.length, '#/live-incidents', 'Open or recovering'],
    ['Vulnerable sources', weak.size, '#/x-ray', 'At least one link below 25% backup'],
    ['Backup coverage', current.baseCoverage + '%', '#/x-ray', 'Links with at least 25% backup'],
    ['Modeled resilience', Math.round(.7 * continuity + .3 * current.baseCoverage) + '%', '#/reports', '70% continuity, 30% coverage'],
  ] as const
  return <>
    <div className="command-field">
      <aside className="command-readouts" aria-label="Model indicators">{metrics.map(([label, value, href, note]) => <a className="overview-metric" key={label} href={href}><span>{label}</span><strong>{model.organizations.length ? value : typeof value === 'string' ? '—' : value}</strong><small>{note}</small></a>)}</aside>
      <section className="command-map" aria-label="Workspace digital twin">
        <div className="visual-header"><div><MapPin size={17}/><strong>{site?.name ?? 'Peshawar'}</strong></div><Provenance kind={workspace.privateMode ? 'private' : 'synthetic'}/></div>
        <CityMap model={model} org={site} select={setSiteId} incidentIds={active.map(item => item.org)} showDirectory={false}/>
      </section>
      <aside className="command-rail" aria-label="Operational intelligence">
        <Card className="city-padding intelligence-panel"><div className="visual-header"><div><Activity size={17}/><h2>Active incidents</h2></div><strong>{active.length}</strong></div>
          {active.length ? <div className="city-list">{active.slice(0, 4).map(item => <a key={item.id} href="#/live-incidents"><strong>{item.title}</strong><small>{item.severity} · {item.status}</small></a>)}</div> : <p>No open or recovering incidents in this workspace.</p>}
          <a className="card-action" href="#/live-incidents">Open Command Center <ArrowUpRight size={14}/></a>
        </Card>
        <Card className="city-padding intelligence-panel"><div className="visual-header"><div><GitFork size={17}/><h2>Dependency exposure</h2></div><Provenance kind="modeled"/></div>
          <p><strong className="readout">{weak.size}</strong> upstream sources have at least one link below 25% backup.</p>
          {site && <a className="card-action" href={'#/organization/' + encodeURIComponent(site.id)}>Inspect selected organization <ArrowUpRight size={14}/></a>}
          <a className="card-action" href="#/x-ray">Open X-RAY <ArrowUpRight size={14}/></a>
        </Card>
      </aside>
    </div>
    <div className="overview-grid overview-activity">
      <Card className="city-padding"><h2>Recent simulations</h2><div className="city-list">{runs.slice(0, 5).map(run => <a key={run.id} href={'#/city-lab/' + encodeURIComponent(run.id)}><strong>{run.title}</strong><small>{new Date(run.time).toLocaleString()}</small></a>)}</div>{!runs.length && <p>No saved simulations. Run a scenario and save the result to see it here.</p>}</Card>
      <Card className="city-padding"><h2>Pending recovery actions</h2><div className="city-list">{actions.slice(0, 5).map(([id, item]) => <a href={'#/x-ray/' + encodeURIComponent(id)} key={id}><strong>{names.get(id) ?? id}</strong><small>{item.status} · {item.owner || 'Unassigned'}</small></a>)}</div>{!actions.length && <p>No pending actions. Assign a recovery action from an X-RAY finding.</p>}</Card>
    </div>
    <p className="overview-freshness">{workspace.privateMode ? 'Private workspace records · ' + workspace.cloud.status : 'Synthetic demonstration data · stored in this browser'}{evidenceDate && ' · Latest incident or simulation: ' + new Date(evidenceDate).toLocaleString()}</p>
  </>
}
