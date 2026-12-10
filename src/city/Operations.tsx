import { CascadeGraph } from './CascadeGraph'
import { useEffect, useState } from 'react'
import { Activity, Bot, Download, Radio, ScanLine } from 'lucide-react'
import { useRef } from 'react'
import { Button } from '../components/ui/button'
import { Card } from '../components/ui/card'
import { Provenance } from '../components/ui/provenance'
import { analyze, assessFailures, assessNode, assessmentCandidates, assessmentPairs, autopilot, defaultInput, rankAssessment } from './engine'
import type { Incident, Run } from './engine'
import type { CloudActivity } from './cloudRecords'
import { labLink, CityMap } from './CityMap'
import { toScenario } from './model'
import type { Model, Organization } from './model'

type Assessment = ReturnType<typeof autopilot>
export function Autopilot({ model }: { model: Model }) {
  const [scope, setScope] = useState('city')
  const [scanned, setScanned] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [progress, setProgress] = useState({ done: 0, total: 0 })
  const [results, setResults] = useState<Assessment>([])
  useEffect(() => {
    if (!busy) return
    const candidates = assessmentCandidates(model, scope)
    const collected: Assessment = []
    const combined: Assessment = []
    let pairs: string[][] | undefined
    let timer = 0
    function batch() {
      try {
        const deadline = performance.now() + 18
        while (collected.length < candidates.length && performance.now() < deadline) {
          collected.push(assessNode(model, scope, candidates[collected.length]))
        }
        if (collected.length === candidates.length) {
          pairs ??= assessmentPairs(rankAssessment(collected))
          while (combined.length < pairs.length && performance.now() < deadline) {
            combined.push(assessFailures(model, scope, pairs[combined.length]))
          }
        }
        setProgress({ done: collected.length + combined.length, total: candidates.length + (pairs?.length ?? 0) })
        if (!pairs || combined.length < pairs.length) timer = window.setTimeout(batch, 0)
        else {
          setResults(rankAssessment([...collected, ...combined]))
          setScanned(scope)
          setBusy(false)
        }
      } catch {
        setError('The model could not be evaluated.')
        setBusy(false)
      }
    }
    timer = window.setTimeout(batch, 0)
    return () => window.clearTimeout(timer)
  }, [model, scope, busy])
  return <div className="city-stack"><div className="city-hero"><div><p className="eyebrow">DETERMINISTIC ASSESSMENT</p><h1>ZEROPOINT Autopilot</h1><p>Test upstream failures individually, then test pairs drawn from the four highest-impact sources.</p></div><span className="metric-icon"><ScanLine size={21}/></span></div>
    <Card className="city-padding"><div className="city-filters"><label>Workspace scope<select value={scope} disabled={busy} onChange={event => setScope(event.target.value)}><option value="city">Entire Peshawar model</option>{model.organizations.map(site => <option value={site.id} key={site.id}>{site.name}</option>)}</select></label><Button variant="primary" disabled={busy} onClick={() => { setError(''); setProgress({ done: 0, total: 0 }); setBusy(true) }}>{busy ? 'Simulating modeled failures…' : 'Start assessment'}</Button></div>
      {busy && <progress aria-label="Completed simulations" value={progress.done} max={Math.max(1, progress.total)}/>}
      <p role="status">{busy ? progress.done + ' of ' + progress.total + ' scheduled simulations complete.' : scanned ? 'Assessment complete. ' + results.length + ' scenarios tested for ' + (model.organizations.find(org => org.id === scanned)?.name ?? 'Peshawar') + '.' : 'Select a scope and start an assessment.'}</p>
    </Card>
    {error && <p className="city-error" role="alert">{error}</p>}
    {!!results.length && <Card className="city-padding"><div className="visual-header"><h2>Prioritized improvement plan</h2><Provenance kind="modeled"/></div><p>Ranking sums final loss fractions above existing outages. The continuity comparison tests virtual backup on qualifying links.</p><div className="assessment-list">{results.slice(0, 25).map((item, index) => <div key={item.id}><span className="metric-icon">{index + 1}</span><div><strong>{item.name}</strong><p>{item.affected} affected · {item.missing} links below the proposed backup level · {item.responsibilities} staffing obligations</p><ContinuityComparison before={item.continuity} after={item.improved}/><p>{item.missing ? 'Assign and test an alternate upstream capability.' : 'Review direct restoration procedures.'}</p></div><Button asChild><a href={labLink(item.id) + '?scope=' + encodeURIComponent(scanned)}>Simulate</a></Button></div>)}</div></Card>}
    {scanned && !busy && !results.length && <p>No upstream dependencies are defined in this scope.</p>}
  </div>
}

function ContinuityComparison({ before, after }: { before: number; after: number }) {
  return <div className="continuity-comparison" aria-label="Modeled service continuity">
    <label>Without prevention <strong>{before}%</strong><progress value={before} max={100}/></label>
    <label>With prevention <strong>{after}%</strong><progress value={after} max={100}/></label>
  </div>
}

export function Incidents({ model, incidents, commit, locked = false, activity, connection }: {
  model: Model; incidents: Incident[]; commit: (next: Incident[]) => boolean | Promise<boolean>; locked?: boolean; activity?: CloudActivity[]; connection?: string
}) {
  const [filter, setFilter] = useState(activity ? 'All' : 'Open')
  const [selected, setSelected] = useState('')
  const [priority, setPriority] = useState('All')
  const [detailId, setDetailId] = useState('')
  const drawer = useRef<HTMLDialogElement>(null)
  const [message, setMessage] = useState('')
  const draft = useRef<{ signature: string; incident: Incident } | undefined>(undefined)
  const filtered = incidents.filter(item => (filter === 'All' || item.status === filter) && (priority === 'All' || item.severity === priority) && (!selected || item.org === selected))
  const detail = incidents.find(item => item.id === detailId)
  return <div className="city-stack"><div className="city-hero"><div><p className="eyebrow">{activity ? 'PRIVATE WORKSPACE FEED' : 'LOCAL DEMONSTRATION FEED'}</p><h1>Incident Command Center</h1><p>Log exercises, assign response teams and track modeled recovery.</p>{activity && <p role="status">{connection || 'Connecting to Realtime…'}</p>}</div><div className="visual-header"><Radio size={21}/><Provenance kind={connection === 'Realtime connected' ? 'live' : activity ? 'private' : 'synthetic'}/></div></div>
    <div className="incident-field">
    <CityMap model={model} org={model.organizations.find(item => item.id === selected)} select={setSelected} incidentIds={incidents.filter(item => item.status !== 'Resolved').map(item => item.org)} showDirectory={false}/>
      <Card className="city-padding incident-editor"><h2>{activity ? 'Log a workspace incident' : 'Log a demo incident'}</h2>{!model.organizations.length && <p><a href="#/organization">Add an organization</a> before logging an incident.</p>}<form className="city-form" onSubmit={event => {
        event.preventDefault()
        if (locked) return
        const form = event.currentTarget
        const data = new FormData(form)
        const title = String(data.get('title')).trim(), team = String(data.get('team')).trim(), org = String(data.get('org'))
        if (!title || !team || !model.organizations.some(item => item.id === org)) { setMessage('Enter an incident title, organization and team.'); return }
        const severity = String(data.get('severity'))
        const requirements = String(data.get('requirements') ?? '').trim()
        const signature = JSON.stringify([title, team, org, severity, requirements])
        if (draft.current?.signature !== signature) {
          const time = new Date().toISOString()
          draft.current = { signature, incident: { id: crypto.randomUUID(), title, team, org, severity, requirements: requirements || undefined, status: 'Open', updated: time, history: [{ status: 'Open', time }] } }
        }
        const item = draft.current.incident
        setMessage('')
        const write = incidents.some(record => record.id === item.id) || commit([item, ...incidents])
        void Promise.resolve(write).then(saved => {
          if (!saved) return
          draft.current = undefined
          setMessage(activity ? 'Workspace incident recorded.' : 'Demo incident recorded.')
          setFilter(activity ? 'All' : 'Open'); setSelected('')
          form.reset()
        })
      }}>
        <label>Incident title<input name="title" required maxLength={120}/></label><label>Organization<select name="org" required>{model.organizations.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}</select></label><label>Severity<select name="severity"><option>Advisory</option><option>Elevated</option><option>Critical</option></select></label><label>Response team<input name="team" required maxLength={100}/></label><label>Resource requirements (optional)<input name="requirements" maxLength={300}/></label><Button variant="primary" type="submit" disabled={locked || !model.organizations.length}>Log incident</Button>
      </form>{message && <p role="status">{message}</p>}</Card>
      <Card className="city-padding incident-register"><div className="panel-heading"><div><h2>Incident register</h2><p>{incidents.filter(item => item.severity === 'Critical' && item.status !== 'Resolved').length} active critical incidents</p></div></div>
        <div className="city-filters"><label>Status<select aria-label="Incident status filter" value={filter} onChange={event => setFilter(event.target.value)}>{['All', 'Open', 'Recovering', 'Resolved'].map(status => <option key={status}>{status}</option>)}</select></label><label>Priority<select aria-label="Incident priority filter" value={priority} onChange={event => setPriority(event.target.value)}>{['All', 'Critical', 'Elevated', 'Advisory'].map(value => <option key={value}>{value}</option>)}</select></label>{selected && <Button onClick={() => setSelected('')}>Clear map filter</Button>}</div>
        <div className="table-scroll" tabIndex={0} role="region" aria-label="Incident register"><table className="data-table"><thead><tr><th scope="col">Incident</th><th scope="col">Priority</th><th scope="col">Status</th><th scope="col">Team</th></tr></thead><tbody>{filtered.map(item => <tr key={item.id}><th scope="row"><button type="button" onClick={() => { setDetailId(item.id); drawer.current?.showModal() }}>{item.title}</button></th><td>{item.severity}</td><td>{item.status}</td><td>{item.team}</td></tr>)}</tbody></table></div>{!filtered.length && <p>No incidents match this view.</p>}
        <dialog className="incident-drawer" ref={drawer} aria-labelledby="incident-detail-title"><form method="dialog"><Button type="submit">Close</Button></form>{detail && <div className="city-stack"><h2 id="incident-detail-title">{detail.title}</h2><p>{detail.severity} · {model.organizations.find(org => org.id === detail.org)?.name ?? 'Removed organization'} · {detail.team}</p><p>Updated {new Date(detail.updated).toLocaleString()}</p>{detail.requirements && <div><h3>Resource requirements</h3><p>{detail.requirements}</p></div>}<label>Recovery state<select disabled={locked} value={detail.status} onChange={event => {
          const status = event.target.value, time = new Date().toISOString()
          void commit(incidents.map(record => record.id === detail.id ? { ...record, status, updated: time, history: [...(record.history ?? []), { status, time }] } : record))
        }}>{['Open', 'Recovering', 'Resolved'].map(status => <option key={status}>{status}</option>)}</select></label><h3>Status history</h3>{detail.history?.length ? <ol>{detail.history.map((change, i) => <li key={i}>{change.status} · {new Date(change.time).toLocaleString()}</li>)}</ol> : <p>No status history is available.</p>}</div>}</dialog>
      </Card>
    </div>
    {activity && <Card className="city-padding"><h2>Workspace audit timeline</h2><p>Database-recorded changes within this workspace.</p><div className="city-list">{activity.map(event => <div className="incident-row" key={event.id}><strong>{event.name}{event.details.title && ' · ' + event.details.title}</strong><p>{[event.details.previous_status, event.details.status].filter(Boolean).join(' → ')}</p><small>{new Date(event.created_at).toLocaleString()}{event.created_by && ' · Account ' + event.created_by.slice(0, 8)}</small></div>)}{!activity.length && <p>No changes recorded yet.</p>}</div></Card>}
  </div>
}

const prompts = ['What happens if a UET coordinator is unavailable?', 'What happens if LRH emergency services are interrupted?', 'Which organizations depend on electricity?', 'Which department lacks backup?', 'What are the most significant modeled risks?', 'Which preventive measures help most?']

export function Assistant({ model }: { model: Model }) {
  const [question, setQuestion] = useState('')
  const [answer, setAnswer] = useState<{ text: string; id?: string }>()
  function ask(raw: string) {
    const text = raw.toLowerCase()
    const graph = toScenario(model, '')
    const named = graph.entities.filter(node => node.name.length > 3 && text.includes(node.name.toLowerCase())).sort((a, b) => b.name.length - a.name.length)
    const matched = named[0] && named.filter(node => node.name.toLowerCase() === named[0].name.toLowerCase())
    const source = matched?.length === 1 ? matched[0] : undefined
    if (matched && matched.length > 1) {
      setAnswer({ text: 'Several records share that name. Search for the specific organization or record in the Simulation Lab.' })
      return
    }
    if (source && /depend|rely|relies/.test(text)) {
      const ids = new Set(graph.dependencies.filter(edge => edge.from === source.id).map(edge => edge.to))
      const dependents = graph.entities.filter(node => ids.has(node.id))
      setAnswer({ id: source.id, text: `${source.name} has ${dependents.length} direct modeled dependents.${dependents.length ? ' Examples include ' + dependents.slice(0, 6).map(node => node.name).join(', ') + '.' : ''}` })
      return
    }
    if (!source && (text.includes('electricity') || text.includes('power'))) {
      const dependent = new Set(model.edges.filter(edge => edge.type === 'Electricity').map(edge => edge.to))
      const siteNames = model.organizations.filter(site => dependent.has(site.id)).map(site => site.name)
      setAnswer({ text: siteNames.length + ' modeled organizations have an assumed electricity dependency. ' + siteNames.join('; '), id: 'power' })
    } else if ((source && /fail|unavailab|interrupt|outage|stop|disrupt|lose/.test(text)) || /lrh|coordinator/.test(text)) {
      const id = source?.id ?? (/lrh/.test(text) ? 'lrh-d0' : 'uet-d2-p0')
      if (!graph.entities.some(node => node.id === id)) { setAnswer({ text: 'That exercise entity is absent from this workspace. Use a current record name.' }); return }
      const result = analyze(model, { ...defaultInput, failures: [id] })
      setAnswer({ id, text: result.affected.length + ' modeled entities meet the 5% disruption threshold. Highest weighted impacts: ' + result.affected.slice(0, 4).map(item => item.name).join(', ') + '. Weighted continuity is ' + result.baseScore + '% and becomes ' + result.improvedScore + '% with virtual backups.' })
    } else if (/backup|department/.test(text)) {
      const departments = model.records.filter(record => record.kind === 'Department')
      const count = (id: string) => model.edges.filter(edge => edge.to === id && (edge.backup ?? 0) < .25).length
      const worst = departments.map(item => ({ ...item, gaps: count(item.id) })).sort((a, b) => b.gaps - a.gaps)[0]
      setAnswer(worst ? { id: worst.id, text: worst.name + ' at ' + model.organizations.find(org => org.id === worst.org)?.name + ' has ' + worst.gaps + ' incoming modeled links below 25% backup coverage.' } : { text: 'This model has no departments to compare.' })
    } else if (/risk|prevent|resilien|improv|priorit/.test(text)) {
      const items = autopilot(model, 'city')
      const result = /prevent|improv/.test(text) ? [...items].sort((a, b) => (b.improved - b.continuity) - (a.improved - a.continuity))[0] : items[0]
      setAnswer(result ? { id: result.id, text: result.name + ' affects ' + result.affected + ' modeled entities in the single-failure scan. Evaluate backup for ' + result.missing + ' links. The virtual intervention changes continuity from ' + result.continuity + '% to ' + result.improved + '%.' } : { text: 'Add dependencies to run a prioritized assessment.' })
    } else setAnswer({ text: 'Use a full record name to ask about a failure or direct dependents. The suggested questions also cover backup gaps and modeled prevention.' })
  }
  return <Card className="city-padding city-stack"><h2><Bot size={19}/> Workspace Intelligence Assistant</h2><p>Rule-based answers calculated from the current synthetic workspace.</p><div className="city-filters">{prompts.map(prompt => <Button key={prompt} onClick={() => { setQuestion(prompt); ask(prompt) }}>{prompt}</Button>)}</div><form className="city-filters" onSubmit={event => { event.preventDefault(); if (question.trim()) ask(question) }}><label>Ask about the model<input value={question} maxLength={240} required onChange={event => setQuestion(event.target.value)}/></label><Button type="submit" variant="primary">Ask</Button></form>{answer && <div role="status"><p>{answer.text}</p>{answer.id && <Button asChild><a href={labLink(answer.id)}>Review in simulation</a></Button>}</div>}</Card>
}

function saveFile(content: string, type: string, name: string) {
  const url = URL.createObjectURL(new Blob([content], { type }))
  const link = document.createElement('a')
  link.href = url
  link.download = name
  link.click()
  window.setTimeout(() => URL.revokeObjectURL(url), 1000)
}
export function makePdf(lines: string[]) {
  const clean = (line: string) => line.replace(/[^ -~]/g, '-').replace(/[\\()]/g, char => '\\' + char)
  const stream = 'BT /F1 11 Tf 42 790 Td 17 TL ' + lines.map(line => '(' + clean(line) + ') Tj T*').join('\n') + ' ET'
  const objects = ['<< /Type /Catalog /Pages 2 0 R >>', '<< /Type /Pages /Kids [3 0 R] /Count 1 >>', '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>', '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>', '<< /Length ' + stream.length + ' >>\nstream\n' + stream + '\nendstream']
  let output = '%PDF-1.4\n'
  const offsets = [0]
  objects.forEach((object, index) => { offsets.push(output.length); output += (index + 1) + ' 0 obj\n' + object + '\nendobj\n' })
  const offset = output.length
  return output + 'xref\n0 ' + offsets.length + '\n0000000000 65535 f \n' + offsets.slice(1).map(value => String(value).padStart(10, '0') + ' 00000 n \n').join('') + 'trailer\n<< /Size ' + offsets.length + ' /Root 1 0 R >>\nstartxref\n' + offset + '\n%%EOF\n'
}
export function Report({ model, current, runs, exercise, privateMode = false }: { model: Model; current?: Organization; runs: Run[]; exercise?: string; privateMode?: boolean }) {
  const [scope, setScope] = useState(current?.id ?? 'uet')
  const active = model.organizations.find(item => item.id === scope) ?? model.organizations[0]
  const [runId, setRunId] = useState('')
  if (!active) return <Card className="city-padding"><p>Add an organization to generate a passport.</p></Card>
  const run = runs.find(item => item.id === runId)
  const powerExercise = !run && exercise === 'power' && model.organizations.some(site => site.id === 'power')
  const failures = run?.failures ?? [powerExercise ? 'power' : active.id]
  const result = analyze(model, { ...(run ?? defaultInput), scope: powerExercise ? 'city' : active.id, failures })
  const orgRecords = model.records.filter(item => item.org === active.id)
  const exposure = model.edges.filter(edge => edge.type === 'Weather exposure' || edge.type === 'Scenario exposure').filter(edge => result.graph.entities.some(node => node.id === edge.to)).length
  const resilience = Math.round(result.baseScore * .7 + result.baseCoverage * .3)
  const improved = Math.round(result.improvedScore * .7 + result.improvedCoverage * .3)
  const provenance = privateMode ? 'Private workspace inputs and modeled estimates.' : 'Synthetic demonstration inputs and modeled estimates.'
  const facts = [
    ['Institution', active.name], ['Category', active.category], ['Location', active.district + ' (approximate)'],
    ['Modeled records', String(orgRecords.length)], ['Stress test', run?.title ?? (powerExercise ? 'Peshawar power failure exercise' : 'Institution disruption')], ['Data provenance', provenance],
    ['Baseline resilience', resilience + '%'], ['Improved resilience', improved + '%'],
    ['Baseline service continuity', result.baseScore + '%'], ['Improved service continuity', result.improvedScore + '%'],
    ['Baseline backup coverage', result.baseCoverage + '%'], ['Improved backup coverage', result.improvedCoverage + '%'],
    ['Nearby modeled hazard links', String(exposure)], ['Affected entities', String(result.affected.length)],
    ['Priority', result.affected[0]?.name ?? 'None'], ['Improvement', 'Evaluate backup on ' + result.alternatives.length + ' qualifying links'],
  ]
  if (run?.result) {
    facts.push(['Saved run continuity', run.result.baseline + '% → ' + run.result.improved + '%'],
      ['Saved run scope', run.scope], ['Saved run affected entities', String(run.result.affected)])
  }
  return <Card className="city-padding city-stack passport-report"><div className="panel-heading"><div><h1>Institutional Resilience Passport</h1><p>{active.name} · {provenance}</p></div><Provenance kind="modeled"/></div><div className="city-filters"><label>Institution<select value={active.id} onChange={event => setScope(event.target.value)}>{model.organizations.map(item => <option value={item.id} key={item.id}>{item.name}</option>)}</select></label><label>Stress test<select value={runId} onChange={event => setRunId(event.target.value)}><option value="">{powerExercise ? "Peshawar power failure exercise" : "Institution disruption"}</option>{runs.map(item => <option value={item.id} key={item.id}>{item.title}</option>)}</select></label></div><section className="passport-summary"><h2>Executive summary</h2><p>{powerExercise ? 'The Peshawar network' : active.name} has {result.baseScore}% modeled continuity during the stress test and {result.improvedScore}% after the selected backup assumptions. {result.affected.length} records meet the disruption threshold.</p><ContinuityComparison before={result.baseScore} after={result.improvedScore}/></section><section className="report-network"><h2>Modeled dependency impact</h2><div className="table-scroll cascade-scroll" tabIndex={0} role="region" aria-label="Report dependency impact"><CascadeGraph graph={result.activeGraph} failures={failures} affected={result.affected} frame={result.frames.at(-1) ?? {}} waves={result.frames} propagation={result.propagation}/></div></section><h2>Stress-test findings</h2><dl className="report-grid">{facts.map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl><h2>Methodology</h2><p>Resilience = 70% of modeled continuity + 30% of dependency backup coverage. Coverage is the share of links with at least 25% backup.</p><div className="city-filters"><Button onClick={() => {
    const csv = [['Metric', 'Value'], ...facts].map(row => row.map(str => '"' + (/^[=+@-]/.test(str) ? "'" : '') + str.replace(/"/g, '""') + '"').join(',')).join('\r\n')
    saveFile(csv, 'text/csv;charset=utf-8', 'zeropoint-passport.csv')
  }}><Download size={16}/> Download CSV</Button><Button variant="primary" onClick={() => saveFile(makePdf(['ZEROPOINT | Resilience Passport', provenance, '', ...facts.flatMap(([label, text]) => (label + ': ' + text).match(/.{1,85}/g) ?? []), '', 'Resilience = 70% continuity + 30% backup coverage.']), 'application/pdf', 'zeropoint-passport.pdf')}><Download size={16}/> Download PDF</Button><Button onClick={() => window.print()}>Print passport</Button></div></Card>
}

export function Guide({ runs }: { runs: Run[] }) {
  const cards = [
    ['UET personnel crisis', 'Follow a fictional coordinator through examinations and handover.', 'uet-d2-p0'],
    ['LRH continuity crisis', 'Compare emergency diversion, trips and alternatives.', 'lrh-d0'],
    ['City infrastructure disruption', 'Follow electricity service loss across sectors.', 'power'],
    ['Environmental hazard', 'Explore modeled rainfall and transport effects.', 'rainfall'],
    ['Industrial continuity', 'Evaluate alternatives for a supplier interruption.', 'industrial-supplier'],
    ['Simultaneous disruptions', 'Start with electricity and telecommunications together.', 'power+telecom'],
    ['Academic continuity', 'Follow an interruption in UET research operations.', 'uet-d1'],
    ['ZEROPOINT Autopilot', 'Discover weak links and rank virtual interventions.', 'autopilot'],
  ]
  return <div className="city-stack"><div className="city-hero"><div><p className="eyebrow">GUIDED COMPETITION DEMO</p><h1>Eight resilience exercises</h1><p>Choose an exercise or run the nine-scene presentation.</p></div><Button asChild variant="primary"><a href="#/presentation">Start presentation</a></Button></div><div className="scenario-grid">{cards.map(([title, text, id]) => <a className="scenario-card panel" key={id} href={id === 'autopilot' ? '#/autopilot' : labLink(id)}><Activity size={17}/><h3>{title}</h3><p>{text}</p><span className="card-action">Open exercise</span></a>)}</div>{runs.length > 0 && <Card className="city-padding"><h2>Recent saved exercises</h2><div className="city-list">{runs.slice(0, 5).map(run => <a key={run.id} href={labLink(run.id)}>{run.title}</a>)}</div></Card>}</div>
}




