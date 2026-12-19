# Deployment readiness

External deployment is not configured or authorized. The current repo produces the frontend bundle with `npm run build:web` and starts the API with `npm start`; it does not include a production API image, reverse-proxy image, or deployed service.

## Required production configuration

Set `NODE_ENV=production`, `PORT`, `DB_HOST`, `DB_PORT`, `DB_NAME`, `DB_USER`, `DB_PASSWORD`, `DB_SSL_CA`, `JWT_SECRET` (at least 32 random bytes), and restrictive `CORS_ORIGIN` in a secret manager/runtime config. The API refuses production startup without `DB_SSL_CA`; MySQL CA verification is enabled and cannot be disabled in that mode. Use a dedicated least-privilege database account, never the local Compose root account. Keep MySQL private to the application network and bind any developer-only host port to loopback. Terminate public HTTPS at a maintained reverse proxy or hosting ingress and forward requests only on a private network.

Password reset currently has no production mail transport. Before enabling it for users, implement and verify an authenticated email provider integration, set a trusted HTTPS `PASSWORD_RESET_BASE_URL`, and add provider credentials only through the deployment secret manager. `SMTP_URL` by itself does not enable delivery in this build. Development uses an in-memory outbox only for automated isolated integration tests.

## Build, migrate, and release

1. Build from a reviewed commit with the supported Node version: `npm ci`, `npm run check`, `npm test`, `npm run build:web`, `npm audit`. Run the isolated integration/browser workflow before packaging.
2. Back up the production database and verify that the backup is readable before migrations. Example: `mysqldump --single-transaction --routines --triggers DB_NAME > pre-release.sql`; store it encrypted with restricted access.
3. Apply pending numbered migrations once as a controlled release step using production DB TLS and a migration-capable account. Inspect the schema and migration ledger after errors; MySQL DDL may partially commit.
4. Deploy API and frontend artifacts behind HTTPS, configure health probes for `/api/health` and `/api/health/ready`, then verify registration/login and a synthetic group/expense.
5. For rollback, restore a verified backup only through an approved recovery plan. Prefer a new forward migration for code rollback compatibility; never reset or delete a live data volume.

Keep backups encrypted, restrict access, set retention, and test restore procedures in a separate environment. Do not expose credentials in logs, image layers, Compose files, or source control. UPI links and QR codes are intents only; the product never receives bank confirmation.
