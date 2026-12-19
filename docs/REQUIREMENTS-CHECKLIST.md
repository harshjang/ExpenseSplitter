# Requirements to evidence checklist

Date: 2026-12-19
Product experience baseline preserved: `8731aa7`
Branch: `feat/backend-foundation`

Verified feature milestones are committed through `f92cb17`; this checklist records the final closeout evidence. Verification uses disposable tmpfs MySQL schemas and synthetic accounts. Existing development data and its Docker volume were preserved.

The current README describes the implemented Express, MySQL, React product. The earliest accessible proposal (`5e5d4e2:README.md`) describes email/IIT-R or Channeli sign-in, groups, equal/exact/percentage splits, expense history, balances, settle-up, and settlements. An earlier delivery README also proposed a hosted demo and a two-minute demo video. No reference video or deployed demo is available in the repository. The original 31-section master prompt was not found in the checkout, so this checklist does not claim to cover unseen sections.

| Requirement | Status | Evidence and limit |
|---|---|---|
| Account registration/login, protected API, profile | Verified locally | Isolated auth 6/6; recovery verifies hashed, expiring, single-use tokens, generic request responses and old/new password behavior. Production mail transport remains a deployment prerequisite. |
| First-time hostel user workflow and financial clarity | Verified in Chromium | Four-account Hostel Room 204 browser walkthrough passed with expected balances and synthetic settlement. Cross-engine shared-expense/auth/PWA checks pass; hostel suite is intentionally Chromium-only. |
| IIT-R/Channeli identity sign-in from earliest proposal | Missing | Current app uses email/password. No institutional identity provider or credentials are configured. |
| Groups, members, group-scoped authorization | Verified locally | Finance integration verifies out-of-group denial; browser journey creates groups and adds a synthetic member. |
| Equal, exact and percentage splits with paise arithmetic | Verified locally | Unit and isolated database cases cover deterministic allocation, remainder and zero shares. |
| Expense history, edit, delete, balances | Verified locally | Database integration covers transactions, soft deletion, rollback and zero-sum balances; browser journey exercises create/edit/remove. |
| Settlement requests, confirmation, cancellation, UPI intent/QR | Verified locally | Integration/browser coverage checks authorization and state transitions. QR/URI are previews; no payment is initiated. |
| Minimum-payment settle-up claim | Partial by design | Current implementation uses a deterministic greedy plan and explains that it does not guarantee a globally minimum number of transfers. It does not implement the exact small-group search described in an early proposal. |
| Templates and activity history | Verified locally | Isolated finance integration and browser journey exercise template and activity workflows. |
| Responsive layouts | Verified locally | Chromium, Firefox and WebKit no-overflow checks at 360, 390, 768, 1024 and 1440 px. Physical-device keyboard/touch testing remains unperformed. |
| Automated accessibility semantics and contrast | Verified for scanned states | Axe WCAG 2.1 A/AA passes login, registration, password reset, dashboard, profile and settlement QR screens. Keyboard focus checks pass across three engines. No human screen-reader session was performed. |
| MySQL migrations and integration isolation | Verified locally | Migrations 001–004, auth 6/6 and finance 1/1 run against a uniquely named disposable tmpfs database. Unit/API has 3 DB-only skips that are covered by those integration runs. |
| Backup/restore and local TLS | Verified on disposable instances | Two unpublished, network-isolated tmpfs MySQL 8.4 containers; dump restored and table/marker verified. Source instance negotiated CA-verified TLS. This does not establish a production provider handshake or application-host certificate identity. |
| Authentication security, financial integrity, SQL/authz | Verified within local suite | Source review/integration cover group authorization, parameterized queries, transaction rollback, duplicate settlement rejection, receiver-only confirmation, integer paise and generic credentials/recovery responses. `npm audit --audit-level=low` reports zero vulnerabilities. |
| Automation runner reliability | Verified with deterministic mocks | PowerShell 5.1 parse and read-only dry run; mocks verify bounded retry, timeout termination, two-session no-progress stop. Lock contention had previously passed. |
| Production config and deployment | Partially verified | Production guards require CA TLS, JWT secret, CORS origin and capped auth rate. Frontend build is local. No production API image, ingress, service, deployment or rollback rehearsal exists. |
| UX/navigation, group-separated overview, settlement states, activity | Verified locally | Three-engine browser coverage and actual captures document personal/group navigation, pending/confirmed settlements, contextual activity, profile/settings and group invitation flows. |
| Expense management, analytics and CSV | Verified locally | Integration covers payer/participant authorization, category/date/notes validation, group-only analytics/export. Browser flow exercises equal/exact/percentage splits and expense CRUD/filtering. All amounts remain integer paise. |
| Group invitations and sharing | Verified locally | Finance integration covers admin authorization, random token hash-at-rest, scope, expiry, revocation, explicit acceptance and duplicate membership. Browser flow covers unregistered registration/acceptance, QR, copy and explicit WhatsApp link. |
| Installable PWA and offline safety | Verified locally | Manifest/icons and worker behavior tested in all three engines. Worker caches only allowlisted static icons/favicon; no API/navigation caching or offline financial writes. |
| Local user account recovery | Verified in isolated integration and browser suites | Tokens are random, hashed at rest, expiring and single-use; a shared rate limit and generic response reduce abuse/account discovery. The in-memory development outbox is test-only. Production transport is not implemented. |
| Synthetic demo and actual screenshots | Verified locally | Browser automation captures overview, expense edit/history, analytics, activity, settlement, invitations, recovery and reset screens in `docs/screenshots/`. No hosted demo or video exists. |
| Original reference demonstration | Not available | Earlier README contains a planned live-demo/video section, not a URL or media file. No comparison against a reference recording was possible. |
| External user testing and release | Not performed | No real users, real payments, hosting, push or PR. These require external access/authorization and are outside this local verification. |

## Remaining release gates

- Decide whether institutional sign-in and exact minimum-transfer optimization remain required product goals.
- Provide the original 31-section prompt or a reference demo if requirements beyond checked-in documents must be assessed.
- Implement/configure a trusted production password-reset mail transport and `PASSWORD_RESET_BASE_URL`.
- Configure and verify production hosting, HTTPS ingress, production database credentials/CA, backup retention and rollback procedure in the target environment.
- Perform a human screen-reader check and user acceptance review before claiming full accessibility or product acceptance.
- Record a demo video only after an authorized hosted or local demonstration environment is available.

No requirement is marked complete solely because its UI exists; evidence above is limited to observed local checks.
