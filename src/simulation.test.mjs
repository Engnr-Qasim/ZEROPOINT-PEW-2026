import { test } from 'node:test'
import assert from 'node:assert/strict'
import { scenarios } from './scenarios.ts'
import { continuity, simulate } from './simulation.ts'

for (const scenario of scenarios) {
  test(scenario.title + ' replays and improves with its preventive measure', () => {
    const failures = [scenario.initial]
    const frames = simulate(scenario, failures, 1)
    assert.equal(frames[0][scenario.initial], 1)
    assert.equal(Object.values(frames[0]).filter(Boolean).length, 1)
    assert.ok(frames.length > 1)
    assert.deepEqual(frames, simulate(scenario, failures, 1))
    assert.ok(continuity(scenario, simulate(scenario, failures, 1, true).at(-1)) > continuity(scenario, frames.at(-1)))
  })
}

test('empty and zero-severity scenarios keep full continuity', () => {
  const scenario = scenarios[0]
  assert.equal(continuity(scenario, simulate(scenario, [], 1)[0]), 100)
  assert.equal(continuity(scenario, simulate(scenario, [scenario.initial], 0)[0]), 100)
})

test('multiple starting disruptions combine with incoming loss', () => {
  const scenario = scenarios[0]
  const frames = simulate(scenario, ['coordinator', 'schedule'], .5)
  assert.equal(frames[0].coordinator, .5)
  assert.equal(frames[0].schedule, .5)
  assert.equal(frames[1].briefing, .5 * .77)
  assert.equal(frames.at(-1).schedule, .5)
})

test('a cycle with attenuating edges stabilizes within the wave bound', () => {
  const scenario = { ...scenarios[0], dependencies: [...scenarios[0].dependencies, { from: 'schedule', to: 'coordinator', strength: .5 }] }
  const frames = simulate(scenario, ['coordinator'], 1)
  assert.ok(frames.length <= scenario.entities.length)
  assert.equal(frames.at(-1).coordinator, 1)
})

