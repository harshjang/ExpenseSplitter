import test from "node:test";
import assert from "node:assert/strict";

process.env.DB_HOST = "127.0.0.1";
process.env.DB_PORT = "1";
process.env.DB_NAME = "unit_tests_no_connection";
process.env.DB_USER = "unused";
process.env.DB_PASSWORD = "unused";
process.env.JWT_SECRET ||= "test-secret-that-is-at-least-32-characters-long";

const { default: app } = await import("../src/app.js");
const jwt = await import("jsonwebtoken");

test("group routes require authentication", async () => {
  const server = app.listen(0);
  try {
    const response = await fetch(`http://127.0.0.1:${server.address().port}/api/groups`);
    assert.equal(response.status, 401);
    assert.equal((await response.json()).error.code, "UNAUTHENTICATED");
  } finally {
    await new Promise((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
  }
});

test("group member routes validate IDs before querying the database", async () => {
  const token = jwt.default.sign({ sub: "123" }, process.env.JWT_SECRET, { algorithm: "HS256", expiresIn: "1h", issuer: "expensesplitter", audience: "expensesplitter-api" });
  const server = app.listen(0);
  try {
    const response = await fetch(`http://127.0.0.1:${server.address().port}/api/groups/not-a-number/members`, { headers: { authorization: `Bearer ${token}` } });
    assert.equal(response.status, 400);
    assert.equal((await response.json()).error.code, "INVALID_GROUP_ID");
  } finally {
    await new Promise((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
  }
});

test("settlement transitions and activity feeds reject malformed group IDs before database access", async () => {
  const token = jwt.default.sign({ sub: "123" }, process.env.JWT_SECRET, { algorithm: "HS256", expiresIn: "1h", issuer: "expensesplitter", audience: "expensesplitter-api" });
  const server = app.listen(0);
  try {
    for (const path of ["/api/groups/nope/settlements", "/api/groups/nope/activity"]) {
      const response = await fetch(`http://127.0.0.1:${server.address().port}${path}`, { headers: { authorization: `Bearer ${token}` } });
      assert.equal(response.status, 400);
      assert.equal((await response.json()).error.code, "INVALID_GROUP_ID");
    }
  } finally {
    await new Promise((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
  }
});

test("expense routes enforce authentication before accessing group records", async () => {
  const server = app.listen(0);
  try {
    const response = await fetch(`http://127.0.0.1:${server.address().port}/api/groups/1/expenses`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ description: "test", amountPaise: 100, splitType: "equal", participants: [{ userId: 1 }] }) });
    assert.equal(response.status, 401);
    assert.equal((await response.json()).error.code, "UNAUTHENTICATED");
  } finally {
    await new Promise((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
  }
});
