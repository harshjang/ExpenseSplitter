# Current progress

Date: 2026-12-19
Branch: `feat/backend-foundation`
Last verified feature milestone: `f92cb17`
Closeout status: verified and committed locally (`de5b587`)

## Milestone A — regression stabilization (verified)

- Corrected duplicate-text selectors and resolved test-server disconnects by making the isolated runner use configurable API/web ports and ensuring the expense workflow uses that configured API URL.
- Final full isolated run passed: migrations 001–004; unit/API 22 passed with 3 DB-only skips; auth integration 6/6; finance integration 1/1; Playwright 13 active passes and 2 intentional skips.
- Browser counts: Chromium 5/5, Firefox 4/4, WebKit 4/4. The four-user Hostel Room 204 scenario intentionally runs in Chromium only and passed.
- The scenario verified pre-settlement balances Harsh +₹460, Aman +₹120, Rahul +₹30 and Priya −₹610. After the synthetic ₹460 Priya-to-Harsh payment was receiver-confirmed, balances were Harsh ₹0, Aman +₹120, Rahul +₹30 and Priya −₹150. No payment app or real payment was used.

## Milestone B — group invitations (verified)

- Committed as `1fdacca`. Migration 003 and integration/browser coverage verify SHA-256 hash-at-rest, 256-bit random tokens, expiration, revocation, administrator authorization, group scope, explicit acceptance and duplicate membership rejection.
- Unregistered users can register and then explicitly accept. Invitation screens include copy, QR and user-initiated WhatsApp sharing; the app does not access contacts or auto-send messages.

## Milestone C — account recovery (verified locally)

- Committed as `5b9a104`. Migration 004 stores only unique token hashes with expiry and used state. Requests return a generic response, use a shared five-per-15-minute rate limit, and invalidate earlier links transactionally. Password change is transactional, bcrypt-hashed and single-use.
- Isolated auth tests passed 6/6, including generic existing/nonexistent responses, hash-at-rest, successful reset, second-use rejection and old-password rejection. Login/register/recovery include password visibility and accessible password help.
- Development tests use an in-memory outbox. Production mail delivery is not implemented; a trusted email transport and `PASSWORD_RESET_BASE_URL` are deployment prerequisites. Do not claim production recovery is available.

## Milestone D — installable PWA (verified)

- Committed as `f92cb17`. Manifest and 192/512 SVG icons are included. The worker caches only explicit static icon/favicon GET requests; it bypasses APIs, pages, non-GET methods and all other paths. There are no offline financial writes.
- Browser coverage validates installation metadata, icons, worker control and absence of private API URLs in caches. Responsive overflow checks pass at 360, 390, 768, 1024 and 1440 CSS px.

## Milestone E — final release candidate (verified and committed locally)

- Latest full isolated verification passed after the password-reset accessibility fix: migrations 001–004, unit/API 22/0 with 3 DB-only skips, auth 6/6, finance 1/1, browser 13 active passes/2 intentional skips. Axe scans include login, registration, password reset, dashboard, profile and settlement QR; keyboard checks run in all three engines.
- Latest Chromium rerun passed 5/5 and captured Analytics and Activity screens. All actual screenshots are in `docs/screenshots/`, including invitation and both recovery screens.
- `npm test`: 22 pass, 0 fail, 3 DB-only skips. `npm run check`, explicit syntax checks, `git diff --check`, `npm run build:web`, and `npm audit --audit-level=low` pass; audit reported 0 vulnerabilities. `scripts/verify-runner-mocks.ps1` passed retry, timeout and no-progress cases when run with required process-tree permission.
- Existing development DB was inspected read-only and showed only migration 001. Additive migrations 002–004 were then applied to the existing healthy `expense-splitter-db`; migration 001 was skipped. Existing rows and named Docker volume were preserved; no test suite used the development DB and no test accounts were added in this session.
- The local app is running at `http://127.0.0.1:5173/`; API readiness through the Vite proxy returns database connected. Backend watch mode failed to spawn under the managed process sandbox, so the working local processes were started directly with Node/Vite. Startup commands are in `USER_GUIDE.md`.
- Final report, user guide, UX audit, requirements checklist, README and deployment notes reflect observed evidence and genuine external blockers. Final build/audit and diff checks are green. Closeout was committed as `de5b587`.

## Verified local commits

- `8731aa7` — product experience and feature upgrade baseline
- `f950d47` — regression evidence
- `1fdacca` — secure group invitations
- `5b9a104` — secure password recovery
- `f92cb17` — safe installable PWA
- `de5b587` — final documentation, screenshots and verification closeout

No commit has been pushed. No PR or external deployment was created.

## Remaining limits and external gates

- Production password-reset email transport is not implemented/configured. Production HTTPS ingress, provider CA identity, operational backup retention and deployment rollback are not tested here.
- Human screen-reader review, real-device touch/keyboard checks and user acceptance remain outstanding.
- Earliest checked-in product material mentions IIT-R/Channeli sign-in and exact minimum-transfer optimization. Current email/password and deterministic greedy debt simplification do not provide those; the latter is explicitly not advertised as globally minimal.
- The original 31-section prompt and reference demo video are absent from the repository, as detailed in `REQUIREMENTS-CHECKLIST.md`.
- Development DB schema migrations are additive; do not reset the DB or remove its Docker volume.
