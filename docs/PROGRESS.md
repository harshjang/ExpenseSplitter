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
