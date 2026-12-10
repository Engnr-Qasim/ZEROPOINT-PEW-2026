import { useEffect, useState } from 'react'
import { Activity, Check, ChevronRight, CircleHelp, GitFork, Pause, Play, RotateCcw, ShieldPlus } from 'lucide-react'
import { Button } from './ui/button'
import { Card } from './ui/card'
import { CascadeGraph } from '../city/CascadeGraph'
import { continuity, simulate } from '../simulation'
import type { Scenario } from '../scenarios'

export function Simulation({ scenario, compact = false }: { scenario: Scenario; compact?: boolean }) {
  const [failures, setFailures] = useState([scenario.initial])
  const [severity, setSeverity] = useState(100)
  const [mitigated, setMitigated] = useState(false)
  const [step, setStep] = useState(0)
  const [playing, setPlaying] = useState(false)
  const frames = simulate(scenario, failures, severity / 100, mitigated)
  const frame = frames[Math.min(step, frames.length - 1)]
  const baseline = continuity(scenario, simulate(scenario, failures, severity / 100).at(-1) ?? {})
  const protectedScore = continuity(scenario, simulate(scenario, failures, severity / 100, true).at(-1) ?? {})
  useEffect(() => {
    if (!playing || step >= frames.length - 1) return
    const timer = window.setTimeout(() => setStep(value => value + 1), 700)
    return () => window.clearTimeout(timer)
  }, [frames.length, playing, step])

  function changeFailure(id: string) {
    setFailures(previous => previous.includes(id) ? previous.filter(value => value !== id) : [...previous, id])
    setStep(0)
    setPlaying(false)
  }
  function replay() {
    setStep(0)
    setPlaying(true)
  }
  const isPlaying = playing && step < frames.length - 1
  const affected = scenario.entities.filter(entity => frame[entity.id] > 0)
  return <div className={compact ? 'simulation compact' : 'simulation'}>
    <Card className="graph-panel">
      <div className="panel-heading"><div><h2><GitFork size={17}/> Dependency propagation</h2><p>Choose starting disruptions, then replay the cascade.</p></div><span className="pill">{affected.length} affected</span></div>
      <p className="cascade-stage">{step === 0 ? "Pulse Zero · Initial disruption" : "Wave " + step}</p>
      <div className="table-scroll cascade-scroll" data-pulse={isPlaying && step === 0} tabIndex={0} role="region" aria-label="Scenario cascade"><CascadeGraph graph={scenario} failures={failures} affected={scenario.entities.filter(node => (frames.at(-1)?.[node.id] ?? 0) > 0)} frame={frame} waves={frames} wave={step} onToggle={changeFailure}/></div>
      <details className="city-details"><summary>Choose starting disruptions</summary><div className="network">
        {scenario.entities.map(entity => {
          const incoming = scenario.dependencies.filter(edge => edge.to === entity.id)
          return <div className="network-row" key={entity.id}>
            <button type="button" className="node" aria-pressed={failures.includes(entity.id)} onClick={() => changeFailure(entity.id)}>
              <span className={frame[entity.id] ? 'node-dot hot' : 'node-dot'} />
              <span><strong>{entity.name}</strong><small>{entity.kind}</small></span>
              <span className="loss">{Math.round(frame[entity.id] * 100)}%</span>
            </button>
            {incoming.length > 0 && <span className="incoming"><ChevronRight size={13}/>{incoming.map(edge => scenario.entities.find(item => item.id === edge.from)?.name).join(' / ')}</span>}
          </div>
        })}
      </div>
      </details>
      <div className="timeline">
        <Button onClick={replay} disabled={!failures.length || severity === 0}><RotateCcw size={16}/> Replay</Button>
        <Button aria-label={isPlaying ? 'Pause simulation' : 'Play simulation'} disabled={frames.length < 2} onClick={() => {
          if (isPlaying) setPlaying(false)
          else if (step >= frames.length - 1) replay()
          else setPlaying(true)
        }}>{isPlaying ? <Pause size={16}/> : <Play size={16}/>}</Button>
        <label><span>Wave {Math.min(step, frames.length - 1)} / {frames.length - 1}</span><input type="range" aria-label="Simulation wave" min={0} max={Math.max(1, frames.length - 1)} disabled={frames.length < 2} value={step} onChange={event => { setStep(Number(event.target.value)); setPlaying(false) }}/></label>
      </div>
      <div className="wave-chart" aria-label="Modeled continuity by wave">
        <span className="label">Continuity by wave</span>
        <div>{frames.map((snapshot, index) => {
          const score = continuity(scenario, snapshot)
          return <button key={index} type="button" className="wave-bar" aria-pressed={step === index} onClick={() => { setStep(index); setPlaying(false) }} aria-label={'Wave ' + index + ', ' + score + '% continuity'}><strong>{score}%</strong><span><i style={{ height: score + '%' }}/></span><small>W{index}</small></button>
        })}</div>
      </div>
      {!failures.length && <p className="empty">Select an entity to start a scenario.</p>}
    </Card>
    <Card className="comparison">
      <div className="panel-heading"><h2><ShieldPlus size={17}/> Prevention comparison</h2></div>
      <label className="severity">Starting severity <strong>{severity}%</strong><input aria-label="Starting severity" type="range" min={0} max={100} value={severity} onChange={event => { setSeverity(Number(event.target.value)); setPlaying(false); setStep(0) }}/></label>
      <div className="compare-values"><div><span>Baseline</span><strong>{baseline}%</strong><progress value={baseline} max={100}/></div><div><span>With measure</span><strong>{protectedScore}%</strong><progress value={protectedScore} max={100}/></div></div>
      <p className="metric-note"><Activity size={14}/> Modeled service continuity at final wave</p>
      <h3>{scenario.measure.name}</h3><p>{scenario.measure.reason}</p>
      <Button variant={mitigated ? 'outline' : 'primary'} onClick={() => { setMitigated(value => !value); replay() }}>{mitigated && <Check size={16}/>} {mitigated ? 'Remove measure' : 'Apply measure'}</Button>
      <details><summary><CircleHelp size={14}/> Model assumptions</summary><p>Each wave passes loss along dependencies in proportion to dependency strength and remaining backup capacity. The strongest incoming loss dominates. Continuity is the weighted share of capacity remaining.</p></details>
    </Card>
  </div>
}

