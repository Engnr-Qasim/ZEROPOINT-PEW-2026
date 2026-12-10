import { useEffect, useRef, useState } from 'react'
import { Globe2, Minus, Plus, RotateCcw } from 'lucide-react'
import { scenarios } from '../scenarios'
import { places } from '../geography'

const land = [
  [[-166,69],[-140,72],[-125,69],[-96,76],[-77,73],[-60,57],[-53,49],[-66,43],[-80,27],[-88,20],[-78,9],[-87,13],[-105,23],[-117,32],[-124,47],[-134,58],[-153,60]],
  [[-81,10],[-71,12],[-60,7],[-49,1],[-35,-7],[-40,-23],[-53,-34],[-66,-55],[-74,-46],[-74,-24],[-81,-5]],
  [[-72,61],[-50,61],[-22,73],[-27,82],[-47,84],[-62,77]],
  [[-10,36],[-9,44],[2,44],[-5,53],[8,58],[20,71],[36,70],[43,61],[70,73],[103,78],[135,72],[171,67],[179,58],[155,52],[141,46],[129,42],[123,30],[108,22],[103,8],[99,12],[91,23],[80,8],[73,19],[68,24],[59,25],[51,13],[44,13],[34,29],[26,40],[12,44],[1,36]],
  [[-17,14],[-16,27],[-6,36],[11,37],[33,31],[44,12],[51,10],[43,-12],[36,-23],[19,-35],[12,-29],[7,-12],[8,4],[-5,5]],
  [[112,-22],[116,-34],[132,-34],[146,-40],[154,-27],[144,-14],[136,-12],[127,-16]],
  [[96,4],[106,1],[117,6],[121,0],[140,-3],[151,-9],[131,-8],[112,-8],[104,-5]],
  [[48,-13],[50,-17],[46,-26],[43,-23]], [[132,34],[140,40],[145,44],[143,36],[137,32]],
]
const radians = Math.PI / 180
function contains(x: number, y: number, polygon: number[][]) {
  return polygon.reduce((inside, [ax, ay], i) => {
    const [bx, by] = polygon[(i + 1) % polygon.length]
    return (ay > y) !== (by > y) && x < (bx - ax) * (y - ay) / (by - ay) + ax ? !inside : inside
  }, false)
}
const dots: [number, number][] = []
for (let lat = -55; lat <= 83; lat += 2.1) {
  for (let lon = -179; lon <= 179; lon += 2.1 / Math.cos(lat * radians)) {
    if (land.some(polygon => contains(lon, lat, polygon))) dots.push([lon, lat])
  }
}

export function Globe({ selected, onSelect, geographic = false, ambient = false }: { selected?: string; onSelect?: (id: string) => void; geographic?: boolean; ambient?: boolean }) {
  const markers = useRef<{ id: string; x: number; y: number }[]>([])
  const hover = useRef('')
  const pressed = useRef<{ id: string; x: number; y: number } | undefined>(undefined)
  const canvas = useRef<HTMLCanvasElement>(null)
  const point = useRef({ lon: 34, lat: 23, zoom: 1, dragging: false })
  const [spin, setSpin] = useState(() => (!selected || ambient) && !window.matchMedia('(prefers-reduced-motion: reduce)').matches)
  const target = useRef<[number, number] | undefined>(undefined)
  const active = (geographic ? places : scenarios).find(scenario => scenario.id === selected)
  useEffect(() => {
    if (active) {
      if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
        point.current.lon = active.coordinates[0]
        point.current.lat = active.coordinates[1]
      } else target.current = active.coordinates
    }
  }, [active])
  useEffect(() => {
    const element = canvas.current
    const ctx = element?.getContext('2d')
    if (!element || !ctx) return
    const surface = element
    const drawContext = ctx
    let frame = 0
    let previous = 0
    let lastView = ''
    function draw(now: number) {
      const ctx = drawContext
      const state = point.current
      if (spin && previous && now - previous < 30) { frame = requestAnimationFrame(draw); return }
      const width = surface.clientWidth
      const height = surface.clientHeight
      const scale = Math.min(window.devicePixelRatio || 1, 2)
      const dark = document.documentElement.dataset.theme === 'dark'
      const view = [width, height, scale, state.lon, state.lat, state.zoom, dark, hover.current].join('|')
      if (!spin && !target.current && view === lastView) { frame = requestAnimationFrame(draw); return }
      lastView = view
      if (surface.width !== Math.round(width * scale) || surface.height !== Math.round(height * scale)) {
        surface.width = Math.round(width * scale)
        surface.height = Math.round(height * scale)
      }
      ctx.setTransform(scale, 0, 0, scale, 0, 0)
      ctx.clearRect(0, 0, width, height)
      if (target.current) {
        const [lon, lat] = target.current
        const delta = ((lon - state.lon + 540) % 360) - 180
        state.lon = (state.lon + delta * .11) % 360
        state.lat += (lat - state.lat) * .11
        if (Math.abs(delta) + Math.abs(lat - state.lat) < .25) target.current = undefined
      } else if (spin && !state.dragging && previous) state.lon = (state.lon + Math.min(now - previous, 40) * (ambient ? .0008 : .003)) % 360
      previous = now
      const cx = width / 2, cy = height / 2
      const r = Math.min(width * .42, height * (ambient ? .47 : .44)) * state.zoom
      if (!r) { frame = requestAnimationFrame(draw); return }
      const cl = Math.cos(state.lat * radians), sl = Math.sin(state.lat * radians)
      function project(lon: number, lat: number) {
        const a = (lon - state.lon) * radians, b = lat * radians
        const v = Math.cos(b) * Math.cos(a)
        return [cx + r * Math.cos(b) * Math.sin(a), cy - r * (cl * Math.sin(b) - sl * v), sl * Math.sin(b) + cl * v]
      }
      const halo = ctx.createRadialGradient(cx, cy, r * .85, cx, cy, r * 1.23)
      halo.addColorStop(0, 'rgba(12,188,242,0)')
      halo.addColorStop(.41, 'rgba(12,188,242,.20)')
      halo.addColorStop(1, 'rgba(12,188,242,0)')
      ctx.fillStyle = halo
      ctx.fillRect(0, 0, width, height)
      const ocean = ctx.createRadialGradient(cx - r * .4, cy - r * .5, r * .1, cx, cy, r)
      ocean.addColorStop(0, dark ? '#274d68' : '#eff7ff')
      ocean.addColorStop(.65, dark ? '#102e46' : '#dbeafe')
      ocean.addColorStop(1, dark ? '#06121e' : '#bad5f4')
      ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2)
      ctx.fillStyle = ocean; ctx.fill()
      ctx.strokeStyle = dark ? '#6796c4' : '#7b9fc4'; ctx.lineWidth = 1; ctx.stroke()
      ctx.strokeStyle = dark ? '#7799bb40' : '#32557d2e'
      ctx.beginPath()
      function line(samples: [number, number][]) {
        let visible = false
        for (const [lon, lat] of samples) {
          const [x,y,z] = project(lon, lat)
          if (z > 0) {
            if (visible) ctx.lineTo(x,y)
            else ctx.moveTo(x,y)
          }
          visible = z > 0
        }
      }
      for (let lat = -75; lat <= 75; lat += 15) line(Array.from({ length: 181 }, (_, i) => [i * 2 - 180, lat]))
      for (let lon = -180; lon < 180; lon += 15) line(Array.from({ length: 91 }, (_, i) => [lon, i * 2 - 90]))
      ctx.stroke()
      for (const [lon, lat] of dots) {
        const [x,y,z] = project(lon, lat)
        if (z <= 0) continue
        ctx.fillStyle = (dark ? 'rgba(118,163,214,' : 'rgba(45,91,132,') + (.18 + z * .57) + ')'
        ctx.beginPath(); ctx.arc(x, y, Math.max(.45, r * .0057 * (.55 + z * .45)), 0, Math.PI * 2); ctx.fill()
      }
      if (geographic) {
        const [originLon, originLat] = places[0].coordinates
        for (const place of places.slice(1)) {
          const [lon, lat] = place.coordinates
          const delta = ((lon - originLon + 540) % 360) - 180
          ctx.beginPath()
          line(Array.from({ length: 33 }, (_, index) => {
            const t = index / 32
            return [originLon + delta * t, originLat + (lat - originLat) * t + 10 * Math.sin(Math.PI * t)]
          }))
          ctx.strokeStyle = dark ? '#57ddf466' : '#08718e85'
          ctx.setLineDash([3, 6]); ctx.lineDashOffset = spin ? -now / 90 : 0; ctx.stroke(); ctx.setLineDash([])
        }
      }
      markers.current = []
      for (const scenario of geographic ? places : scenarios) {
        const [x,y,z] = project(...scenario.coordinates)
        if (z <= 0) continue
        markers.current.push({ id: scenario.id, x, y })
        const color = scenario.id === 'peshawar' ? dark ? '#67e8f9' : '#007b94' : scenario.id === selected ? dark ? '#f8fafc' : '#102542' : dark ? '#60a5fa' : '#2563eb'
        const primary = scenario.id === 'peshawar' || scenario.id === selected || scenario.id === hover.current
        ctx.strokeStyle = color; ctx.fillStyle = color
        ctx.beginPath(); ctx.arc(x,y,primary ? 5 : 3,0,Math.PI * 2); ctx.fill()
        ctx.globalAlpha = .55
        ctx.beginPath(); ctx.arc(x,y,(primary ? 13 : 7) + (spin && primary ? 4 * Math.sin(now / 450) : 0),0,Math.PI * 2); ctx.stroke()
        ctx.globalAlpha = 1
        if (geographic && primary && z > .4) {
          ctx.font = "600 11px Inter, sans-serif"
          const label = places.find(place => place.id === scenario.id)?.name ?? scenario.id
          const left = Math.min(width - ctx.measureText(label).width - 14, x + 21)
          ctx.beginPath(); ctx.moveTo(x + 10, y - 5); ctx.lineTo(left, y - 19); ctx.stroke()
          ctx.fillText(label, left, y - 23)
        }
      }
      frame = requestAnimationFrame(draw)
    }
    frame = requestAnimationFrame(draw)
    return () => cancelAnimationFrame(frame)
  }, [spin, geographic, selected, ambient])
  function markerAt(event: React.PointerEvent<HTMLCanvasElement>) {
    if (!onSelect) return ''
    const bounds = event.currentTarget.getBoundingClientRect()
    const x = event.clientX - bounds.left, y = event.clientY - bounds.top
    return markers.current.find(marker => Math.hypot(marker.x - x, marker.y - y) < 12)?.id ?? ''
  }
  return <div className="globe">
    <canvas ref={canvas} aria-label="Interactive schematic globe of demo locations" tabIndex={0}
      onPointerDown={event => { pressed.current = { id: markerAt(event), x: event.clientX, y: event.clientY }; target.current = undefined; point.current.dragging = true; event.currentTarget.setPointerCapture(event.pointerId) }}
      onPointerMove={event => {
        if (!point.current.dragging) {
          hover.current = markerAt(event)
          event.currentTarget.style.cursor = hover.current ? 'pointer' : ''
          return
        }
        point.current.lon -= event.movementX * .43
        point.current.lat = Math.max(-80, Math.min(80, point.current.lat + event.movementY * .43))
      }}
      onPointerUp={event => {
        const start = pressed.current
        if (start?.id && Math.hypot(event.clientX - start.x, event.clientY - start.y) < 6) onSelect?.(start.id)
        pressed.current = undefined
      }}
      onPointerLeave={event => { hover.current = ''; event.currentTarget.style.cursor = '' }}
      onLostPointerCapture={() => { point.current.dragging = false }}
      onKeyDown={event => {
        if (!['ArrowLeft','ArrowRight','ArrowUp','ArrowDown'].includes(event.key)) return
        event.preventDefault()
        target.current = undefined
        if (event.key === 'ArrowLeft') point.current.lon -= 8
        if (event.key === 'ArrowRight') point.current.lon += 8
        if (event.key === 'ArrowUp') point.current.lat = Math.min(80, point.current.lat + 8)
        if (event.key === 'ArrowDown') point.current.lat = Math.max(-80, point.current.lat - 8)
      }} />
    <div className="globe-tools">
      <button type="button" title="Zoom in" aria-label="Zoom in" onClick={() => { point.current.zoom = Math.min(1.45, point.current.zoom + .15) }}><Plus size={16}/></button>
      <button type="button" title="Zoom out" aria-label="Zoom out" onClick={() => { point.current.zoom = Math.max(.65, point.current.zoom - .15) }}><Minus size={16}/></button>
      <button type="button" title="Toggle globe rotation" aria-label="Toggle globe rotation" aria-pressed={spin} onClick={() => setSpin(value => !value)}><RotateCcw size={15}/></button>
    </div>
    {onSelect && !geographic && <div className="globe-locations">{scenarios.map(scenario => <button type="button" key={scenario.id} aria-pressed={selected === scenario.id} onClick={() => onSelect(scenario.id)}><Globe2 size={13}/>{scenario.id === 'peshawar' ? 'Peshawar' : scenario.level}</button>)}</div>}
  </div>
}
