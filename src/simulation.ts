import type { Scenario } from './scenarios'

export function simulate(scenario: Scenario, failures: string[], severity: number, mitigated = false) {
  const baseline = Object.fromEntries(scenario.entities.map(entity => [entity.id, failures.includes(entity.id) ? Math.min(1, Math.max(0, severity)) : 0]))
  const frames = [baseline]
  for (let wave = 1; wave < scenario.entities.length; wave++) {
    const previous = frames[frames.length - 1]
    const next = { ...previous }
    for (const edge of scenario.dependencies) {
      const measure = scenario.measure
      const backup = mitigated && measure.from === edge.from && measure.to === edge.to ? measure.capacity : edge.backup ?? 0
      const loss = previous[edge.from] * edge.strength * (1 - backup)
      next[edge.to] = Math.max(next[edge.to], loss)
    }
    if (scenario.entities.every(entity => next[entity.id] === previous[entity.id])) break
    frames.push(next)
  }
  return frames
}
export function continuity(scenario: Scenario, frame: Record<string, number>) {
  const total = scenario.entities.reduce((sum, entity) => sum + entity.weight, 0)
  const loss = scenario.entities.reduce((sum, entity) => sum + entity.weight * (frame[entity.id] ?? 0), 0)
  return total ? Math.round(100 * (1 - loss / total)) : 100
}
