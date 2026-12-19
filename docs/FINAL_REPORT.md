# ExpenseSplitter product experience upgrade — final report

Date: 2026-12-19
Branch: `feat/backend-foundation`
Product baseline preserved: `8731aa7`
Latest verified feature milestone before closeout: `f92cb17`

## Delivered

- Responsive forest-green experience with personal overview, group navigation, bottom navigation on mobile, profile/settings, expense history and prominent Add Expense actions. Balances remain separate by group.
- Expense payer and participant selection; equal, exact and percentage splits; paise-safe live preview; category, date and notes; search, edit/delete confirmation, analytics and authorized CSV export.
- Contextual activity and settlement history with payer, receiver, amount, status and timestamps. Pending requests do not change balances; only the receiver confirms. Opening a UPI intent never confirms payment.
- Expiring, revocable, administrator-issued group invitations with random tokens stored as hashes, duplicate-membership protection, explicit registered/unregistered acceptance, copy, QR and user-initiated WhatsApp sharing.
- Password recovery with hashed, expiring, single-use tokens, rate limiting, generic account responses and bcrypt password updates. Automated tests use an isolated in-memory mail outbox. Production email delivery is a documented deployment prerequisite and is not enabled in this build.
- Installable PWA manifest and SVG icons. The service worker caches only allowlisted static icons/favicon; it does not cache private APIs or provide offline financial writes.

## Verification evidence

The final database and browser run used the repository’s disposable tmpfs MySQL harness. Migrations 001–004 applied cleanly. No integration or browser test used the development database.

- Unit/API: 22 passed, 0 failed, 3 DB-only skips; the skipped database cases ran in the isolated auth/finance suites.
- Auth integration: 6/6 passed, including generic reset requests, token hash-at-rest, successful reset, expiration metadata, single-use rejection and old-password rejection.
- Finance integration: 1/1 passed, covering group authorization, expense details, analytics, export, transactional rollback, concurrency and settlement state protections.
- Playwright: 13 active checks passed, 2 intentional skips. Chromium 5/5, Firefox 4/4 and WebKit 4/4. Hostel Room 204 is intentionally Chromium-only. Responsive checks cover 360, 390, 768, 1024 and 1440 px.
- Accessibility: Axe WCAG 2.1 A/AA passed the tested login, registration, reset, dashboard, profile and settlement QR states. Keyboard focus checks passed in all three engines. Human screen-reader and real-device checks remain outstanding.
- Hostel Room 204 before settlement: Harsh +₹460, Aman +₹120, Rahul +₹30, Priya −₹610. After the synthetic ₹460 Priya-to-Harsh settlement was manually confirmed by the receiver: Harsh ₹0, Aman +₹120, Rahul +₹30, Priya −₹150. No real payment was initiated.
- `npm test`: 22 passed, 3 database-only skips; `npm run check`, direct syntax checks, and `git diff --check` passed. `npm run build:web` passed. `npm audit --audit-level=low` reported 0 vulnerabilities. `scripts/verify-runner-mocks.ps1` passed its retry, timeout and no-progress cases with process-tree permission.
- Final Chromium screenshot pass: all major screens were captured from the actual browser journey in `docs/screenshots/`, including `ux-analytics.png`, `ux-activity.png`, `ux-group-invitation.png`, `password-recovery-request.png` and `password-reset.png`.

## Data and local application

The healthy existing `expense-splitter-db` container and named volume were preserved. A read-only ledger check found migration 001 applied; additive migrations 002, 003 and 004 were applied to the development database so the local app supports expense details, invitations and recovery. Migration 001 was skipped. No rows were reset/deleted, and this session added no test accounts or financial transactions to the development DB. Synthetic financial scenarios ran only in tmpfs test schemas.

The application is running at [http://127.0.0.1:5173](http://127.0.0.1:5173). Readiness through the Vite proxy returns `database: connected` at [http://127.0.0.1:5173/api/health/ready](http://127.0.0.1:5173/api/health/ready).

From PowerShell in `D:\Projects\ExpenseSplitter`, with Docker/MySQL and local `.env` configured, start the API in one terminal and Vite in another:

```powershell
node backend/src/server.js
```

```powershell
node node_modules/vite/bin/vite.js --config frontend/vite.config.js --host 127.0.0.1 --port 5173 --strictPort --bypass-lock
```

The full click-through guide is [USER_GUIDE.md](USER_GUIDE.md). Start Docker Desktop and confirm `.env`/the pinned local DB public key before starting. Never run `docker compose down -v` for this application.

## Local commits

- `8731aa7` — product experience and feature upgrade baseline
- `f950d47` — regression stabilization evidence
- `1fdacca` — secure group invitations
- `5b9a104` — secure password recovery
- `f92cb17` — safe installable PWA
- The final documentation, screenshot and verification closeout is recorded in the local branch history.

No push, PR, external deployment or real payment occurred.

## Genuine limits and deployment prerequisites

- Production password-reset delivery needs an implemented, verified trusted email transport and `PASSWORD_RESET_BASE_URL`. The development outbox is not available as a user-facing mail viewer.
- No production API image, HTTPS ingress, production MySQL provider/CA, backup retention or production rollback rehearsal is configured or verified.
- IIT-R/Channeli identity login and exact globally minimum transfer optimization appear in earlier checked-in proposal material but are not implemented. The current deterministic greedy debt plan is not described as globally minimal.
- The original 31-section prompt and reference demo recording/URL were not present in the checkout. No human user study, screen-reader session or production acceptance review was performed.

See [UX_AUDIT.md](UX_AUDIT.md), [REQUIREMENTS-CHECKLIST.md](REQUIREMENTS-CHECKLIST.md) and [PROGRESS.md](PROGRESS.md) for requirement-level evidence and persistent milestone status.
