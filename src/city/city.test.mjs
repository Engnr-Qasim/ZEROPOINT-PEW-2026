import assert from 'node:assert/strict'
import { test } from 'node:test'
import { guided, seedModel, toScenario } from './model.ts'
import { analyze, assessFailures, assessmentPairs, autopilot, defaultInput, deleteModelItem, dependencyCycle, explainWave, findCycle, healthcareDiversion, parseCsv, validateModel } from './engine.ts'
import { loadLocal, saveLocal } from './storage.ts'
import { decodeRecords, emptyWorkspace, recordChanges } from './cloudRecords.ts'
import { CloudError, realtimeSignal } from './cloudTransport.ts'
import { authMessage, recoveryCallback } from './authFlow.ts'
import { readTheme, resolveTheme, themeKey } from '../theme.ts'
import { profileFields } from './profile.ts'

test('profile fields trim names and reject invalid usernames', () => {
  const form = new globalThis.FormData()
  form.set('first_name', ' Ada ')
  form.set('last_name', ' Lovelace ')
  form.set('username', 'ada_l')
  assert.deepEqual(profileFields(form), { first_name: 'Ada', last_name: 'Lovelace', username: 'ada_l', display_name: 'Ada Lovelace' })
  form.set('username', 'not a login')
  assert.equal(profileFields(form), undefined)
})

test('themes default to dark, honor stored choices and resolve the system preference', () => {
  assert.equal(readTheme({ getItem: () => null }), 'dark')
  assert.equal(readTheme({ getItem: () => 'light' }), 'light')
  assert.equal(readTheme({ getItem: name => name === themeKey ? 'dark' : null }), 'dark')
  assert.equal(readTheme({ getItem: () => 'system' }), 'system')
  assert.equal(readTheme({ getItem() { throw Error('blocked') } }), 'dark')
  assert.equal(resolveTheme('system', true), 'dark')
  assert.equal(resolveTheme('system', false), 'light')
  assert.equal(resolveTheme('light', true), 'light')
})

test('auth distinguishes provider codes and only accepts recovery callbacks', () => {
  assert.match(authMessage(new CloudError(400, 'invalid_credentials')), /incorrect/)
  assert.match(authMessage(new CloudError(400, 'email_not_confirmed')), /Confirm your email/)
  assert.match(authMessage(new CloudError(429)), /Too many requests/)
  assert.match(authMessage(new CloudError(422, 'weak_password')), /stronger password/)
  assert.match(authMessage(new CloudError(422, 'user_already_exists')), /already uses/)
  assert.match(authMessage(new CloudError(403, 'otp_expired')), /expired/)
  assert.match(authMessage(new TypeError()), /connection/)
  assert.equal(recoveryCallback('#type=recovery&access_token=fake-recovery-token'), 'fake-recovery-token')
  assert.equal(recoveryCallback('#type=signup&access_token=fake-signup-token'), undefined)
})

const model = validateModel(seedModel())

test('cloud records round-trip the model, incident, scenario result and recovery plan', () => {
  const incident = { id: 'example', org: 'uet', title: 'Exercise', team: 'Operations', status: 'Open', severity: 'Critical', updated: '2026-12-02T00:00:00Z' }
  const run = { ...defaultInput, id: 'run-1', title: 'Combined outage', time: incident.updated, result: { baseline: 90, improved: 92, affected: 10, assumptions: 'Fixture' } }
  const data = { model, runs: [run], incidents: [incident], plan: { uet: { status: 'Accepted', owner: 'Operations', recovery: 'Review alternate staffing.' } } }
  const rows = recordChanges([], data).map((row, i) => ({ ...row, revision: 'revision-' + i }))
  assert.equal(new Set(rows.map(row => row.kind)).size, 11)
  const decoded = decodeRecords(rows)
  assert.deepEqual(decoded.runs, [run])
  assert.deepEqual(decoded.plan, data.plan)
  assert.deepEqual(decoded.incidents, [incident])
  assert.deepEqual(recordChanges(rows, decoded), [])
  const [change] = recordChanges(rows, { ...decoded, incidents: [{ ...incident, status: 'Recovering' }] })
  assert.equal(change.kind, 'incident')
  assert.equal(change.revision, rows.find(row => row.kind === 'incident').revision)
  assert.deepEqual(recordChanges(rows, { ...decoded, incidents: [] }), [{ ...change, payload: null }])
  assert.deepEqual(decodeRecords([]), emptyWorkspace)
})

test('Realtime waits for the correct topic and Postgres extension and recognizes reconnects', () => {
  const topic = 'realtime:records-example'
  const message = (channel, type, payload, ref = null) => JSON.stringify([null, ref, channel, type, payload])
  assert.equal(realtimeSignal(message('other', 'postgres_changes', {}), topic, '1', null), undefined)
  assert.equal(realtimeSignal(message(topic, 'phx_reply', { status: 'ok', response: { postgres_changes: [{ id: 1 }] } }, '1'), topic, '1', null), undefined)
  assert.equal(realtimeSignal(message(topic, 'system', { extension: 'postgres_changes', status: 'ok' }), topic, '1', null), 'connected')
  assert.equal(realtimeSignal(message(topic, 'postgres_changes', {}), topic, '1', null), 'updated')
  assert.equal(realtimeSignal(message(topic, 'phx_close', {}), topic, '1', null), 'retry')
  assert.equal(realtimeSignal(message('phoenix', 'phx_reply', { status: 'ok' }, '2'), topic, '1', '2'), 'heartbeat')
  assert.match(new CloudError(500, '40001').message, /another session/)
})

test('a cascade explanation follows attenuation in the active protected graph', () => {
  const run = analyze(model, { ...defaultInput, failures: ['power', 'telecom'], protected: true })
  assert.deepEqual(explainWave(run.activeGraph, run.frames, 0), [])
  const links = explainWave(run.activeGraph, run.frames, 1)
  assert.ok(links.length)
  for (const edge of links) {
    const predicted = run.frames[0][edge.from] * edge.strength * (1 - (edge.backup ?? 0))
    assert.ok(Math.abs(predicted - run.frames[1][edge.to]) < 1e-10)
    assert.ok(run.frames[1][edge.to] > run.frames[0][edge.to])
  }
})

test('Peshawar fixtures are reproducible and all guided crises reach dependents', () => {
  assert.deepEqual(model, seedModel())
  assert.equal(model.organizations.length, 30)
  assert.equal(model.records.filter(record => record.kind === 'Employee').length, 180)
  for (const [title, id] of guided) {
    const run = analyze(model, { ...defaultInput, failures: [id] })
    assert.ok(run.frames.length > 1, title)
    assert.ok(run.affected.length > 1, title)
    assert.ok(run.improvedScore >= run.baseScore, title)
  }
})

test('cascades terminate with cycles and apply multiple simultaneous failures', () => {
  assert.equal(findCycle(model), true)
  const run = analyze(model, { ...defaultInput, failures: ['power', 'telecom'], severity: 80 })
  assert.equal(run.frames[0].power, .8)
  assert.equal(run.frames[0].telecom, .8)
  assert.ok(run.frames.length <= run.graph.entities.length)
  assert.ok(run.affected.some(node => node.id === 'hmc-d0'))
  assert.ok(run.improvedScore > run.baseScore)
})

test('Autopilot ranks candidates and evaluates virtual backups using the selected scope', () => {
  const ranking = autopilot(model, 'uet')
  assert.ok(ranking.length > 5)
  assert.ok(ranking.every((item, i) => !i || ranking[i - 1].impact >= item.impact))
  assert.ok(ranking.some(item => item.improved > item.continuity && item.missing > 0))
  assert.ok(ranking.every(item => item.id.startsWith('uet')))
})

test('combined assessment uses distinct top pairs and matches direct simulation', () => {
  const ranking = autopilot(model, 'uet')
  const pairs = assessmentPairs(ranking)
  assert.equal(pairs.length, 6)
  assert.equal(new Set(pairs.map(pair => pair.join('+'))).size, 6)
  const [failures] = pairs
  const assessment = assessFailures(model, 'uet', failures)
  assert.deepEqual(assessment.failures, failures)
  assert.equal(assessment.continuity, analyze(model, { ...defaultInput, scope: 'uet', failures }).baseScore)
})

test('adjustable virtual backup is monotonic and the cycle witness follows model edges', () => {
  const input = { ...defaultInput, failures: ['power', 'telecom'] }
  const higher = analyze(model, { ...input, backupCapacity: 100 })
  assert.ok(higher.improvedScore > analyze(model, { ...input, backupCapacity: 25 }).improvedScore)
  const cycle = dependencyCycle(model)
  assert.equal(cycle[0], cycle.at(-1))
  assert.ok(cycle.slice(1).every((id, i) => model.edges.some(edge => edge.from === cycle[i] && edge.to === id)))
})

test('an available alternate resource improves virtual backup and is cleared when removed', () => {
  const source = model.records.find(record => record.id === 'industrial-supplier')
  const replacement = { id: 'alternate-supply', name: 'Alternate supply', org: source.org, kind: 'Resource', available: true }
  const next = validateModel({ ...model, records: [...model.records.map(record => record === source ? { ...source, alternative: replacement.id } : record), replacement] })
  const input = { ...defaultInput, failures: [source.id] }
  assert.ok(analyze(next, input).improvedScore > analyze(model, input).improvedScore)
  const deleted = validateModel(deleteModelItem(next, replacement.id))
  assert.equal(deleted.records.find(record => record.id === source.id).alternative, undefined)
})

test('removing an organization cascades through its records and graph edges', () => {
  const next = validateModel(deleteModelItem(model, 'uet'))
  assert.equal(next.organizations.length, 29)
  assert.ok(next.records.every(record => record.org !== 'uet'))
  assert.ok(toScenario(next, '').entities.every(node => node.id !== 'uet'))
  assert.ok(next.edges.every(edge => !edge.from.startsWith('uet') && !edge.to.startsWith('uet')))
})

test('builder validation rejects invalid edge strength, extra endpoint and cross-organization parent', () => {
  assert.throws(() => validateModel({ ...model, edges: [{ from: 'uet', to: 'lrh', type: 'Operational', strength: 2 }] }), /between/)
  assert.throws(() => validateModel({ ...model, edges: [{ from: 'uet', to: 'missing', type: 'Operational', strength: .5 }] }), /distinct/)
  assert.throws(() => validateModel({ ...model, records: [...model.records, { id: 'staff', org: 'uet', kind: 'Employee', name: 'Fictional Employee', parent: 'lrh-d0' }] }), /department/)
  assert.deepEqual(parseCsv('kind,name,skills\r\nEmployee,"Noor, A.","Planning, audits"'), [['kind', 'name', 'skills'], ['Employee', 'Noor, A.', 'Planning, audits']])
  assert.throws(() => parseCsv('kind,name\nEmployee,"Unclosed'), /Close quoted/)
})

test('local storage loads a validated edit, recovers from invalid reads, and exposes write failures', () => {
  const data = new Map()
  const storage = { getItem: key => data.get(key) ?? null, setItem: (key, value) => data.set(key, value) }
  const updated = { ...model, organizations: model.organizations.map(org => org.id === 'uet' ? { ...org, name: 'Custom UET exercise' } : org) }
  assert.equal(saveLocal(storage, 'model', updated), '')
  assert.equal(loadLocal(storage, 'model', seedModel, validateModel).value.organizations[0].name, 'Custom UET exercise')
  data.set('model', '{invalid')
  assert.match(loadLocal(storage, 'model', seedModel, validateModel).error, /could not be read/)
  assert.match(saveLocal({ setItem() { throw Error('quota') } }, 'model', updated), /unavailable/)
})

test('hospital alternatives conserve modeled demand and reduce shortages', () => {
  const baseline = healthcareDiversion(100, false, 24)
  const protectedRun = healthcareDiversion(100, true, 24)
  assert.ok(protectedRun.remaining < baseline.remaining)
  for (const run of [baseline, protectedRun]) assert.equal(run.transfers.reduce((sum, row) => sum + row.accepted, run.remaining), run.demand)
})
