# ExpenseSplitter UX audit

**Date:** 2026-12-17  
**Application:** [http://localhost:5173](http://localhost:5173), Vite proxy to API port 5000  
**Database:** existing local MySQL 8.4 development volume; not reset  
**Participants:** Playwright-created synthetic accounts named Harsh, Aman, Rahul and Priya. This was an automated QA simulation, not human user research.

## Summary

The first-party hostel expense flow works on the actual development app. The browser run created four accounts, set up **Hostel Room 204**, created the prescribed equal/exact/percentage expenses, verified each balance in the UI, created a pending ₹460 Priya-to-Harsh settlement, displayed its UPI intent/QR, cancelled and re-requested it, then confirmed the synthetic settlement and checked the revised balances. No external payment app was opened and no payment was made.

No P0 or P1 defect remains from this run. Four P2 defects were corrected: session restoration briefly rendered the sign-in form, expense/settlement buttons permitted repeat submission while requests were pending, a resolved expense/UPI error could remain visible after correction, and the new display-name field initially failed Axe color contrast. The profile panel was extended to expose the already-supported display-name update alongside UPI management.

## Environment and readiness evidence

- `http://localhost:5173` served the actual Vite app; `frontend/vite.config.js` proxied `/api` to port 5000.
- `/api/health/ready` returned HTTP 200 with `database: connected`; the existing `expense-splitter-db` container was healthy on `127.0.0.1:3307`.
- `.env` points to a gitignored pinned MySQL server public key. Authentication uses MySQL's secure `caching_sha2_password` exchange; key retrieval over plaintext remains disabled.
- The only migration, `001_initial_schema`, was present in `schema_migrations`; `npm run db:migrate` skipped it. The schema contained `users`, `groups`, `group_members`, `expenses`, `splits`, `settlements`, `activity_log` and `schema_migrations`.
- Vite's proxy was verified by readiness through port 5173. Both `/favicon.ico` and `/favicon.svg` returned HTTP 200.

## Browser journeys and results

| Journey | Expected | Observed |
|---|---|---|
| Register Harsh, Aman, Rahul and Priya through the visible registration form | Four distinct authenticated accounts | Passed; UUID-suffixed synthetic emails avoid collisions. |
| Duplicate registration and bad password | Clear, generic validation/authentication message; no account duplication | Passed: duplicate-email and incorrect-password messages displayed. The configured IP throttle also correctly returned 429 after repeated test reruns. |
| Sign-out, sign-in, refresh and simulated expired token | Sign-out clears session; valid session survives refresh; expired session returns to sign-in | Passed. An invalid synthetic JWT was installed in session storage to simulate expiry, then the correct UI login restored the session. |
| Create group and add existing accounts | Group visible to members; only admin sees add-member control | Passed for **Hostel Room 204** and all four members. Non-admin member did not see the add-member field. Unauthenticated `/api/groups` returned 401. |
| Equal dinner, ₹1,200 | ₹300 share each, payer Harsh net +₹900 | Passed; actual expense history showed four ₹300 shares. |
| Exact groceries, ₹850 | Harsh ₹200, Aman ₹250, Rahul ₹150, Priya ₹250 | Passed. A ₹1 share mismatch displayed a useful validation error, created no row, and cleared after correction. |
| Percentage cab, ₹600 | Harsh 40%, Aman 30%, Rahul 20%, Priya 10% | Passed. A 99.99% total displayed validation feedback, created no row, and cleared after correction. |
| Combined balances before settlement | Harsh +₹460, Aman +₹120, Rahul +₹30, Priya −₹610 | Passed in the visible member list and financial screenshot. |
| Template, edit, remove and rounding | Template prefills description; edit persists; removal updates records; ₹1.01 remains conserved | Passed. Equal rounding allocated ₹0.26 to one member and ₹0.25 to each other member; temporary expense was removed after the check. |
| Slow expense submission and repeat click | In-progress action is visible/disabled and only one row is created | Passed with a 1.2-second delayed live API response and double click. Exactly one expense row appeared. |
| Priya requests ₹460 from Harsh | One pending request; no balance changes until recipient confirms | Passed with a delayed live request and double-click check. Only one pending request was created. |
| Missing UPI, UPI profile and QR/deep link | Explain missing payee UPI; after setup provide matching ₹460 intent and QR | Passed. The visible deep link contained the payee UPI ID, updated display name and ₹460 amount. It was not opened in a payment app. |
| Cancel and confirm synthetic settlement | Cancellation leaves balances unchanged; confirmation adjusts balances | Passed. After confirmation: Harsh ₹0, Aman +₹120, Rahul +₹30, Priya −₹150. Activity listed settlement created, cancelled and confirmed. |
| Responsive layout and accessibility scan | No horizontal overflow at phone/tablet/desktop widths; scanned screens have no Axe violations | Passed at 390, 820 and 1440 CSS pixels. Axe WCAG 2.1 A/AA passed on login and the populated dashboard. The amount field exposes `inputmode="decimal"`. |

### Actual screenshots

- [Login](screenshots/ux-login.png)
- [Empty workspace](screenshots/ux-empty-workspace.png)
- [Hostel Room 204 overview](screenshots/ux-group-overview.png)
- [Expected balances and expense history](screenshots/ux-financial-summary.png)
- [Pending ₹460 request and UPI QR](screenshots/ux-settlement-pending.png), [QR detail](screenshots/ux-settlement-qr.png)
- [Profile name and UPI settings](screenshots/ux-profile-details.png)
- [Confirmed settlement on mobile layout](screenshots/ux-mobile-dashboard.png)

These are Chromium captures of the actual local app using synthetic data. They are QA artifacts, not representations of human feedback.

## Findings and corrections

| Severity | Finding | Correction / status |
|---|---|---|
| P0, resolved before this QA run | Local registration/login returned 500 because secure mysql2 authentication could not obtain the MySQL 8 RSA public key. | Prior local fix pins the development container's public key through gitignored `.env` configuration. Readiness and actual registration/login now pass; no retrieval-insecure switch was enabled. |
| P2, fixed | During a refresh, the token existed but the profile was still loading; the UI could flash the sign-in form. | Added an accessible “Restoring your session…” state and clears it on both success and 401 expiry. Refresh and simulated expiry passed. |
| P2, fixed | Slow requests left Add expense and Request settle-up controls active, allowing accidental repeat financial submissions. | Added visible “Saving…”/“Sending…” states and disabled controls. Delayed double-click browser checks created one row/request each. |
| P2, fixed | Corrected split errors and failed UPI lookup could remain as stale banners after a successful retry. | Clear the old error when retrying expense submission or loading a payment intent. Invalid exact/percentage totals and missing UPI then successful retry passed. |
| P2, fixed | Profile API supported display-name updates, but the UI only exposed UPI ID. | Profile details now edit display name and UPI together. Browser check changed Harsh to Harsh R; the UPI intent used the current profile name. |
| P2, fixed | The newly exposed display-name label used `#879188` on white (3.26:1), below WCAG AA for normal text. | Darkened the label to `#59675d`; Axe passed on the profile-visible dashboard in the isolated browser suite. |
| P2, remaining | Auth lockout message says “try again later” without showing the 15-minute window; repeated attempts share a limit by client IP. | Current limit remains 10 attempts per IP per 15 minutes. A clearer retry-time message would help; rate limiting was not weakened. |
| P2, remaining | Small secondary text (member emails, activity timestamps and footer labels) is difficult to read at phone width; some secondary controls are below a 44 px touch target. | Screenshots show this at 390 px. Recommend increasing secondary text and touch targets in a focused visual pass. |
| P3, remaining | Activity labels such as `expense.created` are rendered as title-cased words without a person/amount summary. | Functional but terse; recommend clearer, contextual activity descriptions. |
| P3, remaining | The expense form and member balances share one long scrolling screen on mobile. | No overflow defect found; a jump link or collapsible sections could shorten navigation in larger groups. |

The previous auth failure was reproduced and diagnosed in the earlier local fix. This QA pass observed it resolved, rather than reproducing another HTTP 500. The development database now includes this run's synthetic accounts, group, expenses and settlement records, plus records from prior local QA. No existing data was reset or deleted.

## Feature inventory and priority

| Feature idea | Status | Product assessment |
|---|---|---|
| Group invitation link/QR | Missing; admins add existing users by email | **Essential missing** for low-friction onboarding. Add revocable, expiring, group-scoped invite tokens before sharing links. |
| WhatsApp invitations | Missing | **Optional future feature** after safe group invites exist; use explicit user action and avoid accessing contacts. |
| Password recovery | Missing | **Essential missing** before real-user rollout; needs a secure email delivery and token-expiry design. |
| Monthly spending analytics | Missing | **Recommended improvement** for hostel budgeting; aggregate by group/month without exposing other groups. |
| Expense categories | Missing; templates only provide suggested descriptions | **Recommended improvement** for filtering and analytics. |
| Payment reminders | Missing; settle-up requests are manual | **Recommended improvement** after notification preferences and consent are designed. |
| Recurring expenses | Missing | **Recommended improvement** for rent/internet, with explicit preview and cancel controls. |
| Receipt attachments | Missing | **Optional future feature**; adds storage, retention, malware scanning and privacy work. |
| Multiple payers | API supports a `paidBy` field; UI always records the signed-in user as payer | **Recommended improvement**: expose a payer selector for group members. |
| CSV export | Missing | **Recommended improvement** for personal reconciliation; must remain group-authorized. |
| Expense search and filters | Missing | **Recommended improvement** as history grows; start with description/date/member/category filters. |
| Installable PWA | Missing | **Optional future feature**; offline financial writes need careful conflict handling. |
| Onboarding walkthrough | Empty state includes three static steps; no interactive walkthrough | **Recommended improvement** for first-time users, keeping the current quick empty state. |
| Notification preferences | Missing | **Optional future feature**, needed before reminders or push notifications. |

Substantial features above are proposals only; no external service, privacy-sensitive integration, or schema expansion was added in this QA pass.

## Remaining test limits

- The isolated regression run completed migration plus auth 5/5 and finance 1/1 integrations. Its Chromium browser project passed 4/4 tests. Firefox's standard two workflows and keyboard check passed, but the extended four-user test exceeded 240 seconds at profile details. WebKit keyboard traversal passed against the real app; its existing shared-expense workflow hit a 60-second timeout waiting for the expense textbox, although the timeout snapshot showed that textbox rendered. The full three-engine browser gate remains incomplete and should be rerun in a stable browser environment.
- No human hostel student or screen-reader participant was recruited; this report is automated testing and code/UI inspection only.
- Mobile layout was checked at 390 px and the decimal keyboard hint was inspected; a physical Android/iOS keyboard and real-device touch behavior were not tested.
- Payment intents and QR were inspected locally only. No QR was scanned, no bank app launched and no money moved.
- Slow API responses were simulated for expense and settlement submissions. Slow network behavior on production infrastructure was not measured.
- MySQL readiness, migration state and secure public-key authentication were checked on the local development container. Production hosting and email recovery are not configured.
