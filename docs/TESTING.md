# Testing

## Unit and API checks

- `npm test` runs the built-in Node suite. DB-backed cases are skipped in this unit-only command and are executed separately by `npm run test:integration`.
- `npm run check` checks core backend JavaScript syntax.
- `npm run build:web` builds the production frontend bundle.
- `npm audit` checks the complete installed dependency tree.

## Isolated MySQL and browser verification

On Windows with Docker Desktop and Playwright browsers installed, run:

```powershell
powershell.exe -NoProfile -ExecutionPolicy Bypass -File scripts/verify-isolated-db.ps1
```

The script creates a unique Compose project and a MySQL 8.4 instance whose data directory is tmpfs-only. It generates distinct random root, test-user, and JWT secrets in process environment, copies only the server's public authentication key to a temporary file for MySQL 8's secure password exchange, applies migrations, runs unit/auth/domain integration suites, and runs Playwright. Cleanup stops/removes only that generated Compose project; it does not mount or clean the development database volume.

To run only the browser suite against a fresh disposable database, pass `-BrowserOnly`. The Playwright suite exercises the complete synthetic UI workflow in Chromium, Firefox, and WebKit, plus responsive screen checks in each engine. Mobile (390 px), tablet (820 px) and desktop (1440 px) viewports are checked.

For a separately provisioned test schema, set `TEST_DB_HOST`, `TEST_DB_PORT`, `TEST_DB_NAME` (must match `expensesplitter_test_*`), `TEST_DB_USER`, and `TEST_DB_PASSWORD`, then run `npm run test:integration`. Do not reuse development credentials.

## Current evidence

The verification run dated 2026-12-17 passed migrations, authentication DB tests, finance/authorization/transaction tests and Playwright (6 passed across three engines). Unit-only output contains two expected DB skips; the separate integration invocations ran both with zero skips. It verifies that pending payments do not alter confirmed balances, UPI QR is displayed locally, and confirmation requires a user action. It does not execute a real payment, scan the QR with a bank app, or exercise production deployment.
