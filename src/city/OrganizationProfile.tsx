import { useState } from 'react'
import { GitFork, ScanLine } from 'lucide-react'
import { Button } from '../components/ui/button'
import { Card } from '../components/ui/card'
import { Provenance } from '../components/ui/provenance'
import { labLink } from './CityMap'
import { CascadeGraph } from './CascadeGraph'
import { analyze, defaultInput } from './engine'
import type { Model, Organization } from './model'

export function OrganizationProfile({ model, organization, privateMode }: {
  model: Model; organization: Organization; privateMode: boolean
}) {
  const [selected, setSelected] = useState(organization.id)
  const records = model.records.filter(record => record.org === organization.id)
  const record = records.find(item => item.id === selected)
  const node = record ?? organization
  const impact = analyze(model, { ...defaultInput, scope: organization.id, failures: [node.id] })
  const finalFrame = impact.baseline.at(-1) ?? {}
  const names = new Map([...model.organizations, ...model.records].map(item => [item.id, item.name]))
  const links = model.edges.filter(edge => edge.from === node.id || edge.to === node.id)
  const backup = record?.backup ?? record?.alternative
  const kinds = [...new Set(records.map(item => item.kind))]
  return <section className="organization-field" aria-label="Operational model">
    <Card className="city-padding city-stack">
      <div className="visual-header"><div><GitFork size={17}/><h2>{organization.name}</h2></div><Provenance kind={privateMode ? 'private' : 'synthetic'}/></div>
      <div className="city-list"><button type="button" aria-pressed={node.id === organization.id} onClick={() => setSelected(organization.id)}>{organization.name}<small>{organization.category} · {organization.district}</small></button></div>
      <div className="table-scroll cascade-scroll" tabIndex={0} role="region" aria-label="Organization dependency graph">
        <CascadeGraph graph={impact.graph} failures={[node.id]} affected={impact.affected} frame={finalFrame} onToggle={setSelected} canToggle={id => id !== node.id && records.some(item => item.id === id)}/>
      </div>
      <div className="organization-groups">{kinds.map(kind => <details key={kind}><summary>{kind} · {records.filter(item => item.kind === kind).length}</summary><div className="city-list">{records.filter(item => item.kind === kind).map(item => <button type="button" key={item.id} aria-pressed={node.id === item.id} onClick={() => setSelected(item.id)}>{item.name}<small>{item.parent ? names.get(item.parent) : item.kind}</small></button>)}</div></details>)}</div>
    </Card>
    <Card className="city-padding city-stack intelligence-panel">
      <div className="visual-header"><div><ScanLine size={17}/><h2>{node.name}</h2></div><Provenance kind="modeled"/></div>
      {record && <p>{record.kind}{record.criticality && ' · Criticality ' + record.criticality + '/5'}{record.available !== undefined && (record.available ? ' · Available in model' : ' · Unavailable in model')}</p>}
      {record && <p>{backup ? 'Assigned alternate: ' + (names.get(backup) ?? backup) : 'No alternate assigned to this record.'}</p>}
      <dl className="signal-readouts"><div><dt>Affected systems</dt><dd>{impact.affected.length}</dd></div><div><dt>Baseline continuity</dt><dd>{impact.baseScore}%</dd></div></dl>
      <div className="city-list">{links.slice(0, 6).map(edge => <div className="incident-row" key={edge.from + '/' + edge.to}><strong>{names.get(edge.from) ?? edge.from} → {names.get(edge.to) ?? edge.to}</strong><small>{edge.type} · {Math.round((edge.backup ?? 0) * 100)}% link backup</small></div>)}</div>
      {links.length === 0 && <p>No direct dependencies are recorded for this selection.</p>}
      <div className="city-filters"><Button asChild variant="primary"><a href={labLink(node.id)}>Simulate failure</a></Button><Button asChild><a href={'#/city-network/' + encodeURIComponent(node.id)}>Inspect dependencies</a></Button>{links.some(edge => edge.from === node.id && (edge.backup ?? 0) < .25) && <Button asChild><a href={'#/x-ray/' + encodeURIComponent(node.id)}>Open X-RAY</a></Button>}<Button asChild><a href={'#/recovery/' + encodeURIComponent(node.id)}>Recovery options</a></Button></div>
    </Card>
  </section>
}
