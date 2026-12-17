# Requirements to evidence checklist

This records repository requirements and the final verification pass. The original 31-section prompt was not present in this checkout; this checklist uses checked-in requirements, AGENTS.md, the development plan, and the user’s explicit release criteria.

| Area | Requirement | Implementation | Evidence / status |
|---|---|---|---|
| Repository | Stay on feature branch; no push/PR; protect secrets and data | `feat/backend-foundation`; `.gitignore`; isolated test runner | Verified; no remote operations; ignored `.env` never read or committed |
| Auth | Register/login, normalized email, bcrypt, duplicate handling, JWT checks, rate limits, profile/logout | auth routes, service and middleware | Isolated auth integration pass; generic bad credentials, duplicate check, expired token; production rate limit capped at 10 |
| Groups | Create/list, add members, scope reads/writes to group membership | group routes | Integration assertions cover outsider access and unauthorized actions |
| Splits | Equal, exact, percentage with paise precision and deterministic remainder | split service | Unit cases pass; DB workflow covers each mode including zero allocations and remainder |
| Expenses | Create/list/edit/soft-delete; creator/admin authorization; transactions and activity | expense routes and React form | DB tests verify edit/remove, denied changes, transaction rollback when activity insertion fails |
| Balances | Confirmed payments only; zero-sum group ledger | expense routes | DB tests check zero sum before/after confirmation and unchanged balance for pending requests |
| Debt plan | Deterministic greedy simplification; reserve pending amounts | debt service/routes | Unit determinism and DB integration pass |
| Settlements | Pending, recipient-only confirm, payer/admin cancel, concurrency/state checks | settlement routes and UI | DB tests cover race (one succeeds, one conflicts), forbidden operations, confirm/cancel and duplicate transitions |
| UPI | Correct paise conversion, local QR; no automatic confirmation | intent route, React QR | Integration validates URI; all three browser engines render QR and manually confirm; no real payment |
| Templates/activity | Authorized catalog and activity within financial transactions | template/activity services and UI | DB workflow covers template creation, activity feed and rollback |
| Browser/UI | Registration/login, groups/members, all split types, edit/remove, balances, settle plan, QR, confirm, logout | React/Vite | Playwright: 6/6 passed across Chromium, Firefox, WebKit; complete journey in each; viewport checks; actual screenshot |
| Accessibility/responsiveness | Labels, keyboard focus, responsive behavior | semantic React labels/focus styles; breakpoints | Checks at 390, 820, 1440 px; no full screen-reader or contrast audit |
| Database | Isolated MySQL 8.4; never touch development DB | tmpfs-only Compose project with generated credentials and namespace guard | Migration and integration pass; disposable project removed; no dev volume mounted |
| Security | Parameterized SQL, authz, password handling, TLS, CORS, safe errors, dependencies | backend routes/config | Source review and tests; production requires CA-verified MySQL TLS; `npm audit` reports 0 vulnerabilities |
| Automation | PS 5.1, lock, timeouts, retries, progress/completion stops, read-only dry run, auto review | `scripts/continue-development.ps1` | Parser and real dry run passed; retry/timeout/lock branches reviewed, not fault-injected |
| Deployment | Build, env, HTTPS/CORS, DB, migrations/backups/rollback | Compose and deployment guide | Frontend production build and production config guard pass; no API image or external deploy |
| Demo/docs | Synthetic dataset, walkthrough, API/architecture, final evidence | `docs/DEMO.md`, API, architecture, final report | Screenshot captured from Chromium; no claims of feedback, production deploy or payment |

## Remaining release gates

- Compare this checklist with the original 31-section prompt if it contains requirements absent from this checkout.
- Full automated accessibility/contrast assessment, production provider TLS handshake, deployment, backup restore drill, and fault-injection of runner timeout/lock/retry remain unverified.
- Git changes remain local; do not push or open a PR.