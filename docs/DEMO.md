# Synthetic demo walkthrough

This walkthrough uses only invented accounts and values. Do not add real card, bank, or payment credentials, and do not open a UPI link to make a payment. The QR and UPI URI are previews; settlement confirmation is manual.

## Start locally

1. Follow [local setup](../README.md#local-setup) with a local-only database and placeholder-free secrets.
2. Open the Vite page and register an invented account such as `demo-owner@example.test`. Choose a local password that is not used elsewhere.
3. Create a group called `Demo flatmates`. Register a second synthetic account in a separate browser profile, then add it by email from the owner account.
4. Set the receiver profile's UPI ID to a clearly synthetic value such as `receiver@example.test` only if the validation accepts your test identifier; otherwise use a reserved-looking sample like `receiver.demo@bank`. Do not use a real ID.

## Example activity

- Add `Shared breakfast`, ₹101.01, equal split.
- Add `Utility bill`, ₹100.00, exact amounts: ₹60.00 and ₹40.00.
- Add `Room supplies`, ₹99.99, percentage split: 25% and 75%.
- Choose a template and add a small synthetic expense. Edit one entry, then remove another and confirm it disappears from current balances.
- Review each member's net amount, the simplified settle-up plan, and activity feed.
- Sign in as the synthetic debtor, create a settlement request, and display the QR. Do not tap the UPI app link. Sign in as the recipient and confirm the synthetic request from the application.

## Repeatable automated demo

Run `scripts/verify-isolated-db.ps1` on Windows with Docker Desktop. The Playwright workflow generates fresh UUID-based accounts and a group in a tmpfs-only MySQL instance, then destroys only that ephemeral container when the test exits. The Chromium run captures the login, registration, populated dashboard, edit form and settlement QR screens in `docs/screenshots/`. The dashboard includes split examples, balances, settle-up, group activity and templates. No static credentials or development DB records are created. All screenshots are browser captures of the local app, not mockups.
