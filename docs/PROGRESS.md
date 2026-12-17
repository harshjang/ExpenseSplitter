# Progress

## Baseline (2026-12-17)
- Branch: `feat/backend-foundation`, clean worktree at start, one local commit ahead of `upstream/harshjang`; no remote operations performed.
- Recent commit `10ecfac feat: implement verified milestone` introduced the backend skeleton and initial schema.
- Node v24.15.0 and npm 11.12.1 available; dependencies installed.
- `.env` exists locally and is ignored. Its contents were not read or printed.
- Docker daemon unavailable (named pipe permission denied); MySQL port 3307 closed. No API process was running at baseline.
- Existing schema includes users, groups/memberships, expenses/splits, settlements, activity log, foreign keys and basic indexes. Initial migration has non-idempotent table creation; migration tracking is recorded only after DDL.

## Completed this session — Milestone 1 foundation (database verification pending)
- Centralized and validated runtime config; removed duplicate dotenv initialization and configured the MySQL pool.
- Added liveness/readiness endpoints, request JSON size limit, CORS allow list, stable 404/error shape, and graceful shutdown with timeout.
- Migration runner now filters numbered migration files and reports that failed MySQL DDL may be partially committed. It does not mark failure as applied or pretend rollback occurred.
- Added Node built-in HTTP tests and commands; updated README and created required repository/product docs.
- `npm test`: PASS, 3 tests. `npm run check`: PASS. `npm audit --omit=dev`: PASS, 0 vulnerabilities. `git diff --check`: PASS.
- Live API, MySQL connection, and migration execution were not verified because Docker/MySQL are unavailable. Migration must be run only after inspecting the existing DB; never reset it.

## Pending
- Milestones 2–18 remain unimplemented. First next milestone: authentication and profiles (registration, login, JWT middleware, profile API, rate limiting, tests), then group membership.
- Start the expected local DB when available and verify migration/readiness before treating Milestone 1 as fully verified.

## Continuation instruction
Read `AGENTS.md`, this file, and current Git status. Resume auth work. Never reset, clean or recreate the development database. Keep commits local on the feature branch.
## Authentication milestone (2026-12-17)
- Implemented registration, normalized email, bcrypt hashing, JWT issuance/verification, profile read/edit, stateless logout, UPI ID validation, and auth rate limiting.
- JWT secret is now required and must be at least 32 bytes. The local ignored `.env` received a generated secret; it was not printed or committed.
- Database became available after elevated Docker inspection: `expense-splitter-db` healthy, localhost:3307 reachable.
- Live API integration verified registration, case-insensitive login, profile read without password hash, profile editing, and logout using a generated account. Do not reset the DB; remove only the generated test account if cleanup can be uniquely scoped.
- Unit/API tests at that point: 6 passed; syntax checks pass. Follow-up DB-backed duplicate/invalid-credential checks were deferred to the isolated test database described below.
- Remaining milestones: groups through final documentation are pending. Continue from group membership after completing auth follow-ups.

## Continuation update (2026-12-17)
- Authentication API documentation is refreshed. Validation unit tests cover invalid registration/login input. Duplicate-account and expired-token integration tests now require explicit `AUTH_INTEGRATION=1` plus dedicated `TEST_DB_*` settings, and reject database names outside `expensesplitter_test_*`; no development DB fallback is used.
- Added pure equal, exact, and basis-point percentage allocation in integer paise, with deterministic remainder allocation and input validation. Added split unit tests.
- PowerShell continuation runner now uses SHA-256 APIs available in Windows PowerShell 5.1, timeout termination, workspace status plus progress fingerprints, retry/no-progress/completion stops, a read-only dry-run mode, and Codex `--approve-for-me` for future workspace-write sessions. It never enables unrestricted mode.
- PowerShell 5.1 parser check passed. Latest `npm test`: 18 passed, 1 database integration check skipped; `npm run check`: passed. All backend JS and runner MJS files pass `node --check`.
- Actual runner dry run was attempted. Codex startup failed in this managed environment with access denied under `C:\Users\harsh\.codex\tmp\arg0-windows`; no model session started and no repository files were changed by the dry run. Runner invocation/output are in ignored `logs/continue-development/`.
- MySQL TCP port 3307 accepts connections, but Docker API access is denied and dedicated test DB credentials/schema are not configured. Do not use development DB credentials for integration writes. Authentication integration and any live DB verification remain pending.
- Commit `8262192 feat: add auth, groups, and split foundation` was created locally after the authorized approval. No push or PR was attempted.
- Milestone 3 now has authenticated group creation/listing, membership-scoped member listing, and admin-only add-by-email using the existing schema and parameterized SQL. Group creation and member additions are transactional. Unit-level auth/ID validation tests were added; live group DB tests remain gated by isolated test DB configuration.
- Milestone 4 pure split engine supports equal, exact, and percentage (basis points) allocations with deterministic integer-paise rounding. Its unit tests pass.
- Milestone 5 now supports group-authorized expense listing, transactional expense/split creation, payer and participant membership validation, and soft deletion by creator/admin. Milestone 6 adds authorized per-member paid/owed/net balance summaries, all serialized as integer paise. DB-backed behavior still requires isolated test credentials.
- Milestone 7 adds a deterministic BigInt debt simplifier and an authorized group debt-plan endpoint. Tests assert paise conservation and reject unbalanced input.
- Milestone 8 adds pending settlement creation, recipient confirmation, payer/admin cancellation, transition locking, and pending amount reservation to prevent duplicate requests. Confirmed records adjust balance summaries and pending/confirmed records reduce the suggested debt plan.
- Milestone 9 has the authorized pending-settlement UPI URI intent endpoint with exact integer-paise to INR string formatting and payee UPI checks. The React UI renders the UPI intent as an on-device QR code; no QR service receives payment details.
- Milestone 10 adds a fixed hostel expense template catalog, exposed only to group members; expense creation validates and stores template keys.
- Milestone 11 records group, membership, expense, and settlement changes in the existing activity log within each write transaction, and adds a membership-authorized bounded activity feed.
- A security review found and fixed login timing behavior for unknown accounts with a valid-cost dummy bcrypt hash and mapped duplicate UPI IDs to a client conflict response.
- Milestone 12 now has a React/Vite application shell with registration/login, group creation and selection, member management, expense entry, balance/debt displays, settlement request/confirmation, UPI profile settings, and activity. React/React DOM/Vite were installed after explicit approval. `npm run build:web` passes; no browser-based E2E flow has run.
- Milestone 13 has responsive layouts and live API wiring; cross-browser and end-to-end checks remain pending because no browser automation is available in this environment.
- Milestone 16 includes responsive breakpoints, keyboard focus indicators, semantic labels, and reduced-motion styling, but has not had an accessibility audit.
- Milestone 15 review fixed unknown-user login timing behavior and duplicate UPI ID error handling. Vite initially surfaced a critical advisory; `npm audit fix` moved it to 8.4.4 and the full audit now reports zero vulnerabilities. Milestone 17 deployment guidance documents the JWT secret minimum and separated least-privilege database credentials. Production deployment remains untested.
- Latest verification: `npm run build:web` passed; `npm audit` reports 0 vulnerabilities; `npm test` reports 18 passed and 1 isolated-DB test skipped; `npm run check` and `git diff --check` passed.
- Milestone 18 API/README/deployment docs are refreshed, but demo materials remain pending.
- Milestones 1–2 still need final automated DB-backed duplicate/invalid-credential verification; a prior live API smoke check is recorded above. Milestone 14 comprehensive integration coverage and milestone 18 demo materials remain pending.
