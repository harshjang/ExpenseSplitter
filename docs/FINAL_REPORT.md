# Final verification report

Date: 2026-12-17
Baseline before this QA follow-up: `7d6cc2e` (release candidate `e2bc50d` plus the local live-auth repair)
Branch: `feat/backend-foundation`

## Release candidate summary

The existing ExpenseSplitter feature set remains in place. This pass added WCAG contrast/label corrections, automated axe and keyboard checks, actual browser screenshots, deterministic runner fault injection, reliable Windows process exit reporting, and disposable database backup/restore plus CA-verified TLS checks. It did not add hosted services or change the product scope.

## Real-user QA follow-up (2026-12-17)

- Added [the user guide](USER_GUIDE.md) and [the UX audit](UX_AUDIT.md), with actual Chromium screenshots in `docs/screenshots/ux-*.png`.
- The actual app at `http://localhost:5173` passed the four-user Chromium walkthrough with Harsh, Aman, Rahul and Priya. It verified the required ₹1,200/₹850/₹600 expenses, balances (+₹460/+₹120/+₹30/−₹610), pending ₹460 Priya-to-Harsh settlement, UPI intent/QR, cancellation/re-request/confirmation, and revised balances (₹0/+₹120/+₹30/−₹150). No payment was made.
- Fixed session-restoration feedback, duplicate submits during slow expense/settlement requests, stale error banners, missing display-name controls, and a profile-label contrast failure. The financial action controls passed delayed double-click checks; profile settings are now Axe-compliant.
- Isolated MySQL migration and integrations passed (auth 5/5; finance 1/1). All four Chromium browser tests passed, including the new walkthrough and keyboard check. Firefox's basic shared-expense/auth/keyboard checks passed, but its expanded four-user scenario timed out after 240 seconds at the profile-details action. WebKit keyboard traversal passed, while its shared-expense workflow timed out waiting for an expense field that appeared in the post-timeout snapshot. The overall three-engine browser gate remains **incomplete**; see `UX_AUDIT.md`.
- Current code checks passed; `npm audit --audit-level=low` found 0 vulnerabilities and `npm run build:web` passed. The development DB was not reset; synthetic QA records were added. Disposable tmpfs regression containers were cleaned up. The actual localhost app remains running.

## Verified evidence

- Database: Migration 001 applied to a fresh isolated MySQL 8.4 instance. Authentication integration passed 5/5; finance integration passed 1/1. Cases cover authorization, splits, expense edits/removal, transactional rollback, zero-sum balances, concurrent operations, settlement transitions, UPI intent, and activity. The two DB cases shown as skipped in the 20-test unit/API run were executed by these integration suites.
- Browser: 6/6 Playwright tests passed across Chromium, Firefox, and WebKit. Each engine completed synthetic registration/login, group/member setup, equal/exact/percentage expenses, template, edit/remove, balance, settlement request/cancel/confirm, QR and logout flows. Viewports 390, 820, and 1440 px passed overflow checks. Axe WCAG 2.1 A/AA checks passed on login, registration, populated dashboard and QR states. Keyboard traversal and visible focus passed across engines.
- Screenshots: Actual Chromium captures are in `docs/screenshots/`: login, registration, populated dashboard/activity, expense edit form, and settlement QR. The synthetic QR is an unexecuted payment intent.
- Runner: PowerShell 5.1 syntax and the runner's read-only dry run passed. `scripts/verify-runner-mocks.ps1` verified a nonzero first attempt followed by success, timeout process-tree termination, and stopping after two sessions without progress. Lock contention was verified in the earlier pass. Runner exit codes are read from a per-attempt sidecar because Windows `Start-Process` returned no `ExitCode` for the Node wrapper in this environment.
- Database operations: `scripts/verify-backup-restore.mjs` created two unpublished, network-isolated MySQL 8.4 containers with tmpfs storage. A source marker table was backed up and restored; schema and marker value matched. A `VERIFY_CA` TLS client connection negotiated a cipher against the disposable source server.
- Security/configuration: The production guard test confirms MySQL CA configuration is required and production auth rate limit is capped. No real payment, external deployment, push, or PR occurred. The development database and its volume were not mounted or modified.
- Repository comparison: The checked-in README is the current feature description. The earliest accessible proposal additionally mentions IIT-R/Channeli identity login, and a historical delivery README proposes a live demo and two-minute video. Institutional sign-in is not implemented. Exact minimum-transfer optimization from an early proposal is not implemented; the current greedy algorithm is accurately documented as not globally minimal. No reference demonstration is checked in or linked.

## Final command results

- `npm test`: 20 passed, 0 failed, 2 DB-only cases skipped in unit mode; both passed when executed by the isolated integration harness.
- `npm run check`: passed. `npm run build:web`: passed and produced the Vite production frontend bundle.
- `npm audit --audit-level=low`: 0 vulnerabilities.
- PowerShell parser checks passed for the continuation runner, runner mock harness and isolated DB harness. `git diff --check` passed; Git reported only configured LF-to-CRLF conversion notices.
- Final isolated integration/browser suite: migration passed, auth 5/5, finance 1/1, and Playwright 6/6 across all three browsers.
- Live development application: the actual MySQL 8.4 container was healthy, but API readiness initially failed because mysql2 correctly refused unauthenticated RSA key retrieval for `caching_sha2_password`. The container public key was pinned locally via gitignored `.env` configuration; migration 001 was already recorded and was skipped. The actual Vite app at `http://localhost:5173` then passed both Chromium browser tests, covering synthetic authentication and group, expense, balance, and settlement flows. Readiness and both favicon URLs returned HTTP 200. The development DB now contains the synthetic test records; no prior data was reset/deleted.
- Current regression rerun after the live-app fix: `npm test` 20 passed, 0 failed, 2 DB-only skips (covered by the live workflow and prior isolated integration); `npm run check` and `npm run build:web` passed.

## External release gates and limits

- No production API container, production MySQL provider, HTTPS ingress, hosting environment, or external deployment was available or configured. The TLS drill proves local CA-verified MySQL TLS on disposable instances, not production host identity, certificate rotation, or the application-to-provider route.
- Backup/restore covered a disposable marker schema/data set. It did not restore a production-sized or migration-bearing database.
- Axe checks cover the scanned app states. A human screen-reader session and user acceptance review remain outstanding.
- Institutional identity login and exact minimum-transfer search are unresolved product requirements. The original 31-section master prompt was not available; see `REQUIREMENTS-CHECKLIST.md`.
- The repository contains no reference demo video, deployed demo URL, or generated demo video. The local synthetic walkthrough and actual screenshots are provided instead.

## Local release procedure

Run `npm ci`, `npm test`, `npm run check`, `npm run build:web`, `npm audit`, `scripts/verify-isolated-db.ps1`, `scripts/verify-runner-mocks.ps1`, and `node scripts/verify-backup-restore.mjs`. Configure production with `NODE_ENV=production`, least-privilege DB credentials, CA-verifying `DB_SSL_CA`, a random 32-byte-minimum `JWT_SECRET`, restrictive `CORS_ORIGIN`, private MySQL networking, and HTTPS termination. Back up and verify production data before numbered migrations. Review MySQL schema and the migration ledger after errors because MySQL DDL may partially commit. Roll back through a reviewed forward-compatible release or an approved recovery plan. External deployment remains unauthorized and unperformed.
