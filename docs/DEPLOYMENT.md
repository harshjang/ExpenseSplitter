# Deployment

Deployment is not configured or performed. The current API can be started with `npm start` after setting the variables listed in `.env.example` and applying migrations using `npm run db:migrate`.

Set `JWT_SECRET` to at least 32 random bytes using the hosting provider's secret manager. Never use the placeholder from `.env.example` in a deployed environment. Configure `DB_*` with a dedicated least-privilege MySQL account, distinct from test credentials. UPI intents are user initiated; settlement confirmation is a member action and is not verified against a bank or payment provider.

For production, use a managed MySQL 8.4 service with encrypted transport, a least-privilege DB account, a strong secret stored outside source control, restrictive `CORS_ORIGIN`, TLS termination, and process supervision. Run migrations as a controlled release step. Configure health probes against `/api/health` and `/api/health/ready` respectively. Back up the database and test recovery before relying on production data.

No external service, deployment, or real payment flow has been configured or tested.
