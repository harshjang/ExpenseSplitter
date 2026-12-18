import test from "node:test";
import assert from "node:assert/strict";
import { after } from "node:test";

process.env.JWT_SECRET ||= "test-secret-that-is-at-least-32-characters-long";
const integrationEnabled = process.env.AUTH_INTEGRATION === "1";
if (integrationEnabled) {
  for (const key of ["TEST_DB_HOST", "TEST_DB_PORT", "TEST_DB_NAME", "TEST_DB_USER", "TEST_DB_PASSWORD"]) {
    if (!process.env[key]?.trim()) throw new Error(`${key} is required when AUTH_INTEGRATION=1`);
  }
  if (!/^expensesplitter_test_[a-z0-9_]+$/.test(process.env.TEST_DB_NAME)) {
    throw new Error("TEST_DB_NAME must use the isolated expensesplitter_test_* namespace");
  }
  process.env.DB_HOST = process.env.TEST_DB_HOST;
  process.env.DB_PORT = process.env.TEST_DB_PORT;
  process.env.DB_NAME = process.env.TEST_DB_NAME;
  process.env.DB_USER = process.env.TEST_DB_USER;
  process.env.DB_PASSWORD = process.env.TEST_DB_PASSWORD;
} else {
  // Pool construction is lazy; credentials below are never used for a connection.
  process.env.DB_HOST = "127.0.0.1";
  process.env.DB_PORT = "1";
  process.env.DB_NAME = "unit_tests_no_connection";
  process.env.DB_USER = "unused";
  process.env.DB_PASSWORD = "unused";
}

const { normalizeEmail, register, login } = await import("../src/services/auth.service.js");
const { default: pool } = await import("../src/config/database.js");
const { default: app } = await import("../src/app.js");
const { readDevelopmentOutbox, clearDevelopmentOutbox } = await import("../src/services/email.service.js");
after(async () => { await pool.end(); });

test("email normalization trims and lowercases", () => assert.equal(normalizeEmail("  Alice@Example.COM "), "alice@example.com"));
test("registration rejects invalid input before database access", async () => {
  await assert.rejects(register({ name: "", email: "bad", password: "short" }), { code: "INVALID_NAME" });
  await assert.rejects(register({ name: "A", email: "bad", password: "long-enough-password" }), { code: "INVALID_EMAIL" });
  await assert.rejects(register({ name: "A", email: "a@example.com", password: "short" }), { code: "INVALID_PASSWORD" });
});
test("login requires email and password", async () => {
  await assert.rejects(login({}), { code: "INVALID_INPUT" });
});

test("duplicate accounts are rejected case-insensitively and invalid credentials are generic", { skip: !integrationEnabled }, async (t) => {
  const email = `auth-${crypto.randomUUID()}@example.test`;
  t.after(async () => { await pool.execute("DELETE FROM password_reset_tokens WHERE user_id IN (SELECT id FROM users WHERE email = ?)", [email]); await pool.execute("DELETE FROM users WHERE email = ?", [email]); });
  const account = await register({ name: "Auth Test", email, password: "a-long-test-password" });
  assert.equal(account.user.email, email);
  await assert.rejects(register({ name: "Duplicate", email: email.toUpperCase(), password: "a-long-test-password" }), { code: "ACCOUNT_EXISTS", status: 409 });
  await assert.rejects(login({ email, password: "wrong-long-password" }), { code: "INVALID_CREDENTIALS", status: 401 });
  await assert.rejects(login({ email: `absent-${email}`, password: "wrong-long-password" }), { code: "INVALID_CREDENTIALS", status: 401 });
});

test("password recovery is generic, hashed, expiring and single use", { skip: !integrationEnabled }, async (t) => {
  clearDevelopmentOutbox();
  const email = `recovery-${crypto.randomUUID()}@example.test`;
  t.after(async () => {
    await pool.execute("DELETE FROM password_reset_tokens WHERE user_id IN (SELECT id FROM users WHERE email = ?)", [email]);
    await pool.execute("DELETE FROM users WHERE email = ?", [email]);
    clearDevelopmentOutbox();
  });
  await register({ name: "Recovery Test", email, password: "old-test-password-123" });
  const server = app.listen(0);
  try {
    const base = `http://127.0.0.1:${server.address().port}`;
    const requestReset = (target) => fetch(`${base}/api/auth/password-reset/request`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ email: target }) });
    const existingResponse = await requestReset(email);
    const absentResponse = await requestReset(`missing-${email}`);
    assert.equal(existingResponse.status, 200);
    assert.equal(absentResponse.status, 200);
    assert.deepEqual(await existingResponse.json(), await absentResponse.json());
    const message = readDevelopmentOutbox().at(-1);
    assert.equal(message.to, email);
    const rawToken = new URL(message.text.match(/http[^\s]+/)[0]).pathname.split("/").at(-1);
    assert.match(rawToken, /^[a-f0-9]{64}$/);
    const { createHash } = await import("node:crypto");
    const digest = createHash("sha256").update(rawToken).digest("hex");
    const [stored] = await pool.execute("SELECT token_hash, expires_at FROM password_reset_tokens WHERE token_hash = ?", [digest]);
    assert.equal(stored.length, 1);
    assert.notEqual(stored[0].token_hash, rawToken);
    const complete = (token, password) => fetch(`${base}/api/auth/password-reset/complete`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ token, password }) });
    assert.equal((await complete(rawToken, "new-test-password-456")).status, 200);
    assert.equal((await complete(rawToken, "new-test-password-789")).status, 400);
    assert.equal((await login({ email, password: "new-test-password-456" })).user.email, email);
    await assert.rejects(login({ email, password: "old-test-password-123" }), { code: "INVALID_CREDENTIALS" });
  } finally {
    await new Promise((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
  }
});

test("expired bearer tokens are rejected by protected endpoints", async () => {
  const jwt = await import("jsonwebtoken");
  const token = jwt.default.sign({ sub: "1" }, process.env.JWT_SECRET, { algorithm: "HS256", expiresIn: -1, issuer: "expensesplitter", audience: "expensesplitter-api" });
  const server = app.listen(0);
  try {
    const response = await fetch(`http://127.0.0.1:${server.address().port}/api/auth/me`, { headers: { authorization: `Bearer ${token}` } });
    assert.equal(response.status, 401);
    assert.equal((await response.json()).error.code, "INVALID_TOKEN");
  } finally {
    await new Promise((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
  }
});
