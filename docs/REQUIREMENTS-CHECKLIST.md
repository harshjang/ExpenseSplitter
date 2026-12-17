# Requirements to evidence checklist

Date: 2026-12-17
Baseline preserved: `d69f83d`
Branch: `feat/backend-foundation`

The current README describes the implemented Express, MySQL, React product. The earliest accessible proposal (`5e5d4e2:README.md`) describes email/IIT-R or Channeli sign-in, groups, equal/exact/percentage splits, expense history, balances, settle-up, and settlements. An earlier delivery README also proposed a hosted demo and a two-minute demo video. No reference video or deployed demo is available in the repository. The original 31-section master prompt was not found in the checkout, so this checklist does not claim to cover unseen sections.

| Requirement | Status | Evidence and limit |
|---|---|---|
| Account registration/login, protected API, profile | Verified locally | Isolated auth integration: 5/5; actual localhost browser journey passed after pinning the local MySQL server public key; browser flow covers registration, sign-in, sign-out, and synthetic accounts. |
| First-time hostel user workflow and financial clarity | Verified in Chromium; cross-engine gate incomplete | Actual four-account browser walkthrough verified group setup, all split types, expected balances, settlement/UPI flow and confirmation. See `UX_AUDIT.md`; full Firefox/WebKit workflow checks timed out in this environment. |
| IIT-R/Channeli identity sign-in from earliest proposal | Missing | Current app uses email/password. No institutional identity provider or credentials are configured. |
| Groups, members, group-scoped authorization | Verified locally | Finance integration verifies out-of-group denial; browser journey creates groups and adds a synthetic member. |
| Equal, exact and percentage splits with paise arithmetic | Verified locally | Unit and isolated database cases cover deterministic allocation, remainder and zero shares. |
| Expense history, edit, delete, balances | Verified locally | Database integration covers transactions, soft deletion, rollback and zero-sum balances; browser journey exercises create/edit/remove. |
| Settlement requests, confirmation, cancellation, UPI intent/QR | Verified locally | Integration/browser coverage checks authorization and state transitions. QR/URI are previews; no payment is initiated. |
| Minimum-payment settle-up claim | Partial by design | Current implementation uses a deterministic greedy plan and explains that it does not guarantee a globally minimum number of transfers. It does not implement the exact small-group search described in an early proposal. |
| Templates and activity history | Verified locally | Isolated finance integration and browser journey exercise template and activity workflows. |
| Responsive layouts | Verified locally | Chromium, Firefox and WebKit; 390, 820 and 1440 px widths with no horizontal overflow. |
| Automated accessibility semantics and contrast | Verified for scanned states | Axe WCAG 2.1 A/AA scans pass on login, registration, dashboard and QR states. Keyboard tab traversal reaches email with visible focus in all three engines. Forms use labels; errors/status use live-region semantics. No human screen-reader session was performed. |
| MySQL migrations and integration isolation | Verified locally | Migration 001 plus auth and finance DB suites run in uniquely named disposable containers backed by tmpfs. Required integration tests pass; the two skips in unit-only mode are executed separately by the harness. |
| Backup/restore and local TLS | Verified on disposable instances | Two unpublished, network-isolated tmpfs MySQL 8.4 containers; dump restored and table/marker verified. Source instance negotiated CA-verified TLS. This does not establish a production provider handshake or application-host certificate identity. |
| Authentication security, financial integrity, SQL/authz | Verified within local suite | Source review and integration cover parameterized queries, authorization, rollback, concurrency, settlement transitions, integer paise, and generic credential failures. `npm audit` result recorded in progress/report. |
| Automation runner reliability | Verified with deterministic mocks | PowerShell 5.1 parse and read-only dry run; mocks verify bounded retry, timeout termination, two-session no-progress stop. Lock contention had previously passed. |
| Production config and deployment | Partially verified | Production guards require CA TLS, JWT secret, CORS origin and capped auth rate. Frontend build is local. No production API image, ingress, service, deployment or rollback rehearsal exists. |
| Synthetic demo and actual screenshots | Verified locally | `docs/DEMO.md` describes synthetic records; browser automation creates UUID accounts in tmpfs DB and captures actual Chromium screens in `docs/screenshots/`. No hosted demo or video exists. |
| Original reference demonstration | Not available | Earlier README contains a planned live-demo/video section, not a URL or media file. No comparison against a reference recording was possible. |
| External user testing and release | Not performed | No real users, real payments, hosting, push or PR. These require external access/authorization and are outside this local verification. |

## Remaining release gates

- Decide whether institutional sign-in and exact minimum-transfer optimization remain required product goals.
- Provide the original 31-section prompt or a reference demo if requirements beyond checked-in documents must be assessed.
- Configure and verify production hosting, HTTPS ingress, production database credentials/CA, backup retention and rollback procedure in the target environment.
- Perform a human screen-reader check and user acceptance review before claiming full accessibility or product acceptance.
- Record a demo video only after an authorized hosted or local demonstration environment is available.

No requirement is marked complete solely because its UI exists; evidence above is limited to observed local checks.
