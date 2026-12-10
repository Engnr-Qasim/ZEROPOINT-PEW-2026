import { useEffect, useMemo, useState } from 'react'
import { Button } from '../components/ui/button'
import { Card } from '../components/ui/card'
import { Provenance } from '../components/ui/provenance'
import { CascadeGraph } from './CascadeGraph'
import { labLink } from './CityMap'
import { analyze, defaultInput, dependencyCycle } from './engine'
import { toScenario } from './model'
import type { Model } from './model'

import type { ActionPlan } from './cloudRecords'
export type { ActionPlan } from './cloudRecords'

export function XRay({ model, initial, plan, save, locked = false }: { model: Model; initial?: string; plan: ActionPlan; save: (plan: ActionPlan) => void; locked?: boolean }) {
  const [selected, setSelected] = useState(initial ?? '')
  const [scope, setScope] = useState('city')
  const [scan, setScan] = useState(0)
  const [wave, setWave] = useState(0)
  const graph = useMemo(() => toScenario(model, ''), [model])
  const findings = useMemo(() => {
    const records = new Map(model.records.map(record => [record.id, record]))
    const sites = new Set([scope, ...model.records.filter(record => record.org === scope).map(record => record.id)])
    const weak = new Map<string, Model['edges']>()
    for (const edge of model.edges) {
      if (!edge.strength || (edge.backup ?? 0) >= .25) continue
      if (scope !== 'city' && !sites.has(edge.from) && !sites.has(edge.to)) continue
      const links = weak.get(edge.from) ?? []
      links.push(edge)
      weak.set(edge.from, links)
    }
    return graph.entities.flatMap(node => {
      const links = weak.get(node.id)
      if (!links) return []
      const record = records.get(node.id)
      const flags = [links.length > 1 ? 'Concentrated dependency' : 'Low backup coverage']
      if (record?.kind === 'Employee') {
        if (!record.backup || records.get(record.backup)?.available === false) flags.push('No available assigned alternate')
        if (!record.documented) flags.push('Handover documentation missing')
      }
      if (['Asset', 'Resource', 'Supplier'].includes(node.kind)) flags.push(record?.alternative && records.get(record.alternative)?.available ? 'Verify assigned alternative capacity' : 'No available assigned alternative resource')
      return [{ node, links, flags, exposure: links.reduce((sum, edge) => sum + edge.strength * (1 - (edge.backup ?? 0)), 0) }]
    }).sort((a, b) => b.exposure - a.exposure || a.node.id.localeCompare(b.node.id))
  }, [graph, model, scope])
  const cycle = useMemo(() => dependencyCycle(model), [model])
  const finding = findings.find(item => item.node.id === selected) ?? findings[0]
  const source = finding?.node.id
  const result = useMemo(() => source ? analyze(model, { ...defaultInput, scope, failures: [source] }) : undefined, [model, scope, source])
  const waveCount = result?.baseline.length ?? 0
  const scanning = scan > 0 && wave < waveCount
  useEffect(() => {
    if (!scanning) return
    const timer = window.setTimeout(() => setWave(value => value + 1), 1250 / waveCount)
    return () => window.clearTimeout(timer)
  }, [scan, scanning, wave, waveCount])
  function selectSource(id: string) {
    setScan(0)
    setSelected(id)
  }
  const action = finding ? plan[finding.node.id] : undefined
  return <div className="city-stack">
    <div className="city-hero"><div><p className="eyebrow">DEPENDENCY ANALYSIS · SYNTHETIC OPERATIONS</p><h1>ZEROPOINT X-RAY</h1><p>Inspect weak links and test what happens when an upstream capability fails.</p></div></div>
    <Card className="city-padding"><div className="city-filters"><label>Workspace scope<select value={scope} onChange={event => { setScan(0); setScope(event.target.value) }}><option value="city">Entire Peshawar model</option>{model.organizations.map(org => <option key={org.id} value={org.id}>{org.name}</option>)}</select></label><span>{findings.length} upstream sources with backup below 25%</span></div><p>{cycle.length ? 'A directed cycle exists in the workspace.' : 'No directed dependency cycles detected in the workspace.'}</p>{cycle.length > 0 && <details><summary>Inspect one cycle</summary><p>{cycle.map(id => graph.entities.find(node => node.id === id)?.name ?? id).join(' → ')}</p><p>Review whether a backup can serve one of these links without depending on the same loop.</p></details>}</Card>
    {finding && result && <div className="xray-field">
      <Card className="city-padding"><h2>Upstream sources</h2><div className="city-list explorer-results">{findings.map(item => <button key={item.node.id} type="button" aria-pressed={item === finding} onClick={() => selectSource(item.node.id)}>{item.node.name}<small>{item.links.length} weak links · {item.flags[0]}</small></button>)}</div></Card>
      <Card className="city-padding city-stack xray-visual"><div className="visual-header"><h2>{finding.node.name}</h2><Provenance kind="modeled"/></div><p>{finding.flags.join(' · ')}</p>
        <div className="visual-header"><Button onClick={() => { setWave(window.matchMedia('(prefers-reduced-motion: reduce)').matches ? waveCount : 0); setScan(value => value + 1) }}>Run X-RAY</Button><span role="status" key={scan}>{scanning ? 'Scanning modeled dependency network…' : scan > 0 ? 'X-RAY complete · ' + finding.links.length + ' low-backup links' : 'Dependency evidence'}</span></div>
        <dl className="signal-readouts"><div><dt>Downstream impact</dt><dd>{result.affected.length} systems</dd></div><div><dt>Weak direct links</dt><dd>{finding.links.length}</dd></div><div><dt>Modeled continuity</dt><dd>{result.baseScore}% → {result.improvedScore}%</dd></div></dl>
        <div className="scan-field" key={scan} data-scan={scanning}>
          <div className="table-scroll cascade-scroll" tabIndex={0} role="region" aria-label="Modeled impact graph"><CascadeGraph graph={result.graph} failures={[finding.node.id]} affected={result.affected} frame={(scanning ? result.baseline[wave] : result.baseline.at(-1)) ?? {}} waves={result.baseline} wave={scanning ? wave : undefined} actionLabel="Inspect as upstream source" onToggle={selectSource} canToggle={id => id !== finding.node.id && findings.some(item => item.node.id === id)}/></div>
        </div>
        <details className="scan-findings" data-revealed={scan > 0 && !scanning} open={scan > 0 && !scanning || undefined}><summary>Direct dependencies with low backup</summary><ul>{finding.links.map(edge => <li key={edge.to}>{graph.entities.find(node => node.id === edge.to)?.name ?? edge.to} · {edge.type} · {Math.round((edge.backup ?? 0) * 100)}% backup</li>)}</ul></details>
        <p>Assign an alternate capability, confirm capacity with the responsible team and test the handover in the Simulation Lab.</p>
        <form className="city-form" key={finding.node.id} onSubmit={event => {
          event.preventDefault()
          const data = new FormData(event.currentTarget)
          if (!locked) save({ ...plan, [finding.node.id]: { owner: String(data.get('owner')).trim(), status: String(data.get('status')), recovery: String(data.get('recovery')).trim() || undefined } })
        }}><label>Responsible role<input name="owner" maxLength={100} defaultValue={action?.owner}/></label><label>Recommendation status<select name="status" defaultValue={action?.status ?? 'Proposed'}>{['Proposed', 'Accepted', 'Rejected', 'In progress', 'Complete'].map(status => <option key={status}>{status}</option>)}</select></label><label>Recovery plan<input name="recovery" maxLength={500} defaultValue={action?.recovery}/></label><div className="city-filters"><Button type="submit" disabled={locked}>Save action</Button><Button asChild variant="primary"><a href={labLink(finding.node.id) + '?scope=' + encodeURIComponent(scope)}>Test virtual prevention</a></Button></div>{action && <p role="status">Saved as {action.status.toLowerCase()}{action.owner && ' · ' + action.owner}</p>}</form>
      </Card></div>}
    {!finding && <p>No links below 25% backup in this scope.</p>}
  </div>
}
