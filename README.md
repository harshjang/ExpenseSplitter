# ExpenseSplitter

A hostel-oriented shared expense application for roommates, students, trips, mess groups and college clubs. Users will be able to track shared expenses, balances and manual settle-up plans. The repository currently contains the initial API foundation; account, group, expense and frontend features are still in progress.

## Stack

- Backend: Node.js, Express 5, MySQL 8.4, mysql2
- Frontend: planned React and Vite (not present yet)
- Financial amounts: integer paise

## Prerequisites

- Node.js 24 or a compatible current LTS release
- npm
- Docker Desktop with MySQL 8.4 support, or a compatible local MySQL instance

## Local setup

1. Install dependencies: `npm install`.
2. Copy `.env.example` to `.env` and set local-only MySQL passwords. Never commit `.env`.
3. Start the database with `docker compose up -d db`.
4. Apply schema migrations with `npm run db:migrate`.
5. Start the API with `npm run dev`.
6. Check liveness at `http://localhost:5000/api/health` and readiness at `http://localhost:5000/api/health/ready`.

Docker Compose publishes MySQL on host port 3307. Backend settings and defaults are described by `.env.example`.

## Commands

- `npm run dev` — watch-mode API
- `npm start` — API process
- `npm run db:migrate` — apply pending SQL migrations
- `npm test` — current automated tests
- `npm run check` — JavaScript syntax checks

See [API](docs/API.md), [testing](docs/TESTING.md), and [deployment](docs/DEPLOYMENT.md).

## Financial and payment rules

Amounts will be stored as integer paise; split shares must equal the expense total. Deterministic rounding, balance, and settle-up rules are specified in [requirements](docs/REQUIREMENTS.md). UPI is planned as a user initiated payment intent with manual receiver confirmation; opening a UPI application is not evidence of payment.

## Status

This project is under active development. Implemented features and verified test results are tracked in [progress](docs/PROGRESS.md). No deployment, real payment, user study or demo recording is claimed.
