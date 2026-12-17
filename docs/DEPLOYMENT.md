# Deployment

Deployment is not configured or performed. The current API can be started with `npm start` after setting the variables listed in `.env.example` and applying migrations using `npm run db:migrate`.

For production, use a managed MySQL 8.4 service with encrypted transport, a least-privilege DB account, a strong secret stored outside source control, restrictive `CORS_ORIGIN`, TLS termination, and process supervision. Run migrations as a controlled release step. Configure health probes against `/api/health` and `/api/health/ready` respectively. Back up the database and test recovery before relying on production data.

No external service, deployment, or real payment flow has been configured or tested.
