# Testing

Run `npm test` for the Node built-in test suite and `npm run check` for syntax checks. The default suite uses unit tests and does not connect to MySQL. Auth integration tests are skipped unless `AUTH_INTEGRATION=1` is set.

For auth integration tests, provision a dedicated MySQL test schema and a least-privilege test account outside the development schema. Set `TEST_DB_HOST`, `TEST_DB_PORT`, `TEST_DB_NAME`, `TEST_DB_USER`, and `TEST_DB_PASSWORD`, with `TEST_DB_NAME` matching `expensesplitter_test_*`, then run `AUTH_INTEGRATION=1 npm test` (on PowerShell, set `$env:AUTH_INTEGRATION='1'` first). These tests insert one UUID-named test account and delete only that exact account afterward. They never migrate, truncate, or clean a database. Do not reuse the development database credentials or schema.

Current unit coverage includes API error handling and integer-paise equal, exact, and percentage split calculations. Authentication validation tests run without a DB; duplicate-account and expired-token HTTP integration checks require the isolated DB above. Migration and readiness behavior still require a reachable MySQL service.

Never point tests at the development database. The integration suite refuses database names outside its isolated test namespace.
