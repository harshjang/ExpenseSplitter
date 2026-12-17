# Requirements and acceptance criteria

ExpenseSplitter is a hostel-oriented shared expense application for roommates, students, trips, mess groups, and clubs. The README is the product source of truth.

## Core acceptance criteria
- Secure accounts, profiles and authorization.
- Groups with safe membership management and historical financial integrity.
- Expenses with equal, exact and percentage splits, stored in integer paise. Shares sum exactly to the expense total; paise remainders are allocated deterministically by ascending user ID.
- Expense history, edits and soft deletion; deleted expenses do not affect balances.
- Net balances include confirmed settlements only and sum to zero per group.
- Deterministic greedy settle-up and honest explanation that it does not guarantee a globally minimum transfer count.
- Pending settlement recording and receiver-only confirmation; opening a UPI intent is never proof of payment.
- Optional UPI links and QR, templates, and group activity history.
- Responsive accessible React UI connected to the real API.

## Quality criteria
- MySQL 8.4, versioned additive migrations, parameterized queries, transactional financial changes, security middleware, safe errors/logging.
- Automated unit/API/browser tests where practical; no test may clear the development database.
- Accurate local setup, deployment, testing and limitations documentation.

See `docs/PROGRESS.md` for observed implementation status.
