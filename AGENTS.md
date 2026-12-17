# Repository instructions

- Keep changes on `feat/backend-foundation`; never push or open a PR from this workspace.
- Read `docs/PROGRESS.md` before continuing an implementation session.
- Never commit `.env`, credentials, or local database data. `.env.example` may contain placeholders only.
- Preserve existing data and applied migrations. Add a new numbered SQL migration for every schema change.
- Monetary values are integer paise; do not use floating point for allocations or balances.
- Enforce authorization for every group scoped read and write. Use parameterized SQL and transactions for financial state changes.
- Use built-in Node test tooling or project dependencies already present; run tests relevant to each change and report any environmental blockers accurately.
- For DB and browser integration, use `scripts/verify-isolated-db.ps1`; it provisions its own tmpfs-only schema. Never point integration tools at the development schema or volume.
- Production startup requires a trusted MySQL CA file in `DB_SSL_CA`; use HTTPS termination and keep the database on a private network.
- Keep `docs/PROGRESS.md`, `docs/REQUIREMENTS-CHECKLIST.md`, and `docs/FINAL_REPORT.md` aligned with observed test evidence. Do not claim completion when required gates remain unverified.