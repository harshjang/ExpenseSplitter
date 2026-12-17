# Testing

Run `npm test` for the Node built-in test suite and `npm run check` for syntax checks. Tests use `--test-isolation=none` because process spawning is restricted in the managed Windows environment; each test binds an ephemeral local HTTP port and uses no database records.

Current baseline coverage checks liveness behavior, 404 response shape, and malformed JSON handling. Database readiness, migrations, and domain behavior require a reachable MySQL service and are not yet covered.

Never point tests at the development database if a test would mutate or clear its data. Add isolated test DB guidance when integration tests are introduced.
