import { useState } from 'react'
import type { FormEvent } from 'react'
import { Button } from '../components/ui/button'
import { Card } from '../components/ui/card'
import { categories, kinds, toScenario } from './model'
import type { Category, Model, ModelRecord, Organization, RecordKind } from './model'
import { deleteModelItem, findCycle, parseCsv, validateModel } from './engine'
import { labLink } from './CityMap'

type Props = { model: Model; current?: Organization; commit: (value: Model) => boolean | Promise<boolean> }
const value = (form: FormData, key: string) => String(form.get(key) ?? '').trim()
const templates = {
  Hospital: ['Clinical operations', 'Continue essential care'],
  University: ['Academic operations', 'Maintain teaching and assessment'],
  Industry: ['Production', 'Maintain manufacturing output'],
  Business: ['Customer operations', 'Maintain customer service'],
  Government: ['Public operations', 'Maintain public service delivery'],
} as const

export function Builder({ model, current, commit, view, locked = false }: Props & { view: string; locked?: boolean }) {
  const [step, setStep] = useState(view === 'organization' && !current ? 'setup' : 'records')
  const [selection, setSelection] = useState(current?.id ?? 'uet')
  const [recordId, setRecordId] = useState('')
  const [creating, setCreating] = useState(view === 'organization' && !current)
  const [filter, setFilter] = useState(view === 'human' ? 'Employee' : view === 'resources' ? 'Resource' : '')
  const [message, setMessage] = useState('')
  const [failure, setFailure] = useState(false)
  const [source, setSource] = useState('')
  const [target, setTarget] = useState('')
  const [edgeId, setEdgeId] = useState('')
  const [deleteId, setDeleteId] = useState('')
  const active = model.organizations.find(org => org.id === selection) ?? model.organizations[0]
  const records = model.records.filter(record => record.org === active?.id)
  const editing = records.find(record => record.id === recordId)
  const graph = toScenario(model, '')
  const labels = new Map(graph.entities.map(node => [node.id, node.name]))
  const localIds = new Set([active?.id, ...records.map(record => record.id)])
  const edges = model.edges.filter(edge => localIds.has(edge.from) || localIds.has(edge.to))
  const linked = model.edges.find(edge => edge.from + '/' + edge.to === edgeId)

  async function update(next: () => Model, success: string) {
    if (locked) return false
    setMessage('')
    try {
      if (!await commit(validateModel(next()))) return false
      setMessage(success); setFailure(false); return true
    }
    catch (error) { setMessage(error instanceof Error ? error.message : 'Change could not be saved.'); setFailure(true); return false }
  }
  async function organization(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    const id = !creating && active ? active.id : crypto.randomUUID()
    const next: Organization = { ...(!creating && active ? active : {}), id, name: value(form, 'name'), category: value(form, 'category') as Category, district: value(form, 'district'), lat: Number(value(form, 'lat')), lon: Number(value(form, 'lon')), fictional: creating || active?.fictional, locationPrecision: !creating && active && active.lat === Number(value(form, 'lat')) && active.lon === Number(value(form, 'lon')) ? active.locationPrecision : undefined }
    const template = value(form, 'template') as keyof typeof templates
    if (await update(() => {
      const organizations = [...model.organizations.filter(item => item.id !== id), next]
      if ((!creating && active) || !Object.hasOwn(templates, template)) return { ...model, organizations }
      const [departmentName, responsibilityName] = templates[template]
      const department = crypto.randomUUID(), employee = crypto.randomUUID(), responsibility = crypto.randomUUID()
      return { organizations, records: [...model.records,
        { id: department, org: id, name: departmentName, kind: 'Department', criticality: 3 },
        { id: employee, org: id, name: 'Primary role (placeholder)', kind: 'Employee', parent: department, available: true, criticality: 3 },
        { id: responsibility, org: id, name: responsibilityName, kind: 'Responsibility', parent: department, criticality: 4 },
      ], edges: [...model.edges,
        { from: employee, to: responsibility, type: 'Staffing', strength: 1, backup: 0 },
        { from: responsibility, to: department, type: 'Operational', strength: .8, backup: 0 },
        { from: department, to: id, type: 'Service delivery', strength: .75, backup: 0 },
      ] }
    }, template ? 'Organization saved. Review the starter roles, add resources and test continuity.' : 'Organization saved.')) { setCreating(false); setSelection(id); setRecordId(''); setStep('records') }
  }
  async function saveRecord(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!active) return
    const element = event.currentTarget
    const form = new FormData(element)
    const kind = value(form, 'kind') as RecordKind
    const record: ModelRecord = { id: editing?.id ?? crypto.randomUUID(), org: active.id, name: value(form, 'name'), kind, parent: kind !== 'Department' ? value(form, 'parent') || undefined : undefined, skills: value(form, 'skills'), designation: value(form, 'designation'), backup: kind === 'Employee' ? value(form, 'backup') || undefined : undefined, alternative: ['Asset', 'Resource', 'Supplier'].includes(kind) ? value(form, 'alternative') || undefined : undefined, available: form.has('available'), documented: form.has('documented'), criticality: Number(value(form, 'criticality')) }
    if (await update(() => ({ ...model, records: [...model.records.filter(item => item.id !== editing?.id), record] }), 'Record saved.')) {
      setRecordId('')
      element.reset()
    }
  }
  function moveRecord(id: string, department: ModelRecord) {
    const record = records.find(item => item.id === id)
    if (!record || record.kind === 'Department' || department.kind !== 'Department') return
    void update(() => ({ ...model, records: model.records.map(item => item.id === id ? { ...item, parent: department.id } : item) }), 'Record moved to ' + department.name + '.')
  }
  function importRecords(text: string) {
    if (!active) return
    void update(() => {
      const [headers, ...rows] = parseCsv(text)
      if (!headers || headers[0]?.toLowerCase() !== 'kind' || headers[1]?.toLowerCase() !== 'name' || !rows.length || rows.length > 1000) throw new Error('Use a kind,name,skills header with 1–1,000 data rows.')
      const incoming = rows.map(([kind, name, skills]) => {
        if (!kinds.includes(kind as RecordKind) || !name) throw new Error('Each CSV row needs a supported kind and a name.')
        return { id: crypto.randomUUID(), org: active.id, kind: kind as RecordKind, name, skills, available: true, criticality: 2 }
      })
      return { ...model, records: [...model.records, ...incoming] }
    }, 'CSV records imported.')
  }
  return <div className="city-stack builder-flow" data-step={step}>
    <div className="city-filters">
      <select aria-label="Choose organization" value={active?.id ?? ''} onChange={event => { setSelection(event.target.value); setRecordId(''); setCreating(false); setEdgeId(''); setSource(''); setTarget('') }}>{model.organizations.map(org => <option key={org.id} value={org.id}>{org.name}</option>)}</select>
      <Button disabled={locked} onClick={() => { setCreating(true); setStep('setup') }}>New organization</Button>
      {active && <Button asChild variant="primary"><a href={labLink(active.id)}>Test continuity</a></Button>}
    </div>
    <div className="city-filters builder-steps" aria-label="Builder steps">{[['setup', '1. Organization'], ['records', '2. Operating records'], ['links', '3. Dependencies']].map(([id, label]) => <Button key={id} disabled={!active && id !== 'setup'} aria-pressed={step === id} onClick={() => setStep(id)}>{label}</Button>)}</div>
    <p className="builder-context">{step === 'setup' ? 'Choose a category and start with a template or a blank organization.' : step === 'records' ? 'Add departments first, then add people, responsibilities and resources.' : 'Connect each upstream record to a dependent record and specify the available backup.'}</p>
    {message && <p className={failure ? 'city-error' : 'city-success'} role={failure ? 'alert' : 'status'}>{message}</p>}
    <div className="city-layout builder-layout">
      <Card className="city-padding builder-organization"><h2>{creating ? 'Create organization' : 'Organization details'}</h2>
        <form className="city-form" key={creating ? 'new' : JSON.stringify(active)} onSubmit={organization}>
          {creating && <label>Starter template<select name="template"><option value="">Blank organization</option>{Object.keys(templates).map(name => <option key={name}>{name}</option>)}</select></label>}
          <label>Name<input required maxLength={160} name="name" defaultValue={!creating ? active?.name : ''}/></label>
          <label>Category<select name="category" defaultValue={!creating ? active?.category : 'Industry'}>{categories.map(item => <option key={item}>{item}</option>)}</select></label>
          <label>District or service area<input required name="district" defaultValue={!creating ? active?.district : ''}/></label>
          <div className="city-form-split"><label>Latitude<input required name="lat" type="number" min="-90" max="90" step="any" defaultValue={!creating ? active?.lat : 34.003}/></label><label>Longitude<input required name="lon" type="number" min="-180" max="180" step="any" defaultValue={!creating ? active?.lon : 71.53}/></label></div>
          <div className="city-filters"><Button variant="primary" type="submit" disabled={locked}>Save organization</Button>{creating ? <Button type="button" onClick={() => setCreating(false)}>Cancel</Button> : active && <Button type="button" disabled={locked} onClick={() => setDeleteId(active.id)}>Delete organization</Button>}</div>
        </form>
        {active && !creating && <><h3>Record CSV</h3><Button onClick={() => {
          const rows = [['kind', 'name', 'skills'], ...records.map(record => [record.kind, record.name, record.skills ?? ''])]
          const csv = rows.map(row => row.map(cell => '"' + (/^[\s]*[=+@-]/.test(cell) ? "'" : '') + cell.replace(/"/g, '""') + '"').join(',')).join('\r\n')
          const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }))
          const anchor = document.createElement('a'); anchor.href = url; anchor.download = 'zeropoint-records.csv'; anchor.click()
          window.setTimeout(() => URL.revokeObjectURL(url), 1000)
        }}>Export records</Button><label className="city-form">Select a CSV file with kind, name and optional skills<input type="file" disabled={locked} accept=".csv,text/csv" onChange={event => {
          const file = event.target.files?.[0]
          event.target.value = ''
          if (file) void file.text().then(importRecords).catch(() => { setMessage('Could not read the file.'); setFailure(true) })
        }}/></label></>}
      </Card>
      {active && <Card className="city-padding builder-record-form"><h2>{editing ? 'Edit modeled record' : 'Add modeled record'}</h2>
        <form className="city-form" key={editing ? JSON.stringify(editing) : active.id} onSubmit={saveRecord}>
          <div className="city-form-split"><label>Kind<select name="kind" defaultValue={editing?.kind ?? (filter || 'Department')}>{kinds.map(kind => <option key={kind}>{kind}</option>)}</select></label><label>Name or responsibility<input name="name" required maxLength={160} defaultValue={editing?.name}/></label></div>
          <div className="city-form-split"><label>Department<select name="parent" defaultValue={editing?.parent ?? ''}><option value="">None</option>{records.filter(item => item.kind === 'Department' && item.id !== editing?.id).map(item => <option key={item.id} value={item.id}>{item.name}</option>)}</select></label><label>Criticality<input name="criticality" type="number" min={1} max={5} required defaultValue={editing?.criticality ?? 2}/></label></div>
          <label>Designation<input name="designation" defaultValue={editing?.designation}/></label><label>Skills or handover notes<input name="skills" defaultValue={editing?.skills}/></label>
          <label>Backup employee<select name="backup" defaultValue={editing?.backup ?? ''}><option value="">None</option>{records.filter(item => item.kind === 'Employee' && item.id !== editing?.id).map(item => <option key={item.id} value={item.id}>{item.name}</option>)}</select></label>
          <label>Alternative for an asset, resource or supplier<select name="alternative" defaultValue={editing?.alternative ?? ''}><option value="">None</option>{records.filter(item => ['Asset', 'Resource', 'Supplier'].includes(item.kind) && item.id !== editing?.id).map(item => <option key={item.id} value={item.id}>{item.name}</option>)}</select></label>
          <div className="city-filters"><label><input name="available" type="checkbox" defaultChecked={editing?.available ?? true}/> Available</label><label><input name="documented" type="checkbox" defaultChecked={editing?.documented ?? false}/> Handover documented</label></div>
          <div className="city-filters"><Button type="submit" variant="primary" disabled={locked}>Save record</Button>{editing && <><Button type="button" onClick={() => setRecordId('')}>Cancel</Button><Button type="button" disabled={locked} onClick={() => setDeleteId(editing.id)}>Delete record</Button></>}</div>
        </form>
      </Card>}
    </div>
    {deleteId && <Card className="city-padding"><p>Delete {labels.get(deleteId)} and remove its linked records or dependencies?</p><div className="city-filters"><Button disabled={locked} onClick={async () => { if (await update(() => deleteModelItem(model, deleteId), 'Record and associated links deleted.')) { setDeleteId(''); setRecordId('') } }}>Confirm deletion</Button><Button onClick={() => setDeleteId('')}>Cancel</Button></div></Card>}
    {active && <div className="city-layout builder-layout">
      <Card className="city-padding builder-record-list"><div className="panel-heading"><div><h2>Modeled records</h2><p>Choose a record to edit. Drag a record onto a department or dependency endpoint.</p></div><select aria-label="Record filter" value={filter} onChange={event => setFilter(event.target.value)}><option value="">All records</option>{kinds.map(kind => <option key={kind}>{kind}</option>)}</select></div>
        <div className="city-list">{records.filter(item => !filter || item.kind === filter).map(item => <button key={item.id} type="button" aria-pressed={recordId === item.id} draggable onDragStart={event => event.dataTransfer.setData('text/plain', item.id)} onDragOver={event => { if (item.kind === 'Department') event.preventDefault() }} onDrop={event => { if (item.kind === 'Department') { event.preventDefault(); moveRecord(event.dataTransfer.getData('text/plain'), item) } }} onClick={() => { setRecordId(item.id); setStep('records') }}><strong>{item.name}</strong><small>{item.kind}{item.parent ? ' · ' + labels.get(item.parent) : ''}{item.kind === 'Employee' ? ' · ' + (item.available ? 'Available' : 'Unavailable') + ' · Backup: ' + (labels.get(item.backup ?? '') ?? 'None assigned') : ''}</small></button>)}{!records.some(item => !filter || item.kind === filter) && <p>No matching modeled records.</p>}</div>
        {editing && <Button asChild><a href={labLink(editing.id)}>Simulate selected record</a></Button>}
      </Card>
      <Card className="city-padding builder-link-form"><div className="panel-heading"><div><h2>Directed dependencies</h2><p>{edges.length} links in this model · {findCycle(model) ? 'Network contains a cycle' : 'Network has no cycles'}</p></div></div>
        <form className="city-form" key={linked ? JSON.stringify(linked) : edgeId} onSubmit={async event => {
          event.preventDefault()
          const data = new FormData(event.currentTarget)
          if (await update(() => ({ ...model, edges: [...model.edges.filter(edge => edge !== linked), { from: source, to: target, type: value(data, 'type'), strength: Number(value(data, 'strength')) / 100, backup: Number(value(data, 'backup')) / 100 }] }), 'Dependency saved.')) setEdgeId('')
        }}>
          <div className="city-form-split">{([['Upstream', source, setSource], ['Dependent', target, setTarget]] as const).map(([label, selected, setter]) => <label className="drop-endpoint" key={label} onDragOver={event => event.preventDefault()} onDrop={event => { event.preventDefault(); const id = event.dataTransfer.getData('text/plain'); if (labels.has(id)) setter(id) }}>{label}<select required value={selected} onChange={event => setter(event.target.value)}><option value="">Choose or drop a record</option>{graph.entities.map(item => <option key={item.id} value={item.id}>{item.name} ({item.id.length > 20 ? item.kind : item.id})</option>)}</select></label>)}</div>
          <label>Type<input name="type" required defaultValue={linked?.type ?? 'Operational'}/></label>
          <div className="city-form-split"><label>Strength (%)<input name="strength" type="number" required min="0" max="100" step="any" defaultValue={linked ? Number((linked.strength * 100).toFixed(2)) : 75}/></label><label>Backup capacity (%)<input name="backup" type="number" required min="0" max="100" step="any" defaultValue={linked ? (linked.backup ?? 0) * 100 : 0}/></label></div>
          <div className="city-filters"><Button variant="primary" type="submit" disabled={locked}>Save dependency</Button>{linked && <><Button type="button" onClick={() => setEdgeId('')}>Cancel</Button><Button type="button" disabled={locked} onClick={async () => { if (await update(() => ({ ...model, edges: model.edges.filter(edge => edge !== linked) }), 'Dependency removed.')) setEdgeId('') }}>Remove dependency</Button></>}</div>
        </form>
        <details className="builder-edge-list"><summary>Browse and edit {edges.length} links</summary><div className="city-list">{edges.map(edge => <button type="button" key={edge.from + edge.to} onClick={() => { setEdgeId(edge.from + '/' + edge.to); setSource(edge.from); setTarget(edge.to) }}><strong>{labels.get(edge.from)} → {labels.get(edge.to)}</strong><small>{edge.type} · {Math.round(edge.strength * 100)}% strength · {Math.round((edge.backup ?? 0) * 100)}% backup</small></button>)}</div></details>
      </Card>
    </div>}
  </div>
}



