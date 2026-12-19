# ExpenseSplitter user guide

**Local application:** [http://127.0.0.1:5173](http://127.0.0.1:5173)
**API readiness:** [http://127.0.0.1:5173/api/health/ready](http://127.0.0.1:5173/api/health/ready)

This guide describes the local development application. Its database contains synthetic QA accounts and transactions from browser walkthroughs. Do not use real payment details or expect this local data to represent production.

## Start the application

From PowerShell in `D:\Projects\ExpenseSplitter`:

1. Start Docker Desktop and check whether the existing MySQL container is running:

   ```powershell
   docker ps --filter name=expense-splitter-db
   ```

2. If it is stopped, start the existing database service without removing its volume:

   ```powershell
   docker compose up -d db
   ```

   Never run `docker compose down -v` for this application; `-v` removes the database volume.

3. Confirm `.env` exists locally. If the pinned local server key is missing, retrieve the public key directly from the running trusted container:

   ```powershell
   New-Item -ItemType Directory -Force backend/database/local | Out-Null
   docker exec expense-splitter-db cat /var/lib/mysql/public_key.pem | Set-Content -Encoding ascii backend/database/local/server-public-key.pem
   ```

   Set the local `.env` entry `DB_SERVER_PUBLIC_KEY=backend/database/local/server-public-key.pem`. Keep `.env` and `backend/database/local/` out of commits. This pins the container's key; do not enable insecure key retrieval.
4. Apply only unapplied migrations (applied versions are skipped):

   ```powershell
   npm run db:migrate
   ```

5. In one terminal, start the API:

   ```powershell
   node backend/src/server.js
   ```

6. In another terminal, start Vite:

   ```powershell
   node node_modules/vite/bin/vite.js --config frontend/vite.config.js --host 127.0.0.1 --port 5173 --strictPort --bypass-lock
   ```

7. Open [http://127.0.0.1:5173](http://127.0.0.1:5173). Confirm the database is connected at [the readiness endpoint](http://127.0.0.1:5173/api/health/ready). Keep both terminal processes running. `npm run dev` and `npm run dev:web` are also available in a normal interactive development shell.

7. Open [http://localhost:5173](http://localhost:5173). The readiness URL should report `"database":"connected"`. Vite forwards `/api` requests to the API on port 5000.

If these ports are already in use, first open the URLs above and check readiness. Do not start duplicate servers or reset the database to fix a port conflict.

## Register and sign in

1. Open the app and choose **Create an account**.
2. Enter your name, email and a password of at least 10 characters, then submit.
3. Registration signs you in. To return later, sign in with the same email and password.
4. **Sign out** discards the browser session token. On refresh, a valid session is restored; an expired or invalid token returns to sign in.

The local auth service limits attempts to 10 per client IP in a 15-minute window. If you see “Too many authentication attempts,” wait for the window to expire. Repeated browser retries can consume this limit for other users behind the same local proxy.

![Sign-in screen](screenshots/ux-login.png)

## Create a group and add people

1. While signed in, enter a group name under **New group**, such as “Hostel Room 204,” and optionally add a short description.
2. Register each member first. A group admin can then use **Bring someone in** to add that member by their account email.
3. Group members can see group expenses, balances, activity and settlements. A user outside a group receives no group data; the app requires a signed-in member for group routes.
4. The creator is the group admin. Members can add expenses, but only the creator/admin can add members and only an expense creator or admin can edit/remove an expense.

Group admins can create a seven-day invitation link in the People panel. Share it with **Copy link**, scan its QR code, or choose **Share on WhatsApp** to open WhatsApp with a prefilled message. WhatsApp does not access contacts or send automatically. A link expires after seven days unless revoked sooner. Invitees must sign in or register, then explicitly choose **Accept invitation**. Existing members cannot join twice.

![Empty workspace](screenshots/ux-empty-workspace.png)

![Group overview](screenshots/ux-group-overview.png)

## Add an expense

Complete **What was it?**, **Amount (INR)**, choose a split and submit **Add expense**. Amounts accept rupees and up to two decimal places; internally the app stores whole paise.

- **Equal split:** choose **Equal split**. Remaining paise are assigned deterministically so the shares still add up exactly to the total.
- **Exact amounts:** choose **Exact amounts**, then enter each participant’s share in rupees. The shares must add up to the expense amount.
- **Percentages:** choose **Percentages**, then enter each participant’s share. Percentages must total exactly 100.00%; any paise rounding remainder is allocated deterministically.
- **Quick template:** choose a template such as Groceries, Mess or Transport. It fills a suggested description; enter the amount and check the split before submitting.

The person signed in when the expense is added is the payer. Expense history displays the description, payer, split and shares. Use **Edit** to correct an expense. **Remove** opens a confirmation dialog and removes the expense from balances while preserving its audit record.

![Financial summary](screenshots/ux-financial-summary.png)

## Read balances and Settle-Up

Each member’s balance is net paid minus their share, plus/minus confirmed settlements:

- A positive balance means that person should receive money.
- A negative balance means that person owes money.
- The group totals should net to zero.

**Settle up** proposes payments from people who owe to people who should receive money. This is a deterministic greedy plan; it is not guaranteed to use the globally fewest transfers.

For the tested scenario, before settlement the balances are Harsh +₹460.00, Aman +₹120.00, Rahul +₹30.00 and Priya −₹610.00. The plan includes Priya paying Harsh ₹460.00.

## UPI and settlement walkthrough

1. Open **Profile and UPI details**, update your display name and/or UPI ID, and choose **Save**. UPI IDs must use the `name@bank` form.
2. The person who owes money chooses **Request settle-up** on the suggested payment. That creates a **pending request**; it does not initiate or record a real payment.
3. If the recipient has not added a UPI ID, the app explains what is missing. Add it in profile details and retry **Show payment QR**.
4. The payer can inspect the QR code or open the `upi://pay` deep link in a compatible payment app. Review the details in that app. The link is only a payment intent; this local guide and application do not initiate payments for you.
5. After the real-world payment is completed outside the app, the recipient may choose **Confirm**. Confirmation changes the recorded balance. The payer can cancel a pending request before confirmation.

Never mark a payment confirmed unless it was actually received. QA walkthroughs use synthetic records only and never execute a real payment.

![Pending settlement](screenshots/ux-settlement-pending.png)

![UPI QR preview](screenshots/ux-settlement-qr.png)

## Profile, activity and navigation

- **Profile and UPI details:** use **Profile & settings** in the section navigation to edit the display name and UPI ID. Leave the UPI ID blank to clear it.
- **Personal overview:** see owed and receivable totals and pending settlements across your groups. The group list shows each balance separately; amounts are not netted between groups.
- **Activity:** contextual entries show the actor, action and amount when available.
- **Navigation:** use the app section navigation or group cards to move around. On phones the section navigation stays at the bottom. Use the prominent **Add expense** action to jump to the form.
- Expense history supports text search and group-authorized CSV export. Categories, date and optional notes are saved with an expense. Analytics are group-specific and exclude settlement transfers.
- On narrower screens, the layout reflows; the amount field requests a decimal keyboard on compatible mobile browsers.

![Mobile dashboard](screenshots/ux-mobile-dashboard.png)

## Group invitations

1. A group administrator opens the group’s invitation panel and chooses **Create invitation** with an expiry.
2. Copy the link or show its QR code. The **Share with WhatsApp** control opens a prefilled message only after you choose it; the app does not read contacts or send messages automatically.
3. The invited person opens the link, signs in or registers, then chooses **Accept invitation**. Registration alone does not join the group.
4. Administrators can revoke an invitation. Expired or revoked links stop working, and existing group members cannot join a second time.

## Password recovery and installing the app

- On the sign-in screen choose **Forgot password?** and enter your email. The response is the same whether the account exists. A reset link expires after 30 minutes and can be used once; recovery requests are rate-limited.
- Local development sends reset messages to an in-memory test outbox used by the isolated integration test. No email inbox viewer or external email service is exposed by the app. Production must configure a trusted mail transport and `PASSWORD_RESET_BASE_URL` before enabling password recovery.
- ExpenseSplitter can be installed from a browser that supports web app installation. The service worker caches only the app’s static icons and favicon. Financial API responses, pages and writes are not cached or available offline.

## Troubleshooting and FAQ

**The page opens, but registration/login returns an error.** Check [readiness](http://localhost:5173/api/health/ready). If MySQL is disconnected, verify Docker Desktop and port 3307, then start the existing `db` service. The backend needs the trusted local MySQL public key configured in `.env`; do not enable `allowPublicKeyRetrieval` to bypass key verification.

**Readiness is healthy but the group request is unauthorized.** Sign in again. Group routes require a valid bearer token and active group membership.

**I cannot add someone by email.** The person needs an account first; use the exact registered email. Only group admins can add members.

**Exact split is rejected.** Check that every share is a nonnegative amount and that the sum equals the total to the paisa.

**Percentage split is rejected.** Check that all shares total exactly 100.00%.

**The expense button says “Saving…” or settlement says “Sending…”.** Wait for the request to finish. The buttons disable during a save to prevent accidental duplicate financial records.

**The UPI QR is unavailable.** The receiving member must add a valid UPI ID. The pending request can still be cancelled.

**I did not receive a password reset email.** In local development, the message is available only to the isolated recovery integration test’s in-memory outbox. Production mail delivery requires deployment configuration; the app deliberately returns a generic response to avoid exposing whether an email is registered.

**An invitation link does not work.** It may have expired or been revoked. Ask a group administrator for a new link. Existing members cannot accept the same group invite twice.

![Profile details](screenshots/ux-profile-details.png)

![Group invitation QR and sharing](screenshots/ux-group-invitation.png)

![Password recovery request](screenshots/password-recovery-request.png)

![Set a new password](screenshots/password-reset.png)

![Group analytics](screenshots/ux-analytics.png)

![Group activity](screenshots/ux-activity.png)

