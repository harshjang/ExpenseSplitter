# Architecture

## Implemented system

ExpenseSplitter is a React 19/Vite single-page application backed by an Express 5 JSON API and MySQL 8.4. The browser holds the bearer token in session storage and sends it in the Authorization header. The API validates environment settings at startup, applies Helmet and a fixed CORS allow list, validates JWT issuer/audience/algorithm and expiry, and uses parameterized mysql2 queries.

The group boundary is enforced in route queries and write transactions. Expense, split, settlement and activity changes share transactions; soft-deleted expenses remain in history but are excluded from balances. Monetary values use integer paise and BigInt for allocation/balance arithmetic. Percentage input is basis points, with deterministic largest-remainder allocation.

The schema lives in numbered SQL migrations. The initial schema is migration 001; follow-up changes must be new numbered migrations, never edits or resets against applied databases. The migration runner strips a UTF-8 BOM and reports that MySQL DDL can partially commit.

## Main areas

- `backend/src/config`: validated config, pooled database access, migrations. Production MySQL requires a CA file via `DB_SSL_CA`; TLS verification uses `rejectUnauthorized: true`.
- `backend/src/routes`: authentication, group membership, expenses, balances, templates, activity and settlements.
- `backend/src/services`: auth, integer split/debt calculations, activity and template catalog.
- `frontend/src`: authenticated UI, responsive layout and local SVG QR generation.
- `database/migrations`: append-only SQL schema history.
- `backend/test`, `e2e`: unit, isolated DB, and browser tests.

See [API](API.md), [requirements](REQUIREMENTS.md), and [testing](TESTING.md).
