import { validateModel } from './engine.ts'
import type { Incident, Run } from './engine.ts'
import type { Model, ModelEdge, ModelRecord, Organization } from './model.ts'

export type ActionPlan = Record<string, { status: string; owner: string; recovery?: string }>
export type WorkspaceData = { model: Model; runs: Run[]; incidents: Incident[]; plan?: ActionPlan }
export type CloudActivity = { id: string; name: string; created_at: string; created_by: string | null; details: { title?: string; status?: string; previous_status?: string; count?: number } }
type Kind = 'organization' | 'department' | 'employee' | 'responsibility' | 'resource' | 'dependency' | 'incident' | 'scenario' | 'simulation_result' | 'recommendation' | 'recovery_plan'
type Document = { kind: Kind; record_id: string; payload: object }
export type CloudRecord = Document & { revision: string }
export type RecordChange = Omit<Document, 'payload'> & { payload: object | null; revision: string | null }
export type CloudState = { role: 'owner' | 'editor' | 'viewer'; records: CloudRecord[]; activity: CloudActivity[] }
export const emptyWorkspace: WorkspaceData = { model: { organizations: [], records: [], edges: [] }, runs: [], incidents: [], plan: {} }

function documents(data: WorkspaceData) {
  const rows: Document[] = []
  for (const item of data.model.organizations) rows.push({ kind: 'organization', record_id: item.id, payload: item })
  for (const item of data.model.records) {
    const kind = item.kind === 'Department' ? 'department' : item.kind === 'Employee' ? 'employee' : item.kind === 'Responsibility' ? 'responsibility' : 'resource'
    rows.push({ kind, record_id: item.id, payload: item })
  }
  for (const item of data.model.edges) rows.push({ kind: 'dependency', record_id: item.from + '/' + item.to, payload: item })
  for (const item of data.incidents) rows.push({ kind: 'incident', record_id: item.id, payload: item })
  for (const { result, ...item } of data.runs) {
    rows.push({ kind: 'scenario', record_id: item.id, payload: item })
    if (result) rows.push({ kind: 'simulation_result', record_id: item.id, payload: { id: item.id, ...result } })
  }
  for (const [id, item] of Object.entries(data.plan ?? {})) {
    rows.push({ kind: 'recommendation', record_id: id, payload: { id, status: item.status, owner: item.owner } })
    if (item.recovery) rows.push({ kind: 'recovery_plan', record_id: id, payload: { id, description: item.recovery } })
  }
  return rows
}

const rowKey = (row: Pick<Document, 'kind' | 'record_id'>) => row.kind + ':' + row.record_id
const normalized = (value: object) => JSON.stringify(value, (_, item: unknown) =>
  item && typeof item === 'object' && !Array.isArray(item) ? Object.fromEntries(Object.entries(item).sort(([a], [b]) => a.localeCompare(b))) : item)

export function recordChanges(previous: CloudRecord[], next: WorkspaceData): RecordChange[] {
  const existing = new Map(previous.map(row => [rowKey(row), row]))
  const changes: RecordChange[] = []
  for (const row of documents(next)) {
    const before = existing.get(rowKey(row))
    existing.delete(rowKey(row))
    if (!before || normalized(before.payload) !== normalized(row.payload)) changes.push({ ...row, revision: before?.revision ?? null })
  }
  for (const { kind, record_id, revision } of existing.values()) changes.push({ kind, record_id, revision, payload: null })
  return changes
}

export function decodeRecords(records: CloudRecord[]): WorkspaceData {
  const groups = new Map<Kind, object[]>()
  for (const row of records) {
    const group = groups.get(row.kind) ?? []
    group.push(row.payload)
    groups.set(row.kind, group)
  }
  const items = <T,>(kind: Kind) => (groups.get(kind) ?? []) as T[]
  const model = validateModel({
    organizations: items<Organization>('organization'),
    records: (['department', 'employee', 'responsibility', 'resource'] as const).flatMap(kind => items<ModelRecord>(kind)),
    edges: items<ModelEdge>('dependency'),
  })
  const newest = <T,>(rows: T[], date: (row: T) => string) => [...rows].sort((a, b) => date(b).localeCompare(date(a)))
  const results = new Map(items<NonNullable<Run['result']> & { id: string }>('simulation_result').map(({ id, ...result }) => [id, result]))
  const recovery = new Map(items<{ id: string; description: string }>('recovery_plan').map(item => [item.id, item.description]))
  return {
    model, runs: newest(items<Run>('scenario'), item => item.time).map(item => ({ ...item, result: results.get(item.id) })),
    incidents: newest(items<Incident>('incident'), item => item.updated),
    plan: Object.fromEntries(items<ActionPlan[string] & { id: string }>('recommendation').map(({ id, ...plan }) => [id, { ...plan, recovery: recovery.get(id) }])),
  }
}
