# Architecture

## Current observed state
The repository currently has an Express 5 API skeleton, a MySQL 8.4 Docker Compose service, a single initial schema migration, and health route. React/Vite source is absent despite the README naming React. The API has no account, group or expense routes yet.

## Intended shape
- `backend/src/config`: validated environment configuration, pooled MySQL access and migrations.
- `backend/src/routes`: REST route modules, with authentication and group authorization at service boundaries.
- `backend/src/services`: pure financial calculation and domain services.
- `backend/src/middleware`: authentication, validation and centralized error handling.
- `frontend`: React/Vite single-page application consuming `/api`.
- `backend/database/migrations`: append-only SQL migrations. MySQL DDL auto-commits; migration recovery must account for partial DDL and never assume a transaction rolled it back.

## Decisions
- Money is integer paise throughout storage and calculations.
- Environment variables are validated once at process startup; importing a module does not load dotenv repeatedly.
- Readiness checks the database; liveness reports process health independently.
- API errors use a stable `{ success: false, error: { code, message } }` shape and do not expose internals.
