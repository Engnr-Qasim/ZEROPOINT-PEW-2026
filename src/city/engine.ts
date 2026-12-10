import { simulate } from '../simulation.ts'
import { categories, cityEntity, hazardEntities, kinds, toScenario } from './model.ts'
import type { Model } from './model.ts'

export type RunInput = { failures: string[]; severity: number; duration: number; recovery: number; scope: string; protected: boolean; backupCapacity?: number }
export type Run = RunInput & { id: string; title: string; time: string; result?: { baseline: number; improved: number; affected: number; assumptions: string } }
export type Incident = { id: string; org: string; title: string; team: string; severity: string; status: string; updated: string; requirements?: string; history?: { status: string; time: string }[] }
export const defaultInput: RunInput = { failures: ['uet-d2-p0'], severity: 100, duration: 24, recovery: 25, scope: 'city', protected: false }

export function selectGraph(model: Model, scope: string, failures: string[]) {
  const graph = toScenario(model, failures[0] ?? '')
  if (scope === 'city') return graph
  const local = new Set([scope, ...model.records.filter(record => record.org === scope).map(record => record.id)])
  const included = new Set([...local, ...failures])
  for (const edge of graph.dependencies) {
    if (local.has(edge.to)) included.add(edge.from)
    if (local.has(edge.from)) included.add(edge.to)
  }
  return { ...graph, entities: graph.entities.filter(node => included.has(node.id)), dependencies: graph.dependencies.filter(edge => included.has(edge.from) && included.has(edge.to)) }
}
export function preciseContinuity(graph: ReturnType<typeof toScenario>, frame: Record<string, number>) {
  const weighted = graph.entities.reduce((total, node) => total + node.weight, 0)
  const loss = graph.entities.reduce((total, node) => total + node.weight * (frame[node.id] ?? 0), 0)
  return weighted ? Math.round(1000 * (1 - loss / weighted)) / 10 : 100
}
export function analyze(model: Model, input: RunInput) {
  const graph = selectGraph(model, input.scope, input.failures)
  const threshold = input.backupCapacity === undefined ? .55 : Math.max(0, Math.min(1, input.backupCapacity / 100))
  const alternatives = graph.dependencies.filter(edge => input.failures.includes(edge.from) && (edge.backup ?? 0) < threshold)
  const recordById = new Map(model.records.map(record => [record.id, record]))

  const protectedGraph = { ...graph, dependencies: graph.dependencies.map(edge => {
    if (!alternatives.includes(edge)) return edge
    const source = recordById.get(edge.from)
    const backupId = source?.backup ?? source?.alternative
    const assignedBackup = backupId ? recordById.get(backupId) : undefined
    const capacity = input.backupCapacity !== undefined ? threshold : assignedBackup?.available && !input.failures.includes(assignedBackup.id) ? .72 : .55
    return { ...edge, backup: Math.max(edge.backup ?? 0, capacity) }
  }) }
  const currentFailures = graph.entities.filter(node => recordById.get(node.id)?.available === false).map(node => node.id)
  const current = simulate(graph, currentFailures, 1)
  const existing = current.at(-1) ?? {}
  const overlay = (frames: Record<string, number>[]) => currentFailures.length ? frames.map(frame => Object.fromEntries(Object.entries(frame).map(([id, loss]) => [id, Math.max(loss, existing[id] ?? 0)]))) : frames
  const baselineWaves = simulate(graph, input.failures, input.severity / 100)
  const improvedWaves = simulate(protectedGraph, input.failures, input.severity / 100)
  const baseline = overlay(baselineWaves)
  const improved = overlay(improvedWaves)
  const frames = input.protected ? improved : baseline
  const last = frames.at(-1) ?? {}
  const affected = graph.entities.filter(node => (last[node.id] ?? 0) >= .05).sort((a, b) => last[b.id] * b.weight - last[a.id] * a.weight)
  const recover = (value: number) => Math.round(input.duration * value * (1 - input.recovery / 100))
  const coverage = (edges: typeof graph.dependencies) => edges.length ? Math.round(100 * edges.filter(edge => (edge.backup ?? 0) >= .25).length / edges.length) : 0
  const baseScore = preciseContinuity(graph, baseline.at(-1) ?? {})
  const improvedScore = preciseContinuity(graph, improved.at(-1) ?? {})
  return {
    graph, protectedGraph, activeGraph: input.protected ? protectedGraph : graph, propagation: input.protected ? improvedWaves : baselineWaves,
    frames, current, baseline, improved, affected, alternatives, recover,
    baseScore, improvedScore, baseCoverage: coverage(graph.dependencies), improvedCoverage: coverage(protectedGraph.dependencies),
    shortages: affected.filter(node => ['Asset', 'Resource', 'Supplier'].includes(node.kind)),
  }
}

export function explainWave(graph: ReturnType<typeof toScenario>, frames: Record<string, number>[], wave: number, propagation = frames) {
  if (wave < 1 || wave >= frames.length) return []
  const previous = frames[wave - 1], current = frames[wave]
  const strongest = new Map<string, typeof graph.dependencies[number]>()
  for (const edge of graph.dependencies) {
    const loss = (propagation[wave - 1][edge.from] ?? 0) * edge.strength * (1 - (edge.backup ?? 0))
    if (loss <= (previous[edge.to] ?? 0) || Math.abs(loss - (current[edge.to] ?? 0)) > 1e-10) continue
    if (!strongest.has(edge.to)) strongest.set(edge.to, edge)
  }
  return [...strongest.values()]
}
export function assessmentCandidates(model: Model, scope: string) {
  const scopeIds = new Set([scope, ...model.records.filter(record => record.org === scope).map(record => record.id)])
  return [...new Set(model.edges.filter(edge => scope === 'city' || scopeIds.has(edge.from)).map(edge => edge.from))]
}
export function assessFailures(model: Model, scope: string, failures: string[]) {
  const result = analyze(model, { ...defaultInput, scope, failures })
  const sources = new Set(failures)
  const names = new Map(result.graph.entities.map(node => [node.id, node.name]))
  const current = result.current.at(-1) ?? {}
  const impact = Object.entries(result.baseline.at(-1) ?? {}).reduce((sum, [nodeId, loss]) => sum + loss - (current[nodeId] ?? 0), 0)
  return { id: failures.join('+'), failures, name: failures.map(id => names.get(id) ?? id).join(' + '), impact, affected: result.affected.length, continuity: result.baseScore, improved: result.improvedScore, missing: result.alternatives.length, responsibilities: model.edges.filter(edge => sources.has(edge.from) && edge.type === 'Staffing').length }
}
export function assessNode(model: Model, scope: string, id: string) {
  return assessFailures(model, scope, [id])
}

export function assessmentPairs(ranked: ReturnType<typeof assessNode>[]) {
  const ids = ranked.slice(0, 4).map(item => item.id)
  return ids.flatMap((id, index) => ids.slice(index + 1).map(other => [id, other]))
}
export function rankAssessment(results: ReturnType<typeof assessNode>[]) {
  return results.sort((a, b) => b.impact - a.impact || a.id.localeCompare(b.id))
}
export function autopilot(model: Model, scope: string) {
  return rankAssessment(assessmentCandidates(model, scope).map(id => assessNode(model, scope, id)))
}
export function dependencyCycle(model: Model) {
  const adjacency = new Map<string, string[]>()
  for (const { from, to } of model.edges) {
    const targets = adjacency.get(from) ?? []
    targets.push(to)
    adjacency.set(from, targets)
  }
  const done = new Set<string>()
  const active = new Map<string, number>()
  for (const node of adjacency.keys()) {
    if (done.has(node)) continue
    const stack = [{ node, next: 0 }]
    active.set(node, 0)
    while (stack.length) {
      const current = stack[stack.length - 1]
      const target = adjacency.get(current.node)?.[current.next++]
      if (target === undefined) {
        done.add(current.node)
        active.delete(current.node)
        stack.pop()
        continue
      }
      const start = active.get(target)
      if (start !== undefined) return [...stack.slice(start).map(entry => entry.node), target]
      if (done.has(target)) continue
      active.set(target, stack.length)
      stack.push({ node: target, next: 0 })
    }
  }
  return []
}
export function findCycle(model: Model) {
  return dependencyCycle(model).length > 0
}
export function deleteModelItem(model: Model, id: string): Model {
  const removed = new Set([id])
  for (const record of model.records) if (record.org === id) removed.add(record.id)
  let size = 0
  while (size !== removed.size) {
    size = removed.size
    for (const record of model.records) if (record.parent && removed.has(record.parent)) removed.add(record.id)
  }
  return {
    organizations: model.organizations.filter(org => !removed.has(org.id)),
    records: model.records.filter(record => !removed.has(record.id)).map(record => ({ ...record,
      ...(record.backup && removed.has(record.backup) ? { backup: undefined } : {}),
      ...(record.alternative && removed.has(record.alternative) ? { alternative: undefined } : {}),
    })),
    edges: model.edges.filter(edge => !removed.has(edge.from) && !removed.has(edge.to)),
  }
}
export function validateModel(model: Model) {
  if (!model || !Array.isArray(model.organizations) || !Array.isArray(model.records) || !Array.isArray(model.edges)) throw new Error('Invalid workspace model.')
  const safeId = (id: string) => typeof id === 'string' && /^[a-zA-Z0-9_-]{1,100}$/.test(id)
  const organizations = new Set(model.organizations.map(org => org.id))
  const all = new Set([...organizations, cityEntity.id, ...hazardEntities.map(node => node.id)])
  if (organizations.size !== model.organizations.length || organizations.has(cityEntity.id) || hazardEntities.some(node => organizations.has(node.id))) throw new Error('Organization IDs must be unique.')
  for (const org of model.organizations) {
    if (!safeId(org.id) || !categories.includes(org.category) || typeof org.name !== 'string' || !org.name.trim() || org.name.length > 160 || !Number.isFinite(org.lat) || !Number.isFinite(org.lon) || Math.abs(org.lat) > 90 || Math.abs(org.lon) > 180) throw new Error('Provide a name and valid geographic coordinates.')
  }
  const records = new Map(model.records.map(record => [record.id, record]))
  for (const record of model.records) {
    if (!safeId(record.id) || !kinds.includes(record.kind) || all.has(record.id) || typeof record.name !== 'string' || !record.name.trim() || record.name.length > 160 || !organizations.has(record.org)) throw new Error('Records require a unique ID, name and organization.')
    if (record.parent && (record.parent === record.id || records.get(record.parent)?.org !== record.org || records.get(record.parent)?.kind !== 'Department' || record.kind === 'Department')) throw new Error('Choose a department in this organization.')
    if (record.backup && (record.backup === record.id || records.get(record.backup)?.org !== record.org || records.get(record.backup)?.kind !== 'Employee')) throw new Error('Choose another employee in this organization as backup.')
    if (record.alternative) {
      const replacement = records.get(record.alternative)
      const resourceKinds = ['Asset', 'Resource', 'Supplier']
      if (!resourceKinds.includes(record.kind) || !replacement || !resourceKinds.includes(replacement.kind) || replacement.org !== record.org || replacement.id === record.id) throw new Error('Choose a distinct asset, resource or supplier from this organization as the alternative.')
    }
    all.add(record.id)
  }
  const pairs = new Set<string>()
  for (const edge of model.edges) {
    const pair = edge.from + '/' + edge.to
    if (!all.has(edge.from) || !all.has(edge.to) || edge.from === edge.to || pairs.has(pair)) throw new Error('A dependency needs two distinct records and a unique direction.')
    if (typeof edge.type !== 'string' || !edge.type.trim() || edge.type.length > 100) throw new Error('A dependency requires a type of up to 100 characters.')
    if (![edge.strength, edge.backup ?? 0].every(value => Number.isFinite(value) && value >= 0 && value <= 1)) throw new Error('Strength and backup must be between 0 and 100%.')
    pairs.add(pair)
  }
  return model
}

export function parseCsv(text: string) {
  const rows: string[][] = []
  let row: string[] = [], cell = '', quoted = false
  const finish = () => { row.push(cell.trim()); if (row.some(Boolean)) rows.push(row); row = []; cell = '' }
  for (let i = 0; i < text.length; i++) {
    const char = text[i]
    if (char === '"' && quoted && text[i + 1] === '"') { cell += '"'; i++; continue }
    if (char === '"') { quoted = !quoted; continue }
    if (!quoted && char === ',') { row.push(cell.trim()); cell = ''; continue }
    if (!quoted && char === '\n') { finish(); continue }
    if (char !== '\r') cell += char
  }
  if (quoted) throw new Error('Close quoted CSV fields before importing.')
  finish()
  return rows
}
export function healthcareDiversion(severity: number, supported: boolean, duration: number) {
  const demand = Math.round(12 * duration * severity / 100)
  const capacity = [{ name: 'Hayatabad Medical Complex', perHour: 3 }, { name: 'Khyber Teaching Hospital', perHour: 4 }, { name: 'Partner hospital pool', perHour: supported ? 4 : 1 }]
  let remaining = demand
  const transfers = capacity.map(site => {
    const accepted = Math.min(remaining, site.perHour * duration)
    remaining -= accepted
    return { name: site.name, accepted, trips: Math.ceil(accepted / 2) }
  })
  return { demand, remaining, transfers }
}





