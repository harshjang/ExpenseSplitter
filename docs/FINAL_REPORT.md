# Final verification report

Date: 2026-12-17
Branch: `feat/backend-foundation`

## Delivered

The local implementation now includes authentication/profile handling; group membership and scoped authorization; equal, exact and percentage paise splits; transactional expense creation/edit/soft-delete; balance and debt-plan views; pending/confirmed/cancelled settlements; UPI intents and local QR display; templates; and activity history. The React UI exposes those workflows, including expense edit/remove and settlement cancellation. Production configuration requires a verified MySQL CA and keeps the authentication limit at or below 10 per window.

Added a tmpfs-only MySQL integration harness, a complete three-engine Playwright suite, an evidence checklist, a repeatable synthetic walkthrough, updated API/architecture/testing/deployment docs, and a captured Chromium dashboard screenshot at `docs/screenshots/demo-dashboard.png`.

## Verification evidence

- Isolated MySQL 8.4: migration 001 applied; auth integration 5/5; finance integration pass with no skipped cases. Coverage includes cross-group denial, transaction rollback, split types, editing/deletion, zero-sum balances, concurrency, settlement transitions, UPI URI and activity.
- Playwright: 6/6 passed across Chromium, Firefox and WebKit. Each ran the synthetic registration/login, group/member, expense, balance, settle-up, QR and confirmation workflow. Phone/tablet/desktop checks at 390/820/1440 px passed without horizontal overflow.
- Unit/API: 20 passed, 2 database cases skipped in unit-only mode; both were executed in the isolated DB runs.
- `npm run check`, `npm run build:web`, `npm audit` (0 vulnerabilities), PowerShell 5.1 parser checks, actual read-only runner dry run, and `git diff --check` passed.
- The temporary MySQL project was removed with its tmpfs data. No development database or volume was used, restarted, or modified. No `.env` content was read or staged.

## Release limits

This is locally verified software, not a production release. The repository does not contain a production API container or deployed service. A production CA/TLS handshake, backup/restore drill, full accessibility/contrast audit, and fault-injected runner timeout/retry/no-progress tests remain unverified; lock contention was tested. The original 31-section master prompt was not in this checkout; the requirements checklist identifies the repository evidence used. No real payment, external deployment, push, or PR occurred.

## Local release procedure

Run `npm ci`, `npm test`, `npm run check`, `npm run build:web`, `npm audit`, and `scripts/verify-isolated-db.ps1` before release. Configure `NODE_ENV=production`, distinct least-privilege DB credentials, `DB_SSL_CA`, a random 32-byte-minimum `JWT_SECRET`, restrictive `CORS_ORIGIN`, private MySQL networking, and HTTPS termination using a secret manager. Back up and verify production data before applying numbered migrations; inspect MySQL schema/ledger after a migration error because DDL can partially commit. Prefer forward migrations for rollback compatibility and restore only under an approved recovery plan. No external deployment was performed.