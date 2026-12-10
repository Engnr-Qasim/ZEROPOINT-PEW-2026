import { useState } from 'react'
import { ArrowUpRight, MapPin } from 'lucide-react'
import { places } from '../geography'
import { Globe } from './Globe'
import { Button } from './ui/button'
import { Card } from './ui/card'
import { Provenance } from './ui/provenance'

export function GlobalExplorer({ selected }: { selected?: string }) {
  const [query, setQuery] = useState('')
  const [country, setCountry] = useState('')
  const place = places.find(item => item.id === selected) ?? places[0]
  const countries = [...new Set(places.map(item => item.country))].sort()
  const results = places.filter(item => (!country || item.country === country) && `${item.name} ${item.country}`.toLowerCase().includes(query.trim().toLowerCase()))
  return <>
    <div className="page-heading"><div><h1>Global Explorer</h1><p>Explore 14 reference locations and open the Peshawar digital twin.</p></div></div>
    <div className="overview-grid global-field">
      <Card className="map-panel explorer-map"><div className="visual-header"><div><MapPin size={17}/><strong>{place.name}</strong></div><Provenance kind={place.id === 'peshawar' ? 'reference' : 'illustrative'}/></div><Globe selected={place.id} geographic onSelect={id => { window.location.hash = "#/global-explorer/" + id }}/><p className="geo-caption">Approximate city centers · illustrative globe connections</p></Card>
      <Card className="city-padding city-stack intelligence-panel"><h2><MapPin size={17}/> {`${place.name}, ${place.country}`}</h2>
        {place.id === 'peshawar' ? <><p>Explore institutions, service dependencies and synthetic crisis scenarios.</p><Button asChild variant="primary"><a href="#/city">Open Peshawar Digital Twin <ArrowUpRight size={15}/></a></Button></> : <p>Illustrative location marker. Operational and hazard datasets are pending.</p>}
        <div className="city-filters"><label>Country<select value={country} onChange={event => setCountry(event.target.value)}><option value="">All countries</option>{countries.map(name => <option key={name}>{name}</option>)}</select></label><label>Geographic search<input type="search" value={query} onChange={event => setQuery(event.target.value)} placeholder="City or country"/></label></div>
        <div className="city-list explorer-results">{results.map(item => <a key={item.id} aria-current={item.id === place.id ? 'location' : undefined} href={'#/global-explorer/' + item.id}>{item.name}<small>{item.country}</small></a>)}{!results.length && <p>No cities match these filters.</p>}</div>
      </Card>
    </div>
  </>
}
