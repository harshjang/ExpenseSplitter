# ExpenseSplitter

A hostel-oriented shared expense application for roommates, students, trips, mess groups and college clubs. The API now supports authentication, profiles, groups, member management, integer-paise expense splits, balances, debt plans, settlement requests and group activity. The React/Vite frontend provides registration, group/member management, all three split modes, expense editing/removal, balances, settle-up, local UPI QR display, templates and activity history.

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
5. Start the API with `npm run dev`.
6. In another terminal, start the frontend with `npm run dev:web` (Vite proxies `/api` to the local backend).
7. Check liveness at `http://localhost:5000/api/health` and readiness at `http://localhost:5000/api/health/ready`.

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

Release evidence, requirement coverage and verified Chromium screenshots are in [the final report](docs/FINAL_REPORT.md), [requirements checklist](docs/REQUIREMENTS-CHECKLIST.md), [release checklist and draft PR text](docs/RELEASE_CANDIDATE.md), and [screenshots](docs/screenshots/).

## Financial and payment rules

Amounts are stored as integer paise; split shares must equal the expense total. Deterministic rounding, balance, and settle-up rules are specified in [requirements](docs/REQUIREMENTS.md). Settlement requests can produce a UPI payment URI and an on-device QR code. Receiver confirmation remains manual; opening a UPI application is not evidence of payment.

## Status

This project is under active development. Implemented features and verified test results are tracked in [progress](docs/PROGRESS.md). No deployment, real payment, user study or production readiness is claimed. Cross-browser UI and API integration checks run against disposable synthetic accounts and an ephemeral MySQL test database.
