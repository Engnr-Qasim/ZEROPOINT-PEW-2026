import { useId, useState } from 'react'
import { explainWave } from './engine'
import type { Entity, Scenario } from '../scenarios'

type GraphProps = {
  graph: Scenario
  failures: string[]
  affected: Entity[]
  frame: Record<string, number>
  waves?: Record<string, number>[]
  wave?: number
  propagation?: Record<string, number>[]
  baseline?: Record<string, number>
  actionLabel?: string
  onToggle?: (id: string) => void
  canToggle?: (id: string) => boolean
  comparison?: 'baseline' | 'protected'
}

export function CascadeGraph({ graph, failures, affected, frame, waves, wave, propagation, baseline, actionLabel, onToggle, canToggle, comparison }: GraphProps) {
  const arrow = useId()
  const [selected, setSelected] = useState('')
  const [hovered, setHovered] = useState('')
  const starts = new Set(failures)
  const names = new Map(graph.entities.map(node => [node.id, node.name]))
  const dependencies = graph.dependencies.filter(edge => edge.strength > 0)
  const direct = new Set(dependencies.filter(edge => starts.has(edge.from)).map(edge => edge.to))
  const columns: Entity[][] = [graph.entities.filter(node => starts.has(node.id)), [], [], []]
  for (const node of affected) {
    if (starts.has(node.id)) continue
    const onset = waves?.findIndex(snapshot => (snapshot[node.id] ?? 0) > 0) ?? -1
    const column = onset > 0 ? Math.min(onset, 3) : direct.has(node.id) ? 1 : 2
    columns[column].push(node)
  }
  const positions = new Map(columns.flatMap((nodes, column) => nodes.slice(0, 6).map((node, index) =>
    [node.id, { node, x: 94 + column * 191, y: 60 + index * 51 }] as const)))
  const focus = positions.get(hovered || selected)?.node ?? columns[0][0]
  const upstream = new Set<string>()
  const downstream = new Set<string>()
  const traced = new Set<Scenario['dependencies'][number]>()
  const arrivals = new Set<Scenario['dependencies'][number]>()
  const transmitted = new Set<Scenario['dependencies'][number]>()
  if (waves && comparison !== 'protected') {
    const last = wave ?? waves.length - 1
    for (let index = 1; index <= last; index++) {
      for (const edge of explainWave(graph, waves, index, propagation ?? waves)) {
        transmitted.add(edge)
        if (index === wave) arrivals.add(edge)
      }
    }
  }
  const carriesLoss = (edge: Scenario['dependencies'][number]) => waves && comparison !== 'protected'
    ? transmitted.has(edge)
    : (frame[edge.from] ?? 0) > 0 && (frame[edge.to] ?? 0) > 0 && (edge.backup ?? 0) < 1
  function trace(direction: 'from' | 'to', visited: Set<string>) {
    const other = direction === 'from' ? 'to' : 'from'
    const queue = [focus.id]
    visited.add(focus.id)
    for (const id of queue) {
      for (const edge of dependencies) {
        if (edge[direction] !== id || !carriesLoss(edge)) continue
        traced.add(edge)
        if (!visited.has(edge[other])) { visited.add(edge[other]); queue.push(edge[other]) }
      }
    }
    visited.delete(focus.id)
  }
  if (!focus) return <p className="graph-empty">Select a starting disruption to trace its dependencies.</p>
  trace('to', upstream)
  trace('from', downstream)
  const links = dependencies.filter(edge => edge.to === focus.id && traced.has(edge))
  const loss = frame[focus.id] ?? 0
  const condition = (value: number) => value >= .75 ? 'Critical' : value >= .25 ? 'Degraded' : value > 0 ? 'Warning' : 'Operational'
  const height = 91 + (Math.max(...columns.map(nodes => Math.min(nodes.length, 6))) - 1) * 51
  return <div className="cascade-diagram" data-comparison={comparison} onPointerLeave={() => setHovered('')}>
    <svg className="cascade-graph" viewBox={`0 0 761 ${height}`} aria-label="Modeled disruption and directed dependencies" role="group">
      <defs><marker id={arrow} viewBox="0 0 8 8" markerWidth="6" markerHeight="6" refX="7" refY="4" orient="auto"><path d="M0 0 8 4 0 8Z" fill="context-stroke"/></marker></defs>
      {(waves ? ['Pulse Zero', 'Wave 1', 'Wave 2', 'Wave 3+'] : ['Initial disruption', 'Direct links', 'Further effects', '']).map((title, index) =>
        <text className="graph-column" key={title} x={94 + index * 191} y="21" textAnchor="middle">{title}</text>)}
      {dependencies.map(edge => {
        const from = positions.get(edge.from), to = positions.get(edge.to)
        if (!from || !to || from === to) return null
        const forward = from.x < to.x
        const start = from.x + (forward ? 81 : -81), end = to.x + (from.x > to.x ? 84 : -84)
        const bend = from.x === to.x ? start - 21 : (start + end) / 2
        const active = carriesLoss(edge)
        const arriving = arrivals.has(edge)
        const preserved = comparison === 'protected' && (frame[edge.to] ?? 0) < (baseline?.[edge.to] ?? 0)
        return <path key={edge.from + '/' + edge.to} className="cascade-edge" data-arriving={arriving ? wave : undefined} data-active={active} data-traced={traced.has(edge)} data-preserved={preserved} d={`M${start} ${from.y} C${bend} ${from.y}, ${bend} ${to.y}, ${end} ${to.y}`} fill="none" markerEnd={`url(#${arrow})`}>
          <title>{names.get(edge.from) + ' → ' + names.get(edge.to) + ' · ' + Math.round(edge.strength * 100) + '% strength · ' + Math.round((edge.backup ?? 0) * 100) + '% backup'}</title>
        </path>
      })}
      {[...positions.values()].map(({ node, x, y }) => {
        const value = frame[node.id] ?? 0
        return <g key={node.id} className="cascade-node" data-state={condition(value).toLowerCase()} data-start={starts.has(node.id)} data-focus={focus.id === node.id}
          data-chain={upstream.has(node.id) || downstream.has(node.id)} role="button" tabIndex={0} aria-label={node.name + ', ' + condition(value) + ', ' + Math.round(value * 100) + '% loss'} aria-pressed={selected === node.id}
          transform={`translate(${x} ${y})`} onPointerEnter={() => setHovered(node.id)} onFocus={() => setHovered(node.id)} onBlur={() => setHovered('')}
          onClick={() => setSelected(node.id)} onKeyDown={event => { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); setSelected(node.id) } }}>
          <title>{node.name + ' · ' + node.kind}</title><rect x="-81" y="-17" width="162" height="35" rx="2"/>
          {starts.has(node.id) && <rect className="pulse-outline" x="-81" y="-17" width="162" height="35" rx="2"/>}
          <circle cx="-70" r="3"/><text x="-60" y="4">{node.name.length > 17 ? node.name.slice(0, 16) + '…' : node.name}</text><text x="72" y="4" textAnchor="end">{Math.round(value * 100)}%</text>
        </g>
      })}
    </svg>
    <aside className="graph-evidence" aria-label="Dependency evidence" aria-live="off">
      <div><span>Inspected system</span><strong>{focus.name}</strong><small>{condition(loss)} · {Math.round(loss * 100)}% modeled loss</small></div>
      <div><span>Why it was affected</span><small>{starts.has(focus.id) ? 'Starting disruption' : links.length ? links.map(edge => names.get(edge.from) + ' (' + Math.round((edge.backup ?? 0) * 100) + '% backup)').join(' · ') : 'No active incoming link in this view'}</small></div>
      <div><span>Downstream impact</span><small>{downstream.size ? [...downstream].slice(0, 3).map(id => names.get(id)).join(' · ') + (downstream.size > 3 ? ` +${downstream.size - 3}` : '') : 'No connected affected systems'}</small></div>
      {onToggle && (canToggle?.(focus.id) ?? true) && <button className="button" type="button" onClick={() => onToggle(focus.id)}>{actionLabel ?? (wave === undefined ? 'Open system' : starts.has(focus.id) ? 'Remove starting failure' : 'Set as starting failure')}</button>}
    </aside>
    {columns.some(nodes => nodes.length > 6) && <p className="graph-limit">Showing up to six systems per column. Evidence includes connected systems outside the diagram.</p>}
  </div>
}
