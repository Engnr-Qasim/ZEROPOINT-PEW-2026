# Supabase verification

The Hackathon deployment uses Supabase Auth and PostgreSQL for private workspaces. The guided local exercise works with synthetic data stored in the browser.

## Verified against the hosted backend

The Cloud Workspace release commit `10f1dea` was tested on its branch preview with a verified account. In an isolated workspace, the tester created an organization using the application, refreshed the browser, and saw the signed-in workspace and the same organization restored. A read-only PostgreSQL query independently confirmed the organization row and the owner's **Workspace records saved** audit event for one record change. The public production deployment of the same commit also returned HTTP 200 for the landing page and Supabase Auth health.

Both Hackathon redirect destinations were accepted in a callback routing check. This verifies allowlist behavior. A successful delivery and completion of new verification or recovery emails was outside that check.

## Coverage boundaries

| Workflow | Result |
| --- | --- |
| Real sign-in, private workspace creation, organization save and reload, and audit event | Verified on the hosted branch preview |
| Public landing page and Supabase Auth health | Verified on the production release |
| Cross-session Realtime delivery | Untested with two signed-in sessions |
| Owner, Editor, and Viewer write and denial behavior | Owner save verified. Editor and Viewer behavior untested with real accounts |
| Cloud dependency and simulation save and reopen | Untested on the hosted backend |
| Live signup, email verification, password recovery, and sign-out | Untested end to end. Mocked browser coverage exercises these flows |

A Realtime connection label reflects subscription status. Cross-session delivery requires observing a change in a second signed-in session. The read-only database inspection confirmed the workspace function grants and Realtime publication, which establishes server configuration.
