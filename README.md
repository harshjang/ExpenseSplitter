# ExpenseSplitter

A hostel-oriented shared expense application for roommates, students, trips, mess groups and college clubs. The React/Vite application includes personal and group overviews, expense management with equal/exact/percentage splits, analytics, authorized CSV export, settlement history, secure group invitations and password recovery. It preserves integer-paise arithmetic and receiver-only manual settlement confirmation. An installable PWA shell caches only static icons; financial data is never cached or written offline.

## Stack

- Backend: Node.js, Express 5, MySQL 8.4, mysql2
- Frontend: React 19 and Vite 8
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
5. Start the API in one terminal with `node backend/src/server.js`.
6. In another terminal, start Vite with `node node_modules/vite/bin/vite.js --config frontend/vite.config.js --host 127.0.0.1 --port 5173 --strictPort --bypass-lock` (Vite proxies `/api` to the local backend).
7. Open the application at `http://127.0.0.1:5173`; check readiness at `http://127.0.0.1:5173/api/health/ready`.

Docker Compose publishes MySQL on host port 3307. Backend settings and defaults are described by `.env.example`.

## Commands

- `npm run dev` — watch-mode API
- `npm start` — API process
- `npm run db:migrate` — apply pending SQL migrations
- `npm test` — current automated tests
- `npm run check` — JavaScript syntax checks
- `npm run dev:web` — Vite development server
- `npm run build:web` — production frontend build

See [API](docs/API.md), [testing](docs/TESTING.md), [deployment](docs/DEPLOYMENT.md), and the [synthetic demo walkthrough](docs/DEMO.md).

The local password-recovery test mailer is in-memory and available only to the isolated integration tests. Production recovery remains disabled until a trusted email transport is implemented and configured with `PASSWORD_RESET_BASE_URL`; this is a deployment prerequisite.

Release evidence, requirement coverage and verified Chromium screenshots are in [the final report](docs/FINAL_REPORT.md), [requirements checklist](docs/REQUIREMENTS-CHECKLIST.md), [release checklist and draft PR text](docs/RELEASE_CANDIDATE.md), and [screenshots](docs/screenshots/).

## Financial and payment rules

Amounts are stored as integer paise; split shares must equal the expense total. Deterministic rounding, balance, and settle-up rules are specified in [requirements](docs/REQUIREMENTS.md). Settlement requests can produce a UPI payment URI and an on-device QR code. Receiver confirmation remains manual; opening a UPI application is not evidence of payment.

## Status

This project is under active development. Implemented features and verified test results are tracked in [progress](docs/PROGRESS.md). No deployment, real payment, user study or production readiness is claimed. Cross-browser UI and API integration checks run against disposable synthetic accounts and an ephemeral MySQL test database.
