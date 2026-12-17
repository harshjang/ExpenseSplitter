# Decisions

## 2026-12-17: Preserve existing schema and make migration failures explicit
The baseline has one initial migration and an unavailable database. Keep that migration unchanged. The runner records a version only after its DDL completes and warns that MySQL may have committed partial DDL on failure; it does not attempt unsafe automatic repair.

## 2026-12-17: Separate liveness and readiness
Liveness reports process health without requiring MySQL; readiness executes a lightweight query. This allows orchestration to distinguish a running process from a usable service.

## 2026-12-17: Use Node's built-in test runner
The existing dependencies include no test framework. Node's built-in runner avoids unnecessary dependencies; `--test-isolation=none` avoids worker process creation denied in this environment.
