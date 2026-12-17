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
| GET | `/api/groups/:groupId/expenses` | List active group expenses |
| POST | `/api/groups/:groupId/expenses` | Create an expense and its splits atomically |
| PATCH | `/api/groups/:groupId/expenses/:expenseId` | Replace expense details and splits atomically as creator/admin |
| GET | `/api/groups/:groupId/expense-templates` | List available hostel expense templates |
| GET | `/api/groups/:groupId/activity` | Read the latest group activity (limit 1–100) |
| DELETE | `/api/groups/:groupId/expenses/:expenseId` | Soft-delete as creator or group admin |
| GET | `/api/groups/:groupId/expenses/balances` | Read paid, owed, and net paise per member |
| GET | `/api/groups/:groupId/expenses/debt-plan` | Simplify current group expense balances into payments |
| GET | `/api/groups/:groupId/settlements` | List settlements for group members |
| POST | `/api/groups/:groupId/settlements` | Paying member creates a pending settlement request |
| GET | `/api/groups/:groupId/settlements/:settlementId/payment-intent` | Build a UPI URI for the pending settlement payer |
| PATCH | `/api/groups/:groupId/settlements/:settlementId/confirm` | Recipient confirms payment |
| PATCH | `/api/groups/:groupId/settlements/:settlementId/cancel` | Payer or admin cancels a pending request |

Registration and login accept JSON fields `name`, `email`, and `password` as applicable. Email is trimmed and lowercased; passwords require 10–72 UTF-8 bytes. Profile updates accept only `name` and `upiId`; send `null` to clear the UPI ID. Protected routes require `Authorization: Bearer <token>`. Authentication attempts are rate limited. Password hashes are never included in profile responses.

Group routes require a bearer token. Group creation accepts `name` and optional `description`. Adding a member accepts an existing account's `email`; only group admins can add members. A non-member receives the same `GROUP_NOT_FOUND` response as an unknown group to avoid disclosing group existence. Split calculations use integer paise; percentage weights use integer basis points totaling 10000.

Expense creation and editing accept `description`, `amountPaise` (integer or decimal integer string), `splitType` (`equal`, `exact`, or `percentage`), `participants` (`[{userId, weight}]` for exact paise or basis points), and optional `paidBy`. The payer and every participant must belong to the group. Expense and split rows are written in one transaction. Editing replaces all split rows atomically and records before/after data in activity history. Removal sets `deleted_at`; it never deletes financial rows. Balance summaries return integer paise as strings.

Expense creation may also include a `templateKey` from the group-authorized template catalog; its default description is used when `description` is omitted.

Settlement creation accepts `fromUser`, `toUser`, and `amountPaise`; the authenticated payer must be `fromUser`. The amount cannot exceed either member's open balance after existing pending requests. Only the recipient may confirm; the payer or a group admin may cancel. Confirmed settlements adjust net balances, while pending settlements reserve amounts in the suggested debt plan.
