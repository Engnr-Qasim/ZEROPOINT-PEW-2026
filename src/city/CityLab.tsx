import { useEffect, useMemo, useState } from 'react'
import { Activity, FlaskConical, Pause, Play, RotateCcw, ShieldCheck } from 'lucide-react'
import { Button } from '../components/ui/button'
import { Card } from '../components/ui/card'
import { Provenance } from '../components/ui/provenance'
import { CascadeGraph } from './CascadeGraph'
import { CityMap } from './CityMap'
import { analyze, defaultInput, explainWave, healthcareDiversion, preciseContinuity } from './engine'
import type { Run, RunInput } from './engine'
import { guided, toScenario } from './model'
import type { Model } from './model'

function CascadeMap({ model, frame }: { model: Model; frame: Record<string, number> }) {
  const [selected, setSelected] = useState('')
  const affected = new Set(model.records.filter(record => (frame[record.id] ?? 0) >= .05).map(record => record.org))
  for (const org of model.organizations) if ((frame[org.id] ?? 0) >= .05) affected.add(org.id)
  return <><p>{affected.size} mapped organizations with a disruption at or above 5% in this wave.</p><CityMap model={model} org={model.organizations.find(org => org.id === selected)} select={setSelected} incidentIds={[...affected]} showDirectory={false}/></>
}

export function CityLab({ model, initial, runs, save, mode, locked = false }: { model: Model; initial?: string; runs: Run[]; save: (run: Run) => boolean | Promise<boolean>; mode: string; locked?: boolean }) {
  const [input, setInput] = useState<RunInput>(() => {
    const [selection, query] = (initial ?? '').split('?')
    const previous = runs.find(item => item.id === selection)
    const ids = new Set(toScenario(model, '').entities.map(item => item.id))
    const failures = [...new Set(selection.replace(/%2B/gi, '+').split('+'))].filter(id => ids.has(id))
    const parameters = new URLSearchParams(query)
    const requestedScope = parameters.get('scope')
    const scope = model.organizations.find(item => item.id === requestedScope)?.id ?? 'city'
    return previous ?? { ...defaultInput, scope, protected: parameters.get('protected') === '1', failures: failures.length ? failures : [ids.has(defaultInput.failures[0]) ? defaultInput.failures[0] : model.organizations[0]?.id ?? 'peshawar-city'] }
  })
  const [speed, setSpeed] = useState(1)
  const [step, setStep] = useState(0)
  const [inspected, setInspected] = useState('')
  const [playing, setPlaying] = useState(false)
  const [filter, setFilter] = useState('')
  const [name, setName] = useState('')
  const [status, setStatus] = useState('')
  const [view, setView] = useState(mode === 'time-machine' ? 'Timeline' : 'Network')
  const result = useMemo(() => analyze(model, input), [model, input])
  const graph = useMemo(() => toScenario(model, ''), [model])
  const final = result.frames.at(-1) ?? {}
  const frame = result.frames[Math.min(step, result.frames.length - 1)]
  const explanations = explainWave(result.activeGraph, result.frames, step, result.propagation)
  const nodeNames = new Map(result.graph.entities.map(node => [node.id, node.name]))
  const evidence = result.graph.entities.find(node => node.id === inspected)
  const incoming = result.activeGraph.dependencies.filter(edge => edge.to === inspected && (frame[edge.from] ?? 0) > 0)
  const inspectedLoss = frame[inspected] ?? 0
  const baselineEnd = result.baseline.at(-1) ?? {}
  const improvedEnd = result.improved.at(-1) ?? {}
  const comparisonNodes = result.graph.entities.filter(node => Math.max(baselineEnd[node.id] ?? 0, improvedEnd[node.id] ?? 0) >= .05)
  const visible = graph.entities.filter(node => node.name.toLowerCase().includes(filter.toLowerCase()) || node.id.toLowerCase().includes(filter.toLowerCase()))
  const preset = guided.find(item => input.failures.length === 1 && item[1] === input.failures[0])
  const backup = model.records.find(item => item.id === input.failures[0] && item.kind === 'Employee')
  const replacement = backup?.backup ? model.records.find(item => item.id === backup.backup && item.available) : undefined
  const affectedRoles = backup ? result.affected.filter(item => item.kind === 'Responsibility' || item.kind === 'Task' || item.kind === 'Workflow') : []
  const recoveryLikely = result.affected.length ? Math.max(...result.affected.map(item => result.recover(final[item.id]))) : 0
  const healthcare = input.failures.includes('lrh-d0') ? healthcareDiversion(input.severity, input.protected, input.duration) : null
  const firstAffected = result.affected.find(node => !input.failures.includes(node.id))
  const supplyRecords = model.records.filter(record => record.kind === 'Supplier' && input.failures.includes(record.id))
  const alternativeSupply = model.records.filter(record => record.kind === 'Resource' && supplyRecords.some(supplier => supplier.org === record.org) && !input.failures.includes(record.id))
  const proposedAction = replacement ? 'Review availability with ' + replacement.name + ' and use the handover checklist.' :
    healthcare ? 'Confirm alternate receiving services and agree dispatch capacity with authorized teams.' :
    supplyRecords.length ? 'Confirm an alternate supplier and inspect reserve inventory before releasing new orders.' :
    firstAffected ? 'Ask the responsible team to assess ' + firstAffected.name + ' and confirm alternative service access.' : 'Choose a starting disruption to identify response priorities.'
  const showSimulation = mode === 'city-lab' || mode === 'dependencies' || mode === 'time-machine'

  useEffect(() => {
    if (!playing || step >= result.frames.length - 1) return
    const timer = window.setTimeout(() => setStep(value => value + 1), 800 / speed)
    return () => window.clearTimeout(timer)
  }, [playing, step, result.frames.length, speed])

  function update(change: Partial<RunInput>) {
    setInput(previous => ({ ...previous, ...change }))
    setStep(0)
    setPlaying(false)
  }
  function replay() { setStep(0); setPlaying(true) }

  const states = [
    ...([['Current modeled', result.current, preciseContinuity(result.graph, result.current.at(-1) ?? {}), result.baseCoverage], ['Crisis conditions', result.baseline, result.baseScore, result.baseCoverage], ['After prevention', result.improved, result.improvedScore, result.improvedCoverage]] as const).map(([label, frames, score, backup]) => {
      const snapshot = frames.at(-1) ?? {}
      const values = Object.values(snapshot)
      return { label, score, backup, count: values.filter(loss => loss >= .05).length, shortages: result.graph.entities.filter(node => (snapshot[node.id] ?? 0) >= .05 && ['Asset', 'Resource', 'Supplier'].includes(node.kind)).length, recovery: result.recover(Math.max(0, ...values)) }
    }),
  ]
  const preventionControl = <Button variant={input.protected ? 'outline' : 'primary'} disabled={!result.alternatives.length} onClick={() => update({ protected: !input.protected })}>{input.protected ? 'Remove preventive measures' : 'Apply preventive measures'}</Button>
  const restorationTimeline = <details className="city-details restoration-timeline" open={mode === "recovery" || undefined}><summary>Estimated restoration timeline</summary><p>Indicative intervals based on final disruption and the restoration efficiency assumption.</p><div className="city-list">{result.affected.map(item => ({ item, hours: result.recover(final[item.id] ?? 0) })).sort((a, b) => a.hours - b.hours).map(({ item, hours }) => <div className="incident-row" key={item.id}><strong>{item.name}</strong><meter min={0} max={Math.max(1, recoveryLikely)} value={hours} aria-label={item.name + " estimated restoration hours"}/><span>{hours} h · weight {item.weight}</span></div>)}{!result.affected.length && <p>No affected records meet the reporting threshold.</p>}</div></details>
  return <div className="city-stack">
    <div className="city-hero"><div><p className="eyebrow">SYNTHETIC OPERATIONS MODEL</p><h1>{mode === 'time-machine' ? 'ZEROPOINT Time Machine' : mode === 'solutions' ? 'Solution and Prevention Engine' : mode === 'recovery' ? 'Recovery Center' : 'Peshawar Simulation Lab'}</h1><p>Compare how a disruption spreads through the modeled network and what backup capacity changes.</p></div><span className="metric-icon"><FlaskConical size={21}/></span></div>
    {mode === 'recovery' && <Card className="city-padding restoration-board"><h2>Modeled restoration by system</h2>{restorationTimeline}</Card>}
    <div className={showSimulation ? 'simulation-field' : 'city-stack'}>
    <Card className="city-padding simulation-setup" data-layout={showSimulation ? "rail" : "strip"}>
      <div className="visual-header"><h2>Scenario setup</h2><Provenance kind="modeled"/></div>
      <div className="city-filters">
        <label>Guided crisis<select value={preset?.[1] ?? ''} onChange={event => { if (event.target.value) update({ failures: [event.target.value], scope: 'city', protected: false }) }}><option value="">Custom scenario</option>{guided.filter(([,id]) => graph.entities.some(node => node.id === id)).map(([title, id]) => <option key={id} value={id}>{title}</option>)}</select></label>
        <label>Geographic scope<select value={input.scope} onChange={event => update({ scope: event.target.value })}><option value="city">Peshawar network</option>{model.organizations.map(site => <option key={site.id} value={site.id}>{site.name} and immediate links</option>)}</select></label>
        <Button asChild><a href="#/autopilot">Run Autopilot</a></Button>
      </div>
      <div className="city-control-grid">
        <label>Starting severity <strong>{input.severity}%</strong><input type="range" min="1" max="100" value={input.severity} onChange={event => update({ severity: Number(event.target.value) })}/></label>
        <label>Duration (hours)<input type="number" min="1" max="168" value={input.duration} onChange={event => update({ duration: Math.min(168, Math.max(1, Number(event.target.value))) })}/></label>
        <label>Restoration efficiency <strong>{input.recovery}%</strong><input type="range" min="0" max="90" value={input.recovery} onChange={event => update({ recovery: Number(event.target.value) })}/></label>
      </div>
      <details className="city-details"><summary>{`Choose starting entities (${input.failures.length})`}</summary>
        <input aria-label="Search modeled entities" placeholder="Filter people, services or resources" value={filter} onChange={event => setFilter(event.target.value)}/>
        <div className="failure-chips">{input.failures.map(id => <Button key={id} onClick={() => update({ failures: input.failures.filter(item => item !== id) })}>{graph.entities.find(item => item.id === id)?.name ?? id} ×</Button>)}</div>
        <div className="failure-list">{visible.slice(0, 60).map(node => <label key={node.id}><input type="checkbox" checked={input.failures.includes(node.id)} onChange={event => update({ failures: event.target.checked ? [...input.failures, node.id] : input.failures.filter(id => id !== node.id) })}/>{node.name} <small>{node.kind} · {node.id}</small></label>)}{!visible.length && <p>No entities match.</p>}</div>
        {visible.length > 60 && <p>Showing 60 of {visible.length}. Filter to reach other entities.</p>}
      </details>
    </Card>
    {showSimulation && <Card className="city-padding cascade-board">
      <div className="panel-heading"><div><h2><Activity size={17}/> Cascading effects</h2><p>{preciseContinuity(result.graph, frame)}% continuity in wave {step} of {result.frames.length - 1}</p></div><span className="pill">{input.protected ? 'Prevention applied' : 'Crisis baseline'}</span></div>
      <p className="cascade-stage">{step === 0 ? 'Pulse Zero · Initial disruption' : step === 1 ? 'Wave 1 · Direct impacts' : 'Wave ' + step + ' · Downstream effects'}</p>
      <div className="city-filters"><Button variant="primary" disabled={result.frames.length < 2} onClick={replay}><RotateCcw size={15}/> Run simulation</Button><Button disabled={result.frames.length < 2} onClick={() => playing && step < result.frames.length - 1 ? setPlaying(false) : step === result.frames.length - 1 ? replay() : setPlaying(true)}>{playing && step < result.frames.length - 1 ? <><Pause size={15}/> Pause</> : <><Play size={15}/> Play</>}</Button>
        <label>Playback speed<select value={speed} onChange={event => setSpeed(Number(event.target.value))}>{[.5, 1, 2, 4].map(value => <option key={value} value={value}>{value}×</option>)}</select></label>
        <label className="wave-slider">Wave<input type="range" min="0" max={Math.max(1, result.frames.length - 1)} value={step} disabled={result.frames.length < 2} onChange={event => { setStep(Number(event.target.value)); setPlaying(false) }}/></label>
      </div>
      <div className="city-filters">{preventionControl}<Button onClick={() => { setStep(0); setPlaying(false) }}>Reset playback</Button>{['Network', 'Timeline', 'Hierarchy', 'Map'].map(item => <Button key={item} aria-pressed={item === view} onClick={() => setView(item)}>{item}</Button>)}</div>
      {view === 'Network' && <div className="table-scroll" data-pulse={playing && step === 0} tabIndex={0} role="region" aria-label="Cascade network"><CascadeGraph graph={result.activeGraph} failures={input.failures} affected={result.affected} frame={frame} waves={result.frames} wave={step} propagation={result.propagation} onToggle={id => update({ failures: input.failures.includes(id) ? input.failures.filter(item => item !== id) : [...input.failures, id] })}/></div>}
      {view === 'Timeline' && <div className="city-list cascade-timeline">{result.frames.map((snapshot, index) => <button key={index} type="button" aria-current={index === step ? 'step' : undefined} onClick={() => { setStep(index); setPlaying(false) }}>{index === 0 ? 'Pulse Zero' : 'Wave ' + index}<small>{preciseContinuity(result.graph, snapshot)}% continuity</small></button>)}</div>}
      {view === 'Hierarchy' && <div className="city-list">{model.organizations.map(org => {
        const records = model.records.filter(record => record.org === org.id && (frame[record.id] ?? 0) >= .05)
        return (frame[org.id] ?? 0) >= .05 || records.length > 0 ? <details key={org.id}><summary>{org.name} · {records.length} affected records</summary><ul>{records.map(record => <li key={record.id}>{record.name} · {record.kind} · {Math.round(frame[record.id] * 100)}%</li>)}</ul></details> : null
      })}</div>}
      {view === 'Map' && <CascadeMap model={model} frame={frame}/>}
      <details className="city-details"><summary>Explain wave {step}</summary>{step === 0 ? <p>Starting failures and existing unavailability establish this frame.</p> : explanations.length ? <div className="city-list">{explanations.map(edge => <div className="incident-row" key={edge.from + '/' + edge.to}><strong>{nodeNames.get(edge.from)} → {nodeNames.get(edge.to)}</strong><p>{Math.round(edge.strength * 100)}% dependency strength · {Math.round((edge.backup ?? 0) * 100)}% available link backup · {Math.round(frame[edge.to] * 100)}% resulting loss</p></div>)}</div> : <p>No additional loss was attributable to a single link in this displayed wave.</p>}</details>
      {evidence && <section className="impact-detail" aria-label="Selected impact evidence">
        <div className="visual-header"><h3>{evidence.name}</h3><Provenance kind="modeled"/></div>
        <p>{inspectedLoss >= 1 ? 'Failed' : inspectedLoss > 0 ? 'Degraded' : 'Operational'} in wave {step} · {Math.round(inspectedLoss * 100)}% loss · {result.recover(inspectedLoss)} h estimated restoration</p>
        {input.failures.includes(inspected) && <p>Selected starting disruption.</p>}
        {incoming.length > 0 && <ul>{incoming.slice(0, 5).map(edge => <li key={edge.from + '/' + edge.to}>{nodeNames.get(edge.from) ?? edge.from} → {evidence.name} · {Math.round((edge.backup ?? 0) * 100)}% backup</li>)}</ul>}
      </section>}
      <div className="cascade-list">{result.affected.slice(0, 15).map(node => <div key={node.id}><button type="button" className="evidence-link" aria-pressed={node.id === inspected} onClick={() => setInspected(node.id)}>{node.name}<small> {node.kind}</small></button><progress aria-label={node.name + ' modeled disruption'} value={frame[node.id] ?? 0} max={1}/><strong>{Math.round((frame[node.id] ?? 0) * 100)}%</strong></div>)}{!result.affected.length && <p>Choose a starting entity to calculate disruption.</p>}</div>
    </Card>}
    </div>
    {(mode === 'solutions' || mode === 'city-lab') && <details className="panel city-padding prevention-compare" open={mode === "solutions" || undefined}>
      <summary>Compare dependency networks before and after prevention</summary>
      <div className="comparison-networks">{[
        { label: 'Without prevention', frame: baselineEnd, score: result.baseScore },
        { label: 'With prevention', frame: improvedEnd, score: result.improvedScore },
      ].map(item => <section key={item.label} aria-label={item.label}>
        <div className="visual-header"><h3>{item.label}</h3><strong>{item.score}% continuity</strong></div>
        <div className="table-scroll cascade-scroll" tabIndex={0} role="region" aria-label={item.label + ' graph'}>
          <CascadeGraph graph={item.frame === improvedEnd ? result.protectedGraph : result.graph} failures={input.failures} affected={comparisonNodes} frame={item.frame} waves={item.frame === improvedEnd ? result.improved : result.baseline} baseline={baselineEnd} comparison={item.label === "With prevention" ? "protected" : "baseline"}/>
        </div>
      </section>)}</div>
    </details>}
    <div className="scenario-grid">{states.map((state, index) => <Card className="city-state city-padding" data-comparison={index === 1 ? 'without' : index === 2 ? 'with' : 'current'} key={state.label}><div className="visual-header"><p className="label">{state.label}</p><Provenance kind="modeled"/></div><strong>{state.score}%</strong><progress aria-label={state.label + ' weighted service continuity'} value={state.score} max={100}/><small>Weighted service continuity</small><dl><div><dt>Resilience indicator</dt><dd>{Math.round(.7 * state.score + .3 * state.backup)}%</dd></div><div><dt>Backup coverage</dt><dd>{state.backup}%</dd></div><div><dt>Affected entities</dt><dd>{state.count}</dd></div><div><dt>Constrained resources</dt><dd>{state.shortages}</dd></div><div><dt>Modeled recovery</dt><dd>{state.recovery} h</dd></div></dl></Card>)}</div>
    {healthcare && <Card className="city-padding"><h2>Illustrative emergency diversion</h2><p>{healthcare.demand} synthetic service requests displaced across {input.duration} hours. {healthcare.remaining} remain unallocated. A trip represents up to two modeled requests.</p><div className="cascade-list">{healthcare.transfers.map(site => <div key={site.name}><span>{site.name}</span><span>{site.accepted} modeled requests</span><strong>{site.trips} trips</strong></div>)}</div></Card>}
    {alternativeSupply.length > 0 && <Card className="city-padding"><h2>Alternative supply resources</h2><p>Review these synthetic capacity records with the modeled procurement team.</p><ul className="city-details">{alternativeSupply.map(record => <li key={record.id}>{record.name}</li>)}</ul></Card>}{backup && <Card className="city-padding"><h2>Personnel handover</h2><p>{backup.name} · {backup.documented ? 'Handover documented' : 'Handover documentation needed'}. {replacement ? 'Available modeled backup: ' + replacement.name + '.' : 'No available backup assigned.'}</p>
      <p>{replacement ? 'Skill gaps: ' + ((backup.skills ?? '').split(', ').filter(skill => skill && !(replacement.skills ?? '').split(', ').includes(skill)).join(', ') || 'None recorded') : 'Review required skills and assign a secondary owner.'}</p>
      <p>{affectedRoles.length ? 'Affected work: ' + affectedRoles.map(role => role.name).join(', ') + '.' : 'No connected task or workflow currently meets the reporting threshold.'}</p>
    </Card>}
    <Card className="city-padding"><div className="panel-heading"><div><h2><ShieldCheck size={17}/> Recovery and prevention</h2><p>Advisory · authorize actions through the responsible team.</p></div>{!showSimulation && preventionControl}</div>
      {input.failures.length === 1 && input.failures[0] === 'power' && <div className="city-filters demo-operations"><Button asChild><a href="#/solutions/power">Compare power failure before and after prevention</a></Button><Button asChild><a href="#/recovery/power?protected=1">Review protected recovery</a></Button><Button asChild><a href="#/reports/power?exercise=power">Open power failure passport</a></Button></div>}
      <div className="scenario-grid"><div><h3>Immediate response</h3><p>{proposedAction}</p></div><div><h3>Short-term recovery</h3><p>{result.shortages.length} modeled shortages. The longest modeled restoration interval is {recoveryLikely} hours.</p></div><div><h3>Long-term prevention</h3><p>{input.backupCapacity === undefined ? 'Test 55% virtual backup, or 72% when an assigned alternate is available.' : `Test a ${input.backupCapacity}% backup minimum.`} The test covers {result.alternatives.length} eligible links from the starting disruptions.</p></div></div>
      <div className="city-filters"><label>Virtual backup capacity<select value={input.backupCapacity ?? ''} onChange={event => update({ backupCapacity: event.target.value ? Number(event.target.value) : undefined })}><option value="">Use modeled backup defaults</option>{[25, 50, 75, 100].map(value => <option key={value} value={value}>{value}% minimum</option>)}</select></label></div>
      {mode !== 'recovery' && restorationTimeline}
      <details className="city-details"><summary>Compare assumptions and affected links</summary><p>Continuity equals 100 minus weighted disruption. The strongest incoming link dominates each wave. Backup attenuates the loss. The recovery interval multiplies duration, remaining loss and one minus restoration efficiency.</p><ul>{result.alternatives.slice(0, 25).map(edge => <li key={edge.from + edge.to}>{result.graph.entities.find(item => item.id === edge.from)?.name} → {result.graph.entities.find(item => item.id === edge.to)?.name}</li>)}</ul></details>
    </Card>
    <Card className="city-padding"><h2>Scenario history</h2><form className="city-filters" onSubmit={async event => {
      event.preventDefault()
      if (locked || !name.trim() || !input.failures.length) return
      setStatus('')
      const saved = await save({ ...input, id: crypto.randomUUID(), title: name.trim(), time: new Date().toISOString(), result: { baseline: result.baseScore, improved: result.improvedScore, affected: result.affected.length, assumptions: 'Strongest incoming loss per wave, weighted continuity, 5% impact threshold.' } })
      if (saved) { setStatus('Scenario saved to the active workspace.'); setName('') }
    }}><label>Scenario name<input value={name} disabled={locked} required maxLength={100} onChange={event => setName(event.target.value)}/></label><Button type="submit" disabled={locked || !input.failures.length}>Save scenario</Button></form>
      {status && <p role="status">{status}</p>}{!runs.length ? <p>No saved runs yet.</p> : <div className="city-list">{runs.map(run => <button key={run.id} type="button" onClick={() => update(run)}><strong>{run.title}</strong><small>{new Date(run.time).toLocaleString()} · {run.failures.length} starting entities</small></button>)}</div>}
    </Card>
  </div>
}




