import { Button } from '../components/ui/button'
import { Card } from '../components/ui/card'
import type { useCloudWorkspace } from './useCloudWorkspace'

const time = (value: string | number) => new Date(value).toLocaleString()

export function CloudCollaboration({ cloud }: { cloud: ReturnType<typeof useCloudWorkspace> }) {
  const { active, online, saving, readFailed, lastSaved, lastRealtime, status, error } = cloud
  if (!active) return null
  const { records, activity, role } = active.snapshot.state
  const { model, runs, incidents } = active.snapshot.data
  const connection = !online ? 'Offline' : readFailed ? 'Database read failed' : 'Workspace loaded from Supabase'

  return <div className="city-stack">
    <div className="page-heading">
      <div><h1>Cloud Workspace</h1><p>{active.access.workspace.name}</p></div>
      <Button asChild><a href="#/team">Manage workspace access</a></Button>
    </div>
    <Card className="city-padding city-stack">
      <div className="visual-header"><h2>Collaboration</h2><span className="pill">{role}</span></div>
      <p>{cloud.session?.user?.email ?? 'Signed-in account'}</p>
      <dl className="city-list" aria-label="Cloud connection">
        <div className="incident-row"><dt>Database</dt><dd role="status">{connection}</dd></div>
        <div className="incident-row"><dt>Save status</dt><dd role="status">{saving ? 'Saving to Supabase...' : error ? 'Check the workspace error' : lastSaved ? 'Saved at ' + time(lastSaved) : 'No saves in this view yet'}</dd></div>
        <div className="incident-row"><dt>Realtime</dt><dd role="status">{online ? status || 'Waiting for subscription' : 'Offline'}{lastRealtime && ' / Last event received ' + time(lastRealtime)}</dd></div>
      </dl>
      {error && <p role="alert" className="city-error">{error}</p>}
    </Card>
    <Card className="city-padding city-stack">
      <h2>Saved workspace records</h2>
      <p>{records.length} records loaded from PostgreSQL. Simulation results are computed from the workspace model.</p>
      <div className="city-filters">
        <Button asChild><a href="#/organization">{model.organizations.length} organizations / edit model</a></Button>
        <Button asChild><a href="#/city-network">{model.edges.length} dependencies</a></Button>
        <Button asChild><a href="#/live-incidents">{incidents.length} incidents / command center</a></Button>
        <Button asChild><a href="#/time-machine">{runs.length} saved scenarios</a></Button>
      </div>
    </Card>
    <Card className="city-padding city-stack">
      <h2>Recent audit activity</h2>
      {activity.length ? <ul className="city-list">{activity.slice(0, 5).map(event => <li className="incident-row" key={event.id}>
        <strong>{event.name}{event.details.title && ' / ' + event.details.title}</strong>
        <span>{[event.details.previous_status, event.details.status].filter(Boolean).join(' to ')}{typeof event.details.count === 'number' && event.details.count + ' record changes'}</span>
        <small><time dateTime={event.created_at}>{time(event.created_at)}</time>{event.created_by && ' / Account ' + event.created_by.slice(0, 8)}</small>
      </li>)}</ul> : <p>No audit entries returned for this workspace.</p>}
    </Card>
  </div>
}
