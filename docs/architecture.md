# Architecture and feasibility

## Application paths

| Path | Data flow |
| --- | --- |
| Guided exercise | Vercel serves the Vite-built React application. The browser loads the synthetic Peshawar model and runs the TypeScript cascade engine locally. Demo edits use browser storage. The service worker caches the application shell and bundled assets. |
| Private workspace | Supabase Auth issues the session. The browser sends authenticated requests to the Data API. PostgreSQL policies and workspace RPCs enforce access, and versioned records and audit events persist in PostgreSQL. |
| Realtime | The browser subscribes to workspace-scoped inserts on the published audit table. On an event it rereads records under the signed-in account's permissions. A periodic read supports recovery when the socket is unavailable and is distinct from event delivery. |
| Simulation and reports | The same cascade engine reads the active model. Saved scenarios can carry modeled outcomes, which the report interface can export with the associated context. |

Relevant code is in [the simulation engine](../src/city/engine.ts), [the cloud workspace hook](../src/city/useCloudWorkspace.ts), and [the cloud transport](../src/city/cloudTransport.ts). The [checked-in SQL migrations](../supabase/migrations/) document the expected database and authorization model.

## Feasibility and limits

The static client and offline synthetic exercise make tabletop rehearsals possible without setting up a database for every viewer. Private collaboration requires a reachable and configured Supabase project, a verified account, and workspace membership. A network interruption can pause cloud writes. The local demo stays available after the required assets are cached.

Real place and institution names provide geographic context. Relationships, capacities, disruption timing, and recovery estimates are modeled assumptions. Use them to compare scenarios and identify data worth validating before operational decisions. The prototype is suited to tabletop exercises and planning conversations. Field accuracy and multi-user behavior under load remain unmeasured.
