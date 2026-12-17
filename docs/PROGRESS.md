# Current progress

Date: 2026-12-17
Branch: `feat/backend-foundation`

## Implemented and verified

- Backend foundation, numbered migration 001, authentication/profile APIs, group membership, integer-paise splits, expenses, balances, debt plan, settlements, UPI intent, templates, and activity history are implemented.
- Added transactional expense editing, returned split detail for history, equal/exact/percentage editor controls, template selection and soft removal. Zero-share members are accepted for exact and percentage allocations.
- React/Vite UI covers registration/login, groups/members, all split modes, expense edit/removal, balances, settle-up plans, cancellation/confirmation, UPI QR display, templates, activity and logout.
- Production configuration requires `DB_SSL_CA`, verifies the supplied MySQL CA, and caps the auth request limit at 10. Development Compose binds the DB host port to loopback for future container starts.
- `scripts/verify-isolated-db.ps1` creates a unique disposable MySQL 8.4 Compose project backed by tmpfs, with separate generated root/user/JWT credentials. It runs migrations, unit/API plus auth/domain integration tests and Playwright. The existing development DB and volume were not mounted, restarted, or changed.
- The automation runner is PowerShell 5.1 compatible, uses a non-shared lock, session timeout, bounded retries, worktree/progress fingerprint, completion marker and stop-after-no-progress behavior. Future workspace-write calls use Codex automatic review with workspace-write sandboxing; dry-run remains read-only.

## Latest evidence

- Isolated MySQL migration succeeded. Auth integration: 5/5. Finance integration passed authorization, splits, expense edit/delete, transactional rollback, balances, concurrent requests, confirmation/cancellation, UPI and activity checks with zero skipped integration cases.
- Playwright: 6/6 passed across Chromium, Firefox and WebKit. Full synthetic registration/login, group/member, expense, split, edit/remove, balance, settlement request/cancel/confirm and QR flow passed in all three engines. Viewports 390, 820 and 1440 px passed horizontal-overflow checks. Captured screenshot: `docs/screenshots/demo-dashboard.png`.
- Unit/API: 20 passed, 2 DB-only cases skipped in unit-only mode; both executed in the isolated integration run. `npm run check`, `npm run build:web`, `npm audit` (0 vulnerabilities), PowerShell parser checks and `git diff --check` passed.
- The actual bounded read-only Codex dry run completed and safely stopped. Runner lock contention was exercised successfully. A fake-Codex attempt to fault-inject retry/no-progress/timeout did not complete reliably; those branches remain code-reviewed rather than verified by fault injection.

## Remaining release gates

- Full screen-reader/contrast audit, production provider TLS handshake, production API image/deployment, and backup/restore drill remain unverified.
- Timeout/retry/no-progress fault-injection remains outstanding. The user-profile temporary directory ACL grants inherited full control to the current user; no ACL was broadened. The real dry-run completed without a profile ACL failure.
- The original 31-section master prompt was not present in the checked-out workspace. See `docs/REQUIREMENTS-CHECKLIST.md` and `docs/FINAL_REPORT.md` for evidence and limitations.
- No real payment, external deployment, push or PR was performed.