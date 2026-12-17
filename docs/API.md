# API

Base URL: `http://localhost:5000`

All JSON errors use `{ "success": false, "error": { "code": "...", "message": "..." } }`.

| Method | Path | Purpose |
|---|---|---|
| GET | `/` | API identity and process status |
| GET | `/api/health` | Liveness (does not depend on MySQL) |
| GET | `/api/health/ready` | Readiness (checks MySQL; returns 503 when unavailable) |

Business routes are not implemented yet. Do not treat this as the final API contract; update this document alongside each route milestone.
