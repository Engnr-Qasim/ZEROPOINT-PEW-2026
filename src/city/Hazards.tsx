import { useState } from 'react'
import { CloudRain, Radio, Waves } from 'lucide-react'
import { Button } from '../components/ui/button'
import { Card } from '../components/ui/card'
import { LoadingRows } from '../components/ui/loading'
import { labLink } from './CityMap'
import { places } from '../geography'

const weatherUrl = 'https://api.open-meteo.com/v1/forecast'
const seismicUrl = 'https://earthquake.usgs.gov/fdsnws/event/1/query'
type Weather = { day: string; temperature: number; rain: number }
type Quake = { id: string; time: number; place: string; mag: number; url?: string }
type Feed<T> = { rows: T[]; retrieved?: string; sourceTime?: string; timeZone?: string; error?: string }
async function json(url: string) {
  const response = await fetch(url, { signal: AbortSignal.timeout(12000) })
  if (!response.ok) throw new Error('Source returned HTTP ' + response.status)
  return response.json()
}
export function Hazards() {
  const [city, setCity] = useState('peshawar')
  const [weather, setWeather] = useState<Feed<Weather>>({ rows: [] })
  const [quakes, setQuakes] = useState<Feed<Quake>>({ rows: [] })
  const [busy, setBusy] = useState(false)
  const place = places.find(item => item.id === city) ?? places[0]
  const [lon, lat] = place.coordinates
  async function refresh() {
    setBusy(true)
    const start = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10)
    const location = { latitude: String(lat), longitude: String(lon) }
    const forecast = new URLSearchParams({ ...location, daily: 'temperature_2m_max,precipitation_sum', timezone: 'auto', forecast_days: '5' })
    const params = new URLSearchParams({ ...location, format: 'geojson', starttime: start, maxradiuskm: '250', minmagnitude: '2.5', limit: '50', orderby: 'time' })
    await Promise.all([
      json(weatherUrl + '?' + forecast).then(value => {
        const data = value.daily
        if (!Array.isArray(data?.time) || !Array.isArray(data.temperature_2m_max) || !Array.isArray(data.precipitation_sum)) throw new Error('Invalid weather payload')
        const rows: Weather[] = data.time.flatMap((day: unknown, index: number) => typeof day === 'string' && Number.isFinite(data.temperature_2m_max[index]) && Number.isFinite(data.precipitation_sum[index]) ? [{ day, temperature: data.temperature_2m_max[index], rain: data.precipitation_sum[index] }] : [])
        if (!rows.length) throw new Error('No usable forecasts')
        setWeather({ rows, retrieved: new Date().toISOString(), timeZone: typeof value.timezone === 'string' ? value.timezone : undefined })
      }).catch(() => setWeather(previous => ({ ...previous, error: 'Open-Meteo is temporarily unavailable.' }))),
      json(seismicUrl + '?' + params).then(value => {
        if (!Array.isArray(value.features)) throw new Error('Invalid USGS payload')
        const rows: Quake[] = value.features.flatMap((item: { id?: string; properties?: Partial<Quake> }) => {
          const data = item.properties
          return item.id && data && typeof data.time === 'number' && Number.isFinite(data.time) && typeof data.place === 'string' && typeof data.mag === 'number' && Number.isFinite(data.mag) ? [{ id: item.id, time: data.time, place: data.place, mag: data.mag, url: typeof data.url === 'string' && data.url.startsWith('https://earthquake.usgs.gov/') ? data.url : undefined }] : []
        })
        const generated = new Date(typeof value.metadata?.generated === 'number' ? value.metadata.generated : NaN)
        setQuakes({ rows, retrieved: new Date().toISOString(), sourceTime: Number.isFinite(generated.getTime()) ? generated.toISOString() : undefined })
      }).catch(() => setQuakes(previous => ({ ...previous, error: 'USGS is temporarily unavailable.' }))),
    ])
    setBusy(false)
  }
  const timestamp = (feed: Feed<unknown>) => feed.retrieved ? 'Retrieved ' + new Date(feed.retrieved).toLocaleString() + (feed.error ? ' · Previous successful retrieval' : '') : 'Awaiting first retrieval'
  return <div className="city-stack"><div className="city-hero"><div><p className="eyebrow">SOURCE-ATTRIBUTED INTELLIGENCE</p><h1>Hazard Intelligence</h1><p>Weather forecasts, recorded earthquakes and synthetic planning exercises.</p></div><Button variant="primary" disabled={busy} onClick={() => void refresh()}><Radio size={16}/>{busy ? 'Retrieving public feeds…' : 'Retrieve public feeds'}</Button></div>
    <Card className="city-padding"><div className="city-filters"><label>Reference city<select value={city} disabled={busy} onChange={event => { setCity(event.target.value); setQuakes({ rows: [] }); setWeather({ rows: [] }) }}>{places.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}</select></label><a href={'https://www.openstreetmap.org/#map=11/' + lat + '/' + lon} target="_blank" rel="noreferrer">OpenStreetMap reference · {place.name}</a></div></Card>
    <div className="city-layout builder-layout">
      <Card className="city-padding"><div className="panel-heading"><div><h2><CloudRain size={18}/> {place.name} weather forecast</h2><p>{timestamp(weather)}{weather.timeZone && ' · Dates in ' + weather.timeZone}</p></div><span className="pill">External forecast</span></div><p><a href="https://open-meteo.com/en/docs" target="_blank" rel="noreferrer">Open-Meteo</a> · Weather-model output for the selected city center. Rain totals are contextual indicators for planning.</p>{weather.error && <p className="city-error" role="alert">{weather.error}</p>}
        {busy && !weather.retrieved && !weather.error && <LoadingRows label="Loading forecast"/>}
        <div className="cascade-list">{weather.rows.map(row => <div key={row.day}><span>{row.day}</span><span>{row.rain} mm precipitation</span><strong>{row.temperature} °C</strong></div>)}</div>
      </Card>
      <Card className="city-padding"><div className="panel-heading"><div><h2><Waves size={18}/> Recorded earthquake activity</h2><p>{timestamp(quakes)}{quakes.sourceTime && ' · Response generated ' + new Date(quakes.sourceTime).toLocaleString()}</p></div><span className="pill">External observations</span></div><p><a href="https://earthquake.usgs.gov/fdsnws/event/1/" target="_blank" rel="noreferrer">USGS Earthquake Catalog</a> · Magnitude ≥2.5 within 250 km of {place.name}, previous 30 days. Catalog entries can be revised.</p>{quakes.error && <p className="city-error" role="alert">{quakes.error}</p>}
        {busy && !quakes.retrieved && !quakes.error && <LoadingRows label="Loading earthquake records"/>}
        {quakes.retrieved && !quakes.rows.length && <p>The source returned no matching events.</p>}{quakes.rows.length > 0 && <div className="city-list">{quakes.rows.map(item => <div className="incident-row" key={item.id}><strong>M {item.mag} · {item.place}</strong><p>{new Date(item.time).toLocaleString()}</p>{item.url && <a href={item.url} target="_blank" rel="noreferrer">USGS event record</a>}</div>)}</div>}
      </Card>
    </div>
    <div className="city-layout builder-layout">
      <Card className="city-padding"><h2>Official advisories and location references</h2><p>PDMA Khyber Pakhtunkhwa publishes regional advisories. Automatic official alert ingestion is unavailable. Map coordinates are approximate.</p><div className="city-filters"><Button asChild><a href="https://rms.pdma.gov.pk/KPWeatherAdvisory.aspx" target="_blank" rel="noreferrer">Open PDMA weather advisories</a></Button><Button asChild><a href="#/city">Open Peshawar institution directory</a></Button></div></Card>
      <Card className="city-padding"><h2>Model-based estimates and synthetic events</h2><p>Rainfall indicators and observed earthquakes are separate from the synthetic hazard overlays. Earthquake exercises represent hypothetical disruptions.</p><div className="city-filters"><Button asChild><a href={labLink('rainfall')}>Rainfall exercise</a></Button><Button asChild><a href="#/live-incidents">Log a demo disruption</a></Button></div></Card>
    </div>
  </div>
}
