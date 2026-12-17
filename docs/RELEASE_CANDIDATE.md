# Release candidate checklist

## Local verification

- [x] Preserve baseline `d69f83d`; changes stay on `feat/backend-foundation`.
- [x] Run database migrations and required authentication/finance integration tests using a disposable tmpfs MySQL instance.
- [x] Run Chromium, Firefox and WebKit registration-to-settlement workflows and responsive viewport checks.
- [x] Run axe WCAG 2.1 A/AA scans on authentication, dashboard and payment QR states; verify keyboard focus in all three engines.
- [x] Verify retry, timeout and no-progress stops with deterministic mock Codex processes.
- [x] Run a backup/restore drill and CA-verified TLS handshake between disposable MySQL instances.
- [x] Capture real app screenshots for the release evidence set.
- [x] Run `npm test`, `npm run check`, `npm run build:web`, `npm audit`, PowerShell parser checks and `git diff --check` on the final worktree.
- [x] Review actual screenshots and final worktree diff; commit verified changes locally after final review.

## External release gates

- [ ] Decide on institutional sign-in and exact minimum-transfer optimization requirements.
- [ ] Supply the original 31-section prompt or reference demo if they add acceptance criteria.
- [ ] Configure production hosting, HTTPS ingress, database secrets/CA, backup retention and a target-environment rollback rehearsal.
- [ ] Perform human screen-reader and user acceptance reviews.
- [ ] Record and publish a demo video only after an authorized environment is available.
- [ ] Keep deployment, push and PR creation outside this local RC task.

## Draft pull request (not created)

**Title:** Harden ExpenseSplitter release checks and accessibility

**Description:**

```markdown
## Summary
- Improve WCAG contrast and accessible labeling across authentication, dashboard, and settlement QR screens.
- Add automated axe and cross-browser keyboard checks, with actual screenshots captured from synthetic browser workflows.
- Make the continuation runner collect Windows child exit codes reliably and add deterministic retry, timeout, and no-progress fault injection.
- Add an isolated MySQL backup/restore and CA-verified TLS drill.
- Document repository requirement coverage, evidence, limitations, and release gates.

## Verification
- `scripts/verify-isolated-db.ps1` — isolated migrations, database integration, and Chromium/Firefox/WebKit workflows.
- `scripts/verify-runner-mocks.ps1` — bounded retry, timeout and no-progress checks.
- `node scripts/verify-backup-restore.mjs` — tmpfs-only MySQL backup/restore and CA-verified TLS.
- `npm test`, `npm run check`, `npm run build:web`, `npm audit`, PowerShell parser, and `git diff --check`.

## Limits
- No deployment, push, payment, or hosted demo was performed.
- Institutional sign-in, exact minimum-transfer optimization, and human screen-reader review remain open product/release decisions.
```
