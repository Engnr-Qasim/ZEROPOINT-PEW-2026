# ZEROPOINT Hackathon Edition

ZEROPOINT is a resilience planning prototype for teams that need to understand how service outages spread across an organization or city. A power disruption can affect hospital intake, transport, and communications at the same time. ZEROPOINT gives planners a shared model to inspect those dependencies, compare continuity measures, and explain their assumptions in a tabletop exercise.

## Try the live demo

Open the [ZEROPOINT Hackathon Edition](https://zeropoint-hackathon.vercel.app/). Choose **Start guided live demo**, then **Open local demo workspace**. The guided navigation takes you through Peshawar, organization dependencies, X-RAY, simulation, recovery, and the Passport export. No account is required for this path.

For private records, use the [Cloud Workspace sign-in](https://zeropoint-hackathon.vercel.app/#/sign-in) with a verified account. In the workspace picker, select a workspace and choose **Open live workspace**. The **Dashboard** shows the workspace role, database and save status, and recent audit activity. **Return to local demo** switches back to the synthetic exercise.

## What you can do

- Explore a modeled Peshawar digital twin and inspect organizations, services, and infrastructure layers.
- Use X-RAY to trace weak links and review backup coverage.
- Simulate cascading failures and explore how the network changes across successive waves.
- Apply virtual preventive measures and compare baseline and mitigated outcomes, including recovery.
- Export an Institutional Resilience Passport as PDF or CSV.
- Try the guided workspace without an account, or sign in to a configured Supabase workspace for cloud records.

## Project history

This edition is based on the existing ZEROPOINT prototype at commit `83a280c` on `ui-redesign-wip`. The city model, simulations, X-RAY, passport export, guided demo, offline caching, and cloud workspace features were already present in that prototype. The submission work packages the application in a repository with fresh history, adds setup and judging instructions, and checks the submission build. This repository is a fresh submission snapshot of the working Hackathon Edition. The existing live deployment uses the application released from the earlier public Hackathon repository at commit `10f1dea`. The Cloud Workspace update added a focused dashboard for database, save, and audit status while reusing the existing prototype cloud paths.

## Stack

React, TypeScript, Vite, Tailwind CSS, and browser storage power the client. The offline shell uses a service worker. Optional cloud workspace features use Supabase Auth, Postgres, and the Data API. Vercel serves the static build.

## Run locally

Use Node.js 24 or later.

```sh
npm ci
npm run dev
```

Open `http://127.0.0.1:5173/`. The guided demo works with the example environment variables empty. For cloud mode, copy `.env.example` to `.env.local` and set `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY` using your Supabase project URL and publishable frontend key. Keep service-role keys and other private credentials out of Vite variables. The SQL files document the cloud schema and can be applied to a new Supabase project you own. An existing compatible project needs no migration.

## Deploy

1. Import this repository into a new Vercel project. Select the Vite preset with `npm run build` as the build command and `dist` as the output directory.
2. To enable cloud mode, add the two frontend variables in the new project's Production environment settings before deploying.
3. In the authorized Supabase project's Auth URL Configuration, add the exact new production URL with a trailing slash to Redirect URLs for email verification and recovery. Retain the existing Site URL and other redirect entries.

## Demo and architecture

- [Hackathon demo walkthrough](docs/demo-walkthrough.md)
- [Architecture and feasibility](docs/architecture.md)

## Data and limitations

The Peshawar exercise uses synthetic scenarios and modeled dependencies. Real place and institution names provide geographic context. The assumed infrastructure relationships, disruption timings, capacities, and resilience scores are illustrative. Use the results for tabletop discussion and for identifying assumptions to validate before making operational decisions.

## Verification

See [Supabase verification](docs/supabase-verification.md) for the real persistence and audit checks and the workflows that remain untested.

```sh
npm run typecheck
npm run lint
npm test
npm run build
npm run preview -- --host 127.0.0.1 --port 4173
```

The browser QA scripts in `qa/` use Playwright and a Chromium-compatible browser. With Playwright available, run `node qa/browser-smoke.mjs` and `node qa/hackathon-demo.mjs` against the preview. Set `ZEROPOINT_QA_OFFLINE=1` for the guided test to repeat the walkthrough after an offline reload. The SQL suite in `supabase/tests/live_records.sql` targets a disposable database initialized with the included schema.
