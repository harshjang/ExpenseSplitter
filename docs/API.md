# API

Base URL: `http://localhost:5000`

All JSON errors use `{ "success": false, "error": { "code": "...", "message": "..." } }`.

| Method | Path | Purpose |
|---|---|---|
| GET | `/` | API identity and process status |
| GET | `/api/health` | Liveness (does not depend on MySQL) |
| GET | `/api/health/ready` | Readiness (checks MySQL; returns 503 when unavailable) |
| POST | `/api/auth/register` | Register and receive a one hour bearer token |
| POST | `/api/auth/login` | Authenticate with email and password |
| POST | `/api/auth/logout` | Stateless logout; client discards the token |
| GET | `/api/auth/me` | Read the authenticated profile |
| PATCH | `/api/auth/me` | Update `name` and/or `upiId` |
| POST | `/api/groups` | Create a group; creator becomes admin |
| GET | `/api/groups` | List groups where the caller is a member |
| GET | `/api/groups/:groupId/members` | List members after membership check |
| POST | `/api/groups/:groupId/members` | Admin adds an existing user by email |

Registration and login accept JSON fields `name`, `email`, and `password` as applicable. Email is trimmed and lowercased; passwords require 10–72 UTF-8 bytes. Profile updates accept only `name` and `upiId`; send `null` to clear the UPI ID. Protected routes require `Authorization: Bearer <token>`. Authentication attempts are rate limited. Password hashes are never included in profile responses.

Group routes require a bearer token. Group creation accepts `name` and optional `description`. Adding a member accepts an existing account's `email`; only group admins can add members. A non-member receives the same `GROUP_NOT_FOUND` response as an unknown group to avoid disclosing group existence. Split calculations use integer paise; percentage weights use integer basis points totaling 10000.
