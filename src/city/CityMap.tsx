import { useId, useMemo, useRef, useState } from 'react'
import { Building2, Globe2, LocateFixed, Minus, Plus, Search } from 'lucide-react'
import { Button } from '../components/ui/button'
import { Card } from '../components/ui/card'
import { Provenance } from '../components/ui/provenance'
import { analyze, defaultInput } from './engine'
import { categories } from './model'
import type { Model, Organization } from './model'

export const labLink = (id?: string) => '#/city-lab' + (id ? '/' + encodeURIComponent(id) : '')
const colors = ['#36cbe7', '#8acbfa', '#a4b9ee', '#6579d9', '#3b91df']
const roads = [
  { name: 'University Road / GT Road', points: [[71.418,34.004], [71.477,34.005], [71.513,34.004], [71.558,34.009], [71.608,34.018]] },
  { name: 'Ring Road', points: [[71.429,34.03], [71.449,33.984], [71.489,33.972], [71.55,33.971], [71.603,33.996], [71.615,34.036]] },
  { name: 'Warsak Road', points: [[71.513,34.05], [71.53,34.027], [71.547,34.007]] },
]
const x = (lon: number) => (lon - 71.41) * 3900
const y = (lat: number) => (34.06 - lat) * 4500
const roadsideBlocks = roads.flatMap((road, route) => road.points.slice(1).flatMap(([lon, lat], segment) => {
  const [fromLon, fromLat] = road.points[segment]
  const dx = x(lon) - x(fromLon), dy = y(lat) - y(fromLat)
  const length = Math.hypot(dx, dy)
  return Array.from({ length: Math.floor(length / 13) }, (_, index) => {
    const t = (index + .5) * 13 / length
    const offset = (index % 2 ? -1 : 1) * (15 + (index % 3) * 4)
    return {
      x: x(fromLon) + dx * t - dy / length * offset,
      y: y(fromLat) + dy * t + dx / length * offset,
      height: 3 + ((route * 37 + segment * 11 + index * 7) % 13),
    }
  })
}))

const districts = [
  { center: [145, 328], rows: 4, columns: 7, skew: 7 },
  { center: [296, 235], rows: 5, columns: 10, skew: -5 },
  { center: [589, 188], rows: 7, columns: 12, skew: 5 },
]
const blocks = [...roadsideBlocks, ...districts.flatMap(({ center, rows, columns, skew }) =>
  Array.from({ length: rows * columns }, (_, index) => {
    const row = Math.floor(index / columns)
    const column = index % columns
    return {
      x: center[0] + (column - columns / 2) * 12 + row * skew,
      y: center[1] + row * 10 + column * .9,
      height: 2 + (index * 7 + row * 3) % 8,
    }
  }).filter((_, index) => index % 9 !== 0),
)].sort((a, b) => a.y - b.y)

export function CityMap({ model, org, select, incidentIds = [], showDirectory = true }: { model: Model; org?: Organization; select: (id: string) => void; incidentIds?: string[]; showDirectory?: boolean }) {
  const [query, setQuery] = useState('')
  const [category, setCategory] = useState('')
  const [zoom, setZoom] = useState(1)
  const [pan, setPan] = useState({ x: 0, y: 0 })
  const [hovered, setHovered] = useState('')
  const [hazard, setHazard] = useState('')
  const [connections, setConnections] = useState(true)
  const [layer, setLayer] = useState('selected')
  const [referenceMap, setReferenceMap] = useState(false)
  const gridId = useId()
  const mapFrame = useRef<HTMLDivElement>(null)
  const [mapError, setMapError] = useState('')
  const drag = useRef<{ x: number; y: number } | null>(null)
  const visible = model.organizations.filter(item => (!category || item.category === category) && (item.name + ' ' + item.district).toLowerCase().includes(query.toLowerCase()))
  const overlay = useMemo(() => hazard ? analyze(model, { ...defaultInput, failures: [hazard] }).frames.at(-1) ?? {} : {}, [model, hazard])
  const focus = visible.find(item => item.id === hovered) ?? org
  const activeEdges = model.edges.filter(edge => edge.from === org?.id || edge.to === org?.id)
  const focusEdges = hovered && focus ? model.edges.filter(edge => edge.from === focus.id || edge.to === focus.id) : activeEdges
  const siteRecords = model.records.filter(record => record.org === org?.id)
  const recordNames = new Map(siteRecords.map(record => [record.id, record.name]))
  const byId = new Map(model.organizations.map(item => [item.id, item]))
  const layerEdges = layer === 'selected' ? focusEdges : model.edges.filter(edge => focusEdges.includes(edge) || (layer === 'power' ? edge.from === 'power' : byId.get(edge.from)?.category === 'Infrastructure' || byId.get(edge.to)?.category === 'Infrastructure'))
  const reset = () => { setZoom(1); setPan({ x: 0, y: 0 }) }
  const bounds = org ? [org.lon - .025, org.lat - .018, org.lon + .025, org.lat + .018] : [71.405, 33.960, 71.630, 34.065]
  return <div className="city-layout">
    <Card className="city-map-panel">
      <div className="panel-heading"><div><h2><Globe2 size={18}/> Peshawar Digital Twin</h2><p>Approximate geography · illustrative buildings · modeled service links</p></div><Provenance kind={referenceMap ? 'reference' : 'modeled'}/></div>
      <div className="city-filters">
        <label><Search size={15}/><input aria-label="Search Peshawar" placeholder="Search Peshawar" value={query} onChange={event => setQuery(event.target.value)}/></label>
        <select aria-label="Institution category" value={category} onChange={event => setCategory(event.target.value)}><option value="">All categories</option>{categories.map(item => <option key={item}>{item}</option>)}</select>
        <select aria-label="Hazard overlay" value={hazard} onChange={event => setHazard(event.target.value)}><option value="">No hazard overlay</option><option value="rainfall">Synthetic rainfall</option><option value="flood">Synthetic flood</option><option value="quake">Synthetic earthquake</option><option value="heat">Synthetic heatwave</option></select>
      </div>
      <div className="city-filters" aria-label="Map views">
        {!referenceMap && <select aria-label="Infrastructure layer" value={layer} onChange={event => setLayer(event.target.value)}><option value="selected">Selected site links</option>{byId.has('power') && <option value="power">Modeled electricity links</option>}<option value="infrastructure">Modeled infrastructure links</option></select>}
        <Button aria-pressed={!referenceMap} onClick={() => setReferenceMap(false)}>Model overlays</Button>
        <Button aria-pressed={referenceMap} onClick={() => setReferenceMap(true)}>Street reference</Button>
        <Button onClick={async () => {
          try {
            if (document.fullscreenElement) await document.exitFullscreen()
            else if (mapFrame.current?.requestFullscreen) await mapFrame.current.requestFullscreen()
            else { setMapError('Fullscreen is unavailable in this browser.'); return }
            setMapError('')
          } catch { setMapError('Fullscreen is unavailable in this browser.') }
        }}>Toggle map fullscreen</Button>
      </div>
      {mapError && <p role="status">{mapError}</p>}
      <div className="city-map" ref={mapFrame}>
        {referenceMap ? <iframe className="reference-map" title="OpenStreetMap street reference" src={'https://www.openstreetmap.org/export/embed.html?bbox=' + encodeURIComponent(bounds.join(',')) + '&layer=mapnik'} loading="lazy"/> : <>
        <svg aria-label="Schematic map of Peshawar. Drag to pan, or use arrow keys." role="group" tabIndex={0} viewBox={[-pan.x + 370 * (1 - 1 / zoom), -pan.y + 245 * (1 - 1 / zoom), 850 / zoom, 465 / zoom].join(' ')}
          onKeyDown={event => {
            if (event.target !== event.currentTarget) return
            const offsets: Record<string, [number, number]> = { ArrowLeft: [32, 0], ArrowRight: [-32, 0], ArrowUp: [0, 32], ArrowDown: [0, -32] }
            const delta = offsets[event.key]
            if (delta) { event.preventDefault(); setPan(value => ({ x: value.x + delta[0], y: value.y + delta[1] })) }
          }}
          onPointerDown={event => {
            if ((event.target as Element).closest('[data-marker]')) return
            drag.current = { x: event.clientX, y: event.clientY }
            event.currentTarget.setPointerCapture(event.pointerId)
          }}
          onPointerMove={event => {
            if (!drag.current) return
            const scale = Math.max(850 / event.currentTarget.clientWidth, 465 / event.currentTarget.clientHeight) / zoom
            const dx = (event.clientX - drag.current.x) * scale, dy = (event.clientY - drag.current.y) * scale
            drag.current = { x: event.clientX, y: event.clientY }
            setPan(value => ({ x: value.x + dx, y: value.y + dy }))
          }}
          onLostPointerCapture={() => { drag.current = null }}>
          <defs><pattern id={gridId} width="34" height="34" patternUnits="userSpaceOnUse"><path d="M 34 0 L 0 0 0 34" fill="none" stroke="var(--cyan)" strokeOpacity=".16"/></pattern></defs>
          <rect x="-5000" y="-5000" width="10000" height="10000" fill={'url(#' + gridId + ')'}/>
          <path className="map-ground" d="M30 215 111 131 228 111 342 154 435 73 645 110 778 225 698 365 538 411 366 387 248 440 88 384Z" fill="var(--map-land)" stroke="var(--border)"/>
          <g className="map-buildings" aria-hidden="true">{blocks.map((block, index) => <g key={index} transform={'translate(' + block.x + ' ' + block.y + ')'}>
            <path className="block-shadow" d="M-6 4 4 8 18 3 9-1Z"/>
            <path className="block-side" d={`M-6 1 2 5 11 1 V${1 - block.height} L2 ${5 - block.height} -6 ${1 - block.height}Z`}/>
            <path className="block-roof" d="M-6 1 2 5 11 1 3-3Z" transform={'translate(0 ' + -block.height + ')'}/>
          </g>)}</g>
          <text x="97" y="378">HAYATABAD</text><text x="210" y="168">UNIVERSITY TOWN</text><text x="590" y="154">OLD CITY</text>
          {roads.map(road => <g key={road.name}><title>{road.name + ' (schematic)'}</title><polyline points={road.points.map(([lon, lat]) => x(lon) + ',' + y(lat)).join(' ')} stroke="#4d7b8d" strokeOpacity=".55" strokeWidth="3" fill="none" strokeLinejoin="round"/></g>)}
          {visible.map(item => overlay[item.id] > 0 && <circle key={item.id} cx={x(item.lon)} cy={y(item.lat)} r={20 + 36 * overlay[item.id]} fill="#f0a44b" fillOpacity={Math.min(.36, .10 + overlay[item.id] * .2)}/>)}
          {connections && layerEdges.map(edge => {
            const from = byId.get(edge.from), to = byId.get(edge.to)
            if (!from || !to || !visible.includes(from) || !visible.includes(to)) return null
            return <line key={edge.from + edge.to} className="map-connection" data-related={focusEdges.includes(edge)} data-layer={layer === "power" && edge.from !== "power" ? "selected" : layer} x1={x(from.lon)} y1={y(from.lat)} x2={x(to.lon)} y2={y(to.lat)}><title>{edge.type + ' (assumed)'}</title></line>
          })}
          {visible.map(item => <g className="map-marker" data-marker="true" role="button" tabIndex={0} aria-pressed={item.id === org?.id} aria-label={item.name} key={item.id} transform={'translate(' + x(item.lon) + ' ' + y(item.lat) + ')'}
            onPointerEnter={() => setHovered(item.id)} onPointerLeave={() => setHovered('')} onFocus={() => setHovered(item.id)} onBlur={() => setHovered('')}
            onClick={() => select(item.id)} onKeyDown={event => { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); select(item.id) } }}>
            <title>{item.name}</title>
            {item.id === org?.id && <circle className="map-pulse" r="17" fill="none"/>}
            <circle r={item.id === org?.id || incidentIds.includes(item.id) ? 13 : 10} fill={incidentIds.includes(item.id) ? '#ff727c' : colors[categories.indexOf(item.category)]} fillOpacity=".28"/>
            <circle r={item.id === org?.id ? 7 : 4.5} fill={colors[categories.indexOf(item.category)]} stroke="var(--text)" strokeWidth="2"/>
          </g>)}
          {focus && visible.includes(focus) && <g className="map-callout" transform={'translate(' + x(focus.lon) + ' ' + y(focus.lat) + ')'}>
            <path d="M0-12 L0-27"/>
            <rect x="-100" y="-66" width="200" height="39" rx="2"/>
            <text className="map-selected-label" y="-51" textAnchor="middle">{focus.name.length > 27 ? focus.name.slice(0, 26) + '…' : focus.name}</text>
            <text className="map-context-label" y="-36" textAnchor="middle">{focus.category} · {focusEdges.length} modeled links</text>
          </g>}
        </svg>
        <div className="map-tools"><Button aria-label="Zoom in" onClick={() => setZoom(value => Math.min(4, value + .35))}><Plus size={16}/></Button><Button aria-label="Zoom out" onClick={() => setZoom(value => Math.max(.75, value - .35))}><Minus size={16}/></Button><Button aria-label="Reset the map" onClick={reset}><LocateFixed size={16}/></Button></div></>}
      </div>
      <div className="city-map-footer"><label><input type="checkbox" checked={connections} onChange={event => setConnections(event.target.checked)}/> Show dependency links</label><span>{visible.length} of {model.organizations.length} sites</span><a href="https://www.openstreetmap.org/#map=12/34.003/71.53" target="_blank" rel="noreferrer">OpenStreetMap reference</a></div>
      {referenceMap && <p>© <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">OpenStreetMap contributors</a>. Select Model overlays for simulated dependencies and hazards.</p>}<div className="map-legend">{categories.map((item, index) => <span key={item}><i style={{ backgroundColor: colors[index] }}/>{item}</span>)}</div>
    </Card>
    {showDirectory && <Card className="city-directory">
      <div className="panel-heading"><div><h2><Building2 size={17}/> {org?.name ?? 'Institution directory'}</h2><p>{org?.district ?? 'Choose a modeled site'}</p></div></div>
      {org && <div className="site-details"><span className="pill">{org.fictional ? 'Fictional site' : 'Public institution or service area'}</span><p>{org.locationPrecision === 'public' ? 'Published address pin' : 'Approximate position'} {org.lat.toFixed(4)}, {org.lon.toFixed(4)}. Internal records and dependencies are synthetic.</p>
        {org.source && <a href={org.source} target="_blank" rel="noreferrer">Public directory or institution reference</a>}
        <div className="city-filters"><Button onClick={() => { setZoom(2); setPan({ x: 397.5 - x(org.lon), y: 238.75 - y(org.lat) }) }}>Center on map</Button><Button asChild><a href={'#/organization/' + org.id}>Inspect model</a></Button><Button asChild variant="primary"><a href={labLink(org.id)}>Simulate disruption</a></Button></div>
        <details><summary>{activeEdges.length} immediate relationships</summary><ul>{activeEdges.map(edge => <li key={edge.from + edge.to}>{edge.to === org.id ? 'Upstream' : 'Downstream'} · {edge.type} · {byId.get(edge.to === org.id ? edge.from : edge.to)?.name ?? (edge.to === org.id ? edge.from : edge.to)}</li>)}</ul></details>
        <details><summary>Departments and responsibilities</summary><div className="city-list">{siteRecords.filter(record => record.kind === 'Department').map(department => <details key={department.id}><summary>{department.name}</summary><ul>{siteRecords.filter(record => record.parent === department.id).map(record => <li key={record.id}><strong>{record.name}</strong> · {record.kind}{record.backup && <small> · Backup {recordNames.get(record.backup)}</small>}{record.alternative && <small> · Alternative {recordNames.get(record.alternative)}</small>} · <a href={labLink(record.id)}>Simulate</a></li>)}</ul><Button asChild><a href={labLink(department.id)}>Simulate department</a></Button></details>)}{!siteRecords.some(record => record.kind === 'Department') && <p>No departments have been modeled.</p>}</div></details>
        <div className="city-filters"><Button asChild><a href={'#/reports/' + org.id}>Resilience Passport</a></Button></div>
      </div>}
      <div className="city-list">{visible.map(item => <button type="button" key={item.id} aria-pressed={item.id === org?.id} onClick={() => select(item.id)}><strong>{item.name}</strong><small>{item.category} · {item.district}</small></button>)}{!visible.length && <p>No sites match your filters.</p>}</div>
    </Card>}
  </div>
}



