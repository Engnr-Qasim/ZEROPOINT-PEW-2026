import { useState } from 'react'
import { Button } from '../components/ui/button'
import { Card } from '../components/ui/card'
import { analyze, defaultInput } from './engine'
import { categories, toScenario } from './model'
import type { Model } from './model'
import { CascadeGraph } from './CascadeGraph'
import { labLink } from './CityMap'

export function OrganizationDirectory({ model }: { model: Model }) {
  const [query, setQuery] = useState('')
  const [category, setCategory] = useState('')
  const [descending, setDescending] = useState(false)
  const [page, setPage] = useState(0)
  const matches = model.organizations.filter(org => (!category || org.category === category) && (org.name + ' ' + org.district).toLowerCase().includes(query.trim().toLowerCase())).sort((a, b) => (descending ? -1 : 1) * a.name.localeCompare(b.name))
  const size = 12
  const pages = Math.max(1, Math.ceil(matches.length / size))
  const current = Math.min(page, pages - 1)
  const counts = new Map<string, number>()
  for (const record of model.records) counts.set(record.org, (counts.get(record.org) ?? 0) + 1)
  return <div className="city-stack"><div className="page-heading"><div><h1>Organizations</h1><p>Browse institutions and the records in their operating models.</p></div><Button asChild variant="primary"><a href="#/organization">Open Workspace Builder</a></Button></div>
    <Card className="city-padding"><div className="city-filters">
      <label>Search organizations<input type="search" value={query} onChange={event => { setQuery(event.target.value); setPage(0) }}/></label>
      <label>Category<select value={category} onChange={event => { setCategory(event.target.value); setPage(0) }}><option value="">All categories</option>{categories.map(item => <option key={item}>{item}</option>)}</select></label>
      <label>Sort by name<select value={descending ? 'desc' : 'asc'} onChange={event => { setDescending(event.target.value === 'desc'); setPage(0) }}><option value="asc">A to Z</option><option value="desc">Z to A</option></select></label>
    </div><div className="table-scroll" tabIndex={0} role="region" aria-label="Organization results"><table className="data-table"><thead><tr><th scope="col">Organization</th><th scope="col">Category</th><th scope="col">District</th><th scope="col">Records</th><th scope="col">Actions</th></tr></thead><tbody>{matches.slice(current * size, (current + 1) * size).map(org => <tr key={org.id}><th scope="row"><a href={'#/city/' + org.id}>{org.name}</a></th><td>{org.category}</td><td>{org.district}</td><td>{counts.get(org.id) ?? 0}</td><td><a href={'#/organization/' + org.id}>Manage records</a> · <a href={'#/reports/' + org.id}>Report</a></td></tr>)}</tbody></table></div>
    {matches.length ? <div className="city-filters"><Button disabled={!current} onClick={() => setPage(current - 1)}>Previous</Button><span role="status">Page {current + 1} of {pages} · {matches.length} organizations</span><Button disabled={current + 1 >= pages} onClick={() => setPage(current + 1)}>Next</Button></div> : <p>No organizations match these filters.</p>}</Card>
  </div>
}

export function DependencyDirectory({ model, initial }: { model: Model; initial?: string }) {
  const [query, setQuery] = useState('')
  const [scope, setScope] = useState('')
  const [direction, setDirection] = useState('both')
  const [critical, setCritical] = useState(false)
  const [selected, setSelected] = useState(initial ?? '')
  const [zoom, setZoom] = useState(1)
  const graph = toScenario(model, '')
  const names = new Map(graph.entities.map(node => [node.id, node.name]))
  const scoped = new Set([scope, ...model.records.filter(record => record.org === scope).map(record => record.id)])
  const options = graph.entities.filter(node => (!scope || scoped.has(node.id)) && (!critical || node.weight >= 4) && node.name.toLowerCase().includes(query.trim().toLowerCase()))
  const active = options.find(node => node.id === selected) ?? options[0]
  const links = active ? model.edges.filter(edge => (direction !== 'up' && edge.from === active.id) || (direction !== 'down' && edge.to === active.id)) : []
  const peers = active ? (side: 'upstream' | 'downstream') => links.filter(edge => side === 'upstream' ? edge.to === active.id : edge.from === active.id).slice(0, 5) : undefined
  const run = active && analyze(model, { ...defaultInput, failures: [active.id] })
  return <div className="city-stack"><div className="page-heading"><div><h1>Dependency Explorer</h1><p>Inspect how operating records depend on one another and where backups are modeled.</p></div></div>
    <Card className="city-padding"><div className="city-filters">
      <label>Search nodes<input type="search" value={query} onChange={event => setQuery(event.target.value)}/></label>
      <label>Organization<select value={scope} onChange={event => setScope(event.target.value)}><option value="">All organizations</option>{model.organizations.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}</select></label>
      <label>Link direction<select value={direction} onChange={event => setDirection(event.target.value)}><option value="both">Both directions</option><option value="up">Upstream</option><option value="down">Downstream</option></select></label>
      <label><input type="checkbox" checked={critical} onChange={event => setCritical(event.target.checked)}/> Weight 4 or higher</label>
    </div>{active ? <><label className="city-form">Selected node<select value={active.id} onChange={event => setSelected(event.target.value)}>{options.map(node => <option key={node.id} value={node.id}>{node.name} ({node.id})</option>)}</select></label>
      <section className="dependency-field" aria-label="Direct dependency network">
        {(['upstream', 'selected', 'downstream'] as const).map(side => <div key={side} className={'dependency-column ' + side} data-connected={side !== 'selected' && Boolean(peers?.(side).length)}>
          <h2>{side === 'selected' ? 'Selected system' : side === 'upstream' ? 'Upstream sources' : 'Downstream systems'}</h2>
          {side === 'selected' ? <div className="dependency-core"><strong>{active.name}</strong><small>{active.kind} · {links.length} visible direct links</small></div> : <>
            {peers?.(side).map(edge => {
              const id = side === 'upstream' ? edge.from : edge.to
              return <button key={edge.from + '/' + edge.to} type="button" className="dependency-peer" aria-disabled={!options.some(node => node.id === id) || undefined}
                onClick={() => { if (options.some(node => node.id === id)) setSelected(id) }}>
                <strong>{names.get(id)}</strong><small>{edge.type} · {Math.round((edge.backup ?? 0) * 100)}% backup</small>
              </button>
            })}
            {!peers?.(side).length && <p>No links in this view</p>}
          </>}
        </div>)}
      </section>
      <div className="city-filters"><span>{active.kind} · Impact weight {active.weight}</span><Button asChild variant="primary"><a href={labLink(active.id)}>Inspect cascading effects in Simulation Lab</a></Button></div>
      <Button asChild><a href={'#/x-ray/' + encodeURIComponent(active.id)}>Inspect weaknesses in X-RAY</a></Button><details className="city-details"><summary>View direct link evidence</summary><div className="table-scroll" tabIndex={0} role="region" aria-label="Dependency links"><table className="data-table"><thead><tr><th scope="col">Upstream</th><th scope="col">Dependent</th><th scope="col">Relationship</th><th scope="col">Strength</th><th scope="col">Backup</th></tr></thead><tbody>{links.map(edge => <tr key={edge.from + '/' + edge.to}><td>{names.get(edge.from)}</td><td>{names.get(edge.to)}</td><td>{edge.type}</td><td>{Math.round(edge.strength * 100)}%</td><td>{Math.round((edge.backup ?? 0) * 100)}%</td></tr>)}</tbody></table></div>
      {!links.length && <p>No direct links match this direction.</p>}
      </details>{run && <details className="city-details"><summary>View calculated downstream cascade</summary><div className="city-filters"><Button disabled={zoom >= 2} onClick={() => setZoom(value => value + .25)}>Zoom in</Button><Button disabled={zoom <= 1} onClick={() => setZoom(value => value - .25)}>Zoom out</Button><Button disabled={zoom === 1} onClick={() => setZoom(1)}>Fit graph</Button></div><div className="table-scroll cascade-scroll" tabIndex={0} role="region" aria-label="Cascade graph"><div style={{ width: zoom * 100 + '%' }}><CascadeGraph graph={run.graph} failures={[active.id]} affected={run.affected} frame={run.frames.at(-1) ?? {}} onToggle={setSelected} canToggle={id => id !== active.id && options.some(node => node.id === id)}/></div></div></details>}
    </> : <p>No nodes match these filters.</p>}</Card>
  </div>
}
