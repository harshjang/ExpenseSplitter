# Current progress

Date: 2026-12-17
Branch: `feat/backend-foundation`
Latest committed baseline before this QA follow-up: `7d6cc2e` (the local live-auth repair based on release candidate `e2bc50d`)

## Product experience upgrade (2026-12-18) — in progress

### Milestone C — account recovery (implemented; core verification passed)

- Added migration 004 for user-scoped reset records with unique SHA-256 token hashes, expiry and one-use state; no database has been reset or modified by the development workflow.
- Added generic recovery-request responses, a shared 5-per-15-minute limiter, cryptographically random tokens, transactional replacement of older reset links, and transactional single-use password replacement. The password is hashed with bcrypt before persistence.
- Added an isolated in-memory development mail outbox and registration/login password visibility and recovery UI. Production email delivery remains intentionally unavailable until a real transport is configured; configure `PASSWORD_RESET_BASE_URL` and a production email transport as a deployment prerequisite.
- Isolated schema applied migrations 001–004. Unit/API passed 20 with 3 DB-only skips; auth integration passed 6/6 including hash-at-rest, generic existing/absent responses, reset success, second-use rejection and old-password rejection; finance integration passed 1/1.
- Full isolated browser suite passed 13/13 active checks: Chromium 5/5, Firefox 4/4 and WebKit 4/4; Hostel Room 204 is intentionally Chromium-only. This includes recovery UI, 360/390/768/1024/1440 px overflow checks and PWA cache-policy verification. The earlier disconnects were traced to an E2E API URL hard-coded to port 5001 after the runner was changed to per-run ports; the URL now follows the configured port.
- `npm run check`, `npm run build:web` and `npm test` pass. Production email transport is intentionally not included: deployment must configure a production mail transport and `PASSWORD_RESET_BASE_URL`; development uses only an in-memory outbox.
- Committed locally as `5b9a104`. The cross-browser regression gate is now green.

### Milestone D — installable PWA (verified)

- Added standalone web manifest, 192/512 SVG icons, app-install metadata, and a static-asset-only service worker. The worker excludes all `/api/` requests, non-GET methods, navigation responses and all resources outside its explicit icon/favicon allowlist; no offline financial writes are implemented.
- Added automated manifest/cache-policy assertions and browser coverage that registers the worker, checks icon responses and confirms financial API URLs are absent from caches. Isolated Chromium PWA/browser verification passed 5/5; full cross-engine suite passed 13 active tests with two intentional skips. Unit suite passed 22 with 3 DB-only skips and production web build passed.
- Expanded responsive auth checks to 360, 390, 768, 1024 and 1440 px. The recovery request form is included in the accessible browser flow; screenshot: `docs/screenshots/password-recovery-request.png`.
- Next action: commit the verified PWA milestone, then run final security/build checks and update remaining release documentation and screenshots.

### Milestone A — regression stabilization (verified)

- Re-ran `scripts/verify-isolated-db.ps1` against a disposable tmpfs MySQL 8.4 schema on loopback port 3310. Both migrations applied; unit/API mode passed 20 with 2 DB-only skips; auth passed 5/5; finance passed 1/1.
- Playwright passed 10/10 active browser tests: Chromium 4/4, Firefox 3/3, WebKit 3/3; the full Hostel Room 204 journey is intentionally Chromium-only and passed. Auth/keyboard/responsive scans passed in all three engines. Expense workflow passed across all three; dashboard Axe and settlement screens passed in Chromium.
- Corrected the last duplicate text selector in the Hostel Room test. The previous WebKit disconnect did not recur; no timeout changes were made.
- Existing unit and integration assertions cover category/date/notes persistence, bad input rejection, group-scoped analytics and CSV access. The four-user test verifies Harsh +460, Aman +120, Rahul +30, Priya -610 before synthetic confirmation and resulting balances after it.
- Next action: implement group-scoped invitation tokens with hash-at-rest, expiry, revocation and explicit acceptance; test authorization and duplicate membership before committing Milestone B.

### Milestone B — group invitations (verified)

- Added additive migration 003 for hashed invitation tokens, expiry/revocation metadata and per-user acceptance records.
- Added admin-only invitation creation/revocation, public minimal invitation lookup, and authenticated explicit transactional acceptance. Raw 256-bit random tokens are returned once; SHA-256 hashes are stored. Duplicate membership returns 409.
- Added UI flow for registered and unregistered visitors to sign in/register before explicit acceptance, plus QR, copy-link and user-initiated WhatsApp sharing.
- Added isolated finance integration assertions for hash-at-rest, expiry input bounds, admin authorization, public lookup, registered acceptance, duplicate acceptance and revocation.
- Pending: run migration 003 and integration suite, address any SQL/flow issues, add browser invitation journey and capture screenshot. Do not mark this milestone verified until those pass.
- Isolated migration 001–003, unit/API, auth 5/5 and finance 1/1 passed. Invitation integration verifies token hash-at-rest, public minimal lookup, expiration, revocation, admin-only authorization, acceptance and duplicate membership rejection.
- Chromium browser project passed 4/4 including unregistered registration followed by explicit acceptance, group invitation QR, copy-link URL and WhatsApp link. The four-user hostel journey remained green. Refreshed screenshot: `docs/screenshots/ux-group-invitation.png`.
- Port 3308 MySQL connection loss occurred once during migration startup; retry on 3310 passed. Isolated database container removed afterward. No development DB was used.
- Next action: proceed to Milestone C (password recovery); before applying it, commit the verified invitation implementation and update user-facing invitation instructions.

- Added a responsive section navigation and personal overview. Cross-group totals are shown as separate owed/receivable totals; each group's balance and pending count remains separately visible.
- Improved settlement cards and history with payer, receiver, amount, pending/confirmed/cancelled state, and timestamps. The UI only says settled up when all group balances are zero and there are no pending requests. Receiver confirmation remains manual.
- Exposed profile settings as an independently reachable, visible panel; improved small text, contrast, touch targets and sidebar scrolling. Activity feed entries include actors, action and amounts where data is available. Auth throttling explains the existing 15-minute window without changing the limit.
- Added payer and participant selection, category, date, notes, and integer-paise equal/exact/percentage previews. Added group-scoped expense filtering and CSV export. Migration `002_expense_details.sql` adds category/notes and an analytics index; it preserves existing expense rows and uses the existing expense date.
- Added authorized group analytics for monthly spending, categories, paid contributions and shares. Settlement transfers are excluded from spend totals.
- Added integration assertions for date/category validation, saved details, analytics authorization, and CSV authorization.
- Browser selector fixes follow the new overview/activity/navigation structure. The last isolated run passed expense workflow in Chromium and Firefox and the four-user Hostel Room 204 flow in Chromium, but later reruns still found additional duplicate-text selectors and a WebKit server disconnect. The complete three-engine suite is **not yet verified**.
- Isolated migration/auth/finance verification passed (migration 001/002; auth 5/5; finance 1/1) on prior run. Unit suite is 20 pass/2 DB-only skips. Full verification is pending after final selector cleanup. The temporary test port 3308 was occupied; `verify-isolated-db.ps1` now accepts `EXPENSESPLITTER_TEST_DB_PORT` and defaults to 3310. Test storage remains tmpfs-only.
- Outstanding phases still include secure invitations, password recovery, PWA, complete browser/accessibility/security regression and documentation closure. Do not describe this upgrade as complete.

## Implemented

- Authentication/profile APIs, group membership and authorization, integer-paise equal/exact/percentage splits, expenses and transactional edit/soft-delete, balances/debt plan, settlements, UPI intent/QR, templates and activity history.
- React UI for registration/login, groups/members, expense CRUD, split controls, balances, settle-up, QR, templates, activity and logout.
- MySQL 8.4 additive migrations, parameterized SQL, financial transactions, production DB CA verification, production auth throttling, local API/web build and deployment documentation.
- PowerShell 5.1 continuation runner with exclusive lock, bounded retries, session timeout, completion marker, progress fingerprint and safe no-progress stop. Node session wrapper writes an exit-code sidecar so Windows does not silently treat a completed process as exit code 1.
- `scripts/verify-runner-mocks.ps1` deterministically faults the runner for retry, timeout and no-progress verification.
- Axe/keyboard checks and contrast/label fixes; screenshots captured from the real Chromium app in `docs/screenshots/`.
- `scripts/verify-backup-restore.mjs` performs a CA-verified TLS connection and schema/data backup/restore between unpublished network-isolated tmpfs MySQL containers.

## Latest verification

- UX QA follow-up (2026-12-17): the actual localhost Chromium walkthrough completed with four synthetic users through registration, group setup, all three split types, exact expected balances, UPI intent/QR preview, and synthetic settlement cancellation/confirmation. Slow-submit double-click checks created only one expense and one settlement request. Invalid auth/splits, duplicate registration, expiry recovery, missing UPI, unauthenticated group access, profile updates, history, templates and 390/820/1440 px layouts were exercised. Actual screenshots are `docs/screenshots/ux-*.png`.
- UX corrections: added a session-restoration status, disabled expense/settlement submits while requests are pending, cleared stale errors after corrected requests, exposed profile display-name editing and darkened its label after Axe found 3.26:1 contrast. The new Chromium walkthrough and standalone WebKit keyboard check passed on the actual app; the settings/dashboard Axe check passed in Chromium. Firefox keyboard traversal passed in the isolated suite.
- Isolated DB regression (safe tmpfs schema): migration 001 passed; unit/API suite 20 passed/2 DB-only skips; auth integration 5/5; finance integration 1/1. The three-engine browser suite passed the four Chromium tests. The Firefox four-user run timed out after 240 seconds at profile details, and the WebKit shared-expense workflow timed out waiting for the expense textbox even though the failure snapshot later showed it rendered; the overall cross-engine suite is therefore incomplete. Short WebKit keyboard traversal passed against localhost. No claim of full three-engine workflow completion.
- `npm run check`, `npm run build:web`, `npm audit --audit-level=low` (0 vulnerabilities) and `git diff --check` passed. Existing `/api/health/ready` remains healthy through Vite on port 5173; both favicon URLs return 200.
- The local development DB was not reset. This QA added only synthetic users, group/expenses and settlement records. Isolated tmpfs test containers were stopped/removed; the named development DB container remained healthy.

## Release-candidate implementation and prior verification

- Live development application incident (2026-12-17): registration/login failures were caused by MySQL 8.4 `caching_sha2_password` RSA key retrieval being correctly disabled by mysql2. Pinned the existing container's public key in gitignored `backend/database/local/` and configured it through local `.env` `DB_SERVER_PUBLIC_KEY`; no insecure key-retrieval option or TLS verification bypass was used. Existing MySQL container remained healthy. Migration history showed `001_initial_schema` applied; `npm run db:migrate` skipped it and made no schema changes.
- Actual localhost browser journey: Playwright Chromium reused `http://localhost:5173` and the proxied API at port 5000. Both live-app tests passed, including synthetic registration/login, group creation/member addition, equal/exact/percentage expenses, edits/removal, balances and settlement request/cancel/confirm/QR. `/api/health/ready` returned database connected. `favicon.svg` and `favicon.ico` both return HTTP 200.
- Added request-correlated server-side stack logging for 5xx errors and diagnostics for readiness failures; logs omit request bodies and SQL parameters. Added linked SVG and ICO favicon assets.
- This live-app check did modify the existing development database by adding UUID synthetic test accounts, groups, expenses and settlements. Existing records were not reset or deleted.

- Full `scripts/verify-isolated-db.ps1`: MySQL 8.4 migration passed; auth integration 5/5; finance integration 1/1; Playwright 6/6 across Chromium, Firefox and WebKit. Unit/API mode had 20 passes and 2 DB-only skips; those two cases passed in the isolated integration run.
- Axe WCAG 2.1 A/AA scan passed for login, registration, dashboard/activity and settlement QR; tab traversal and visible focus passed in all three browser engines. Viewport overflow checks passed at 390, 820 and 1440 px.
- Screenshots: `auth-login.png`, `auth-register.png`, `demo-dashboard.png`, `expense-edit.png`, `settlement-qr.png`.
- Runner mock check passed retry, timeout stop, and two-session no-progress stop. Real read-only dry-run and lock contention passed in the previous verification pass. PowerShell process return-code handling was corrected and mock verified.
- Backup/restore passed with two disposable tmpfs MySQL 8.4 containers; restored marker schema/data matched. Source server negotiated CA-verified TLS.
- Final `npm test`: 20 passed, 2 DB-only skips (both passed in integration); `npm run check`, `npm run build:web`, `npm audit` (0 vulnerabilities), PowerShell parser and `git diff --check` passed.
- No credentials were committed, real payments initiated, or external operations performed. The development MySQL container and named volume stayed running and were not reset; live-app verification added synthetic records as documented above.

## Requirements and open gates

- The earliest available proposal mentions IIT-R/Channeli identity login; current email/password auth does not implement institutional SSO.
- An early proposal described exact minimum-payment optimization; current greedy debt plan is deterministic but not globally minimal, and says so in product documentation.
- Production provider TLS, hosted HTTPS, production database backup retention/restore, production API packaging/deployment, human screen-reader review and user acceptance remain external or human gates.
- The original 31-section prompt and a reference demo recording/URL are not present in this repository. Current README, available historical README versions and observed test evidence are compared in `docs/REQUIREMENTS-CHECKLIST.md`.
- No PR, push, deployment, real payment, or development database reset was performed.

See `docs/FINAL_REPORT.md`, `docs/REQUIREMENTS-CHECKLIST.md`, and `docs/RELEASE_CANDIDATE.md` for final evidence and the draft PR description.
