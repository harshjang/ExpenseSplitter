import { spawnSync } from "node:child_process";
import path from "node:path";

const required = ["TEST_DB_HOST", "TEST_DB_PORT", "TEST_DB_NAME", "TEST_DB_USER", "TEST_DB_PASSWORD"];
const missing = required.filter((name) => !process.env[name]?.trim());
if (missing.length) {
  process.stderr.write(`Missing isolated test database settings: ${missing.join(", ")}\n`);
  process.exit(2);
}
if (!/^expensesplitter_test_[a-z0-9_]+$/.test(process.env.TEST_DB_NAME)) {
  process.stderr.write("TEST_DB_NAME must match expensesplitter_test_*; refusing to connect.\n");
  process.exit(2);
}

process.env.DB_HOST = process.env.TEST_DB_HOST;
process.env.DB_PORT = process.env.TEST_DB_PORT;
process.env.DB_NAME = process.env.TEST_DB_NAME;
process.env.DB_USER = process.env.TEST_DB_USER;
process.env.DB_PASSWORD = process.env.TEST_DB_PASSWORD;
const node = process.execPath;
const run = (args, label, enabled) => {
  process.env.AUTH_INTEGRATION = enabled ? "1" : "0";
  const result = spawnSync(node, args, { stdio: "inherit", env: process.env, cwd: process.cwd() });
  if (result.error) throw result.error;
  if (result.status !== 0) {
    process.stderr.write(`${label} failed${result.signal ? ` (${result.signal})` : ` with exit code ${result.status}`}.\n`);
    process.exit(result.status || 1);
  }
};

run(["--test", "--test-isolation=none"], "Unit/API suite", false);
for (const file of ["backend/test/auth.test.js", "backend/test/domain.integration.test.js"]) {
  run(["--test", "--test-isolation=none", path.resolve(file)], path.basename(file), true);
}
