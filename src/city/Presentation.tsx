import { useState } from 'react'
import { Globe } from '../components/Globe'
import { Button } from '../components/ui/button'
import { CityPage } from './CityPage'
import type { useWorkspace } from './CityPage'
import { configured } from './Cloud'
import { places } from '../geography'

const scenes = [
  ['The invisible problem', 'A service can look healthy while relying on one person, one supplier or one utility. A disruption exposes those dependencies.'],
  ['Everything is connected', 'Start with the global coverage map, then explore the Peshawar demonstration twin.'],
  ['Discover hidden weaknesses', 'Select an upstream source and inspect its direct dependencies and modeled backup gaps.'],
  ['Trigger a crisis', 'Choose a guided crisis or select multiple starting failures. The same exercise stays open for the next four scenes.'],
  ['Watch the Domino Effect', 'Press Play under Cascading effects. Switch between network, timeline, hierarchy and map while keeping the same wave.'],
  ['Prevent the crisis', 'Apply the virtual preventive measures in Recovery and prevention, then replay the same disruption.'],
  ['Compare the future', 'Compare Current modeled, Crisis conditions and After prevention. Read the change in weighted continuity aloud.'],
  ['Live collaboration', 'Open the same workspace in two browser profiles. Log an incident, then change its recovery status and watch the other session update.'],
  ['Global vision', 'Add organizations and services using the same graph model, with provenance recorded alongside public geography and exercise data.'],
] as const

export function Presentation({ workspace }: { workspace: ReturnType<typeof useWorkspace> }) {
  const [scene, setScene] = useState(0)
  const [status, setStatus] = useState('')
  const [city, setCity] = useState('peshawar')
  const [reset, setReset] = useState(0)
  const [title, description] = scenes[scene]
  function move(index: number) {
    setScene(index)
    window.scrollTo(0, 0)
  }
  return <main className="presentation city-stack" id="main" onKeyDown={event => {
    if (event.ctrlKey || event.metaKey || (!event.altKey && event.target !== event.currentTarget)) return
    if (event.key === 'ArrowRight' && scene < scenes.length - 1) { event.preventDefault(); move(scene + 1) }
    if (event.key === 'ArrowLeft' && scene > 0) { event.preventDefault(); move(scene - 1) }
  }} tabIndex={0}>
    <nav className="presentation-nav" aria-label="Presentation controls"><a href="#/competition">Exit presentation</a><div className="city-filters"><Button disabled={!scene} onClick={() => move(scene - 1)}>Previous</Button><select aria-label="Presentation scene" value={scene} onChange={event => move(Number(event.target.value))}>{scenes.map(([label], index) => <option key={label} value={index}>{index + 1}. {label}</option>)}</select><Button disabled={scene === scenes.length - 1} onClick={() => move(scene + 1)}>Next</Button><Button onClick={() => {
      const operation = document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen?.()
      if (operation) void operation.then(() => setStatus('')).catch(() => setStatus('Fullscreen is unavailable in this browser.'))
      else setStatus('Fullscreen is unavailable in this browser.')
    }}>Toggle fullscreen</Button><Button onClick={() => { setCity('peshawar'); setReset(value => value + 1); move(0); setStatus('Presentation controls reset. Workspace records are preserved.') }}>Reset presentation</Button></div></nav>
    {status && <p role="status">{status}</p>}
    <header className="city-hero presentation-scene" key={scene}><div><p className="eyebrow">ZEROPOINT · SCENE {scene + 1} OF {scenes.length}</p><h1>{title}</h1><p>{description}</p><small>Alt + Left or Right Arrow to move between scenes.</small></div></header>
    {scene === 0 && <h2 className="presentation-statement">What if the world could see failure before it happens?</h2>}
    {scene === 1 && <div className="city-stack"><div className="city-filters"><label>Focus city<select value={city} onChange={event => setCity(event.target.value)}>{places.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}</select></label>{city !== 'peshawar' && <span>Illustrative location. The detailed exercise uses Peshawar.</span>}</div><Globe selected={city} geographic/><details className="panel city-padding"><summary>Explore the Peshawar digital twin</summary><CityPage page="city" workspace={workspace}/></details></div>}
    {scene === 2 && <CityPage page="x-ray" workspace={workspace}/>}
    {scene >= 3 && scene <= 6 && <CityPage key={reset} page="city-lab" workspace={workspace}/>}
    {scene === 7 && <div className="city-stack">{!workspace.privateMode && <div className="panel city-padding"><p>{configured ? 'Open a private workspace before the presentation to show Realtime. The feed below is a browser-local exercise.' : 'Local exercise mode. Cloud collaboration requires a configured Supabase workspace.'}</p>{configured && <Button asChild><a href="#/sign-in">Open a private workspace</a></Button>}</div>}<CityPage page="live-incidents" workspace={workspace}/></div>}
    {scene === 8 && <><h2 className="presentation-statement">The future should not depend on a single point of failure.</h2><Button asChild><a href="#/global-explorer">Explore global coverage</a></Button></>}
  </main>
}
