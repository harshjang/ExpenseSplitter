# Current progress

Date: 2026-12-17
Branch: `feat/backend-foundation`
Verified baseline: `d69f83d`

## Implemented

- Authentication/profile APIs, group membership and authorization, integer-paise equal/exact/percentage splits, expenses and transactional edit/soft-delete, balances/debt plan, settlements, UPI intent/QR, templates and activity history.
- React UI for registration/login, groups/members, expense CRUD, split controls, balances, settle-up, QR, templates, activity and logout.
- MySQL 8.4 additive migrations, parameterized SQL, financial transactions, production DB CA verification, production auth throttling, local API/web build and deployment documentation.
- PowerShell 5.1 continuation runner with exclusive lock, bounded retries, session timeout, completion marker, progress fingerprint and safe no-progress stop. Node session wrapper writes an exit-code sidecar so Windows does not silently treat a completed process as exit code 1.
- `scripts/verify-runner-mocks.ps1` deterministically faults the runner for retry, timeout and no-progress verification.
- Axe/keyboard checks and contrast/label fixes; screenshots captured from the real Chromium app in `docs/screenshots/`.
- `scripts/verify-backup-restore.mjs` performs a CA-verified TLS connection and schema/data backup/restore between unpublished network-isolated tmpfs MySQL containers.

## Latest verification

- Full `scripts/verify-isolated-db.ps1`: MySQL 8.4 migration passed; auth integration 5/5; finance integration 1/1; Playwright 6/6 across Chromium, Firefox and WebKit. Unit/API mode had 20 passes and 2 DB-only skips; those two cases passed in the isolated integration run.
- Axe WCAG 2.1 A/AA scan passed for login, registration, dashboard/activity and settlement QR; tab traversal and visible focus passed in all three browser engines. Viewport overflow checks passed at 390, 820 and 1440 px.
- Screenshots: `auth-login.png`, `auth-register.png`, `demo-dashboard.png`, `expense-edit.png`, `settlement-qr.png`.
- Runner mock check passed retry, timeout stop, and two-session no-progress stop. Real read-only dry-run and lock contention passed in the previous verification pass. PowerShell process return-code handling was corrected and mock verified.
- Backup/restore passed with two disposable tmpfs MySQL 8.4 containers; restored marker schema/data matched. Source server negotiated CA-verified TLS.
- Final `npm test`: 20 passed, 2 DB-only skips (both passed in integration); `npm run check`, `npm run build:web`, `npm audit` (0 vulnerabilities), PowerShell parser and `git diff --check` passed.
- Development DB and named volume were not mounted, restarted or changed. No credentials were committed, real payments initiated, or external operations performed.

## Requirements and open gates

- The earliest available proposal mentions IIT-R/Channeli identity login; current email/password auth does not implement institutional SSO.
- An early proposal described exact minimum-payment optimization; current greedy debt plan is deterministic but not globally minimal, and says so in product documentation.
- Production provider TLS, hosted HTTPS, production database backup retention/restore, production API packaging/deployment, human screen-reader review and user acceptance remain external or human gates.
- The original 31-section prompt and a reference demo recording/URL are not present in this repository. Current README, available historical README versions and observed test evidence are compared in `docs/REQUIREMENTS-CHECKLIST.md`.
- No PR, push, deployment, real payment, or development database reset was performed.

See `docs/FINAL_REPORT.md`, `docs/REQUIREMENTS-CHECKLIST.md`, and `docs/RELEASE_CANDIDATE.md` for final evidence and the draft PR description.
