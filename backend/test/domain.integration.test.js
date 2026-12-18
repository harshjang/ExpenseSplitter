import test from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";

const integrationEnabled = process.env.AUTH_INTEGRATION === "1";
if (integrationEnabled) {
  for (const key of ["TEST_DB_HOST", "TEST_DB_PORT", "TEST_DB_NAME", "TEST_DB_USER", "TEST_DB_PASSWORD"]) {
    if (!process.env[key]?.trim()) throw new Error(`${key} is required when AUTH_INTEGRATION=1`);
  }
  if (!/^expensesplitter_test_[a-z0-9_]+$/.test(process.env.TEST_DB_NAME)) throw new Error("Refusing a DB outside the expensesplitter_test_* namespace");
  process.env.DB_HOST = process.env.TEST_DB_HOST;
  process.env.DB_PORT = process.env.TEST_DB_PORT;
  process.env.DB_NAME = process.env.TEST_DB_NAME;
  process.env.DB_USER = process.env.TEST_DB_USER;
  process.env.DB_PASSWORD = process.env.TEST_DB_PASSWORD;
} else {
  process.env.DB_HOST = "127.0.0.1";
  process.env.DB_PORT = "1";
  process.env.DB_NAME = "unit_tests_no_connection";
  process.env.DB_USER = "unused";
  process.env.DB_PASSWORD = "unused";
}
process.env.JWT_SECRET ||= "test-secret-that-is-at-least-32-characters-long";

const { default: app } = await import("../src/app.js");
const { default: pool } = await import("../src/config/database.js");

test("isolated group finance flow: authorization, splits, edits, balances, settlements and activity", { skip: !integrationEnabled }, async (t) => {
  const stamp = crypto.randomUUID();
  const people = [
    { name: "Test Owner", email: `owner-${stamp}@example.test`, password: "synthetic-password-1" },
    { name: "Test Member", email: `member-${stamp}@example.test`, password: "synthetic-password-2" },
    { name: "Test Third", email: `third-${stamp}@example.test`, password: "synthetic-password-3" },
    { name: "Test Outsider", email: `outsider-${stamp}@example.test`, password: "synthetic-password-4" },
  ];
  let groupId;
  let server;
  let triggerCreated = false;
  const accounts = new Map();
  const base = await new Promise((resolve) => {
    server = app.listen(0, () => resolve(`http://127.0.0.1:${server.address().port}`));
  });

  t.after(async () => {
    if (triggerCreated) await pool.query("DROP TRIGGER IF EXISTS test_fail_expense_activity");
    if (groupId) {
      await pool.execute("DELETE FROM activity_log WHERE group_id = ?", [groupId]);
      await pool.execute("DELETE FROM group_invitation_acceptances WHERE invitation_id IN (SELECT id FROM group_invitations WHERE group_id = ?)", [groupId]);
      await pool.execute("DELETE FROM group_invitations WHERE group_id = ?", [groupId]);
      await pool.execute("DELETE FROM settlements WHERE group_id = ?", [groupId]);
      await pool.execute("DELETE FROM expenses WHERE group_id = ?", [groupId]);
      await pool.execute("DELETE FROM group_members WHERE group_id = ?", [groupId]);
      await pool.execute("DELETE FROM `groups` WHERE id = ?", [groupId]);
    }
    for (const person of people) await pool.execute("DELETE FROM users WHERE email = ?", [person.email]);
    await new Promise((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
    await pool.end();
  });

  async function call(path, { token, method = "GET", body } = {}) {
    const response = await fetch(`${base}${path}`, {
      method,
      headers: { ...(token ? { authorization: `Bearer ${token}` } : {}), ...(body ? { "content-type": "application/json" } : {}) },
      ...(body ? { body: JSON.stringify(body) } : {}),
    });
    const payload = await response.json();
    return { status: response.status, payload };
  }

  for (const person of people) {
    const registered = await call("/api/auth/register", { method: "POST", body: person });
    assert.equal(registered.status, 201, JSON.stringify(registered.payload));
    accounts.set(person.email, { token: registered.payload.data.accessToken, user: registered.payload.data.user });
    const loggedIn = await call("/api/auth/login", { method: "POST", body: { email: person.email.toUpperCase(), password: person.password } });
    assert.equal(loggedIn.status, 200);
    assert.equal(loggedIn.payload.data.user.email, person.email);
  }
  const owner = accounts.get(people[0].email);
  const member = accounts.get(people[1].email);
  const third = accounts.get(people[2].email);
  const outsider = accounts.get(people[3].email);

  const createdGroup = await call("/api/groups", { token: owner.token, method: "POST", body: { name: `Finance ${stamp}`, description: "Synthetic integration fixture" } });
  assert.equal(createdGroup.status, 201);
  groupId = createdGroup.payload.data.group.id;
  for (const person of people.slice(1, 3)) {
    const added = await call(`/api/groups/${groupId}/members`, { token: owner.token, method: "POST", body: { email: person.email } });
    assert.equal(added.status, 201);
  }
  assert.equal((await call(`/api/groups/${groupId}/members`, { token: outsider.token })).status, 404);
  assert.equal((await call(`/api/groups/${groupId}/expense-templates`, { token: outsider.token })).status, 404);
  assert.equal((await call(`/api/groups/${groupId}/activity`, { token: outsider.token })).status, 404);
  assert.equal((await call(`/api/groups/${groupId}/expenses`, { token: outsider.token })).status, 404);
  assert.equal((await call(`/api/groups/${groupId}/expenses`, { token: outsider.token, method: "POST", body: { description: "No", amountPaise: "10", splitType: "equal", participants: [{ userId: String(outsider.user.id) }] } })).status, 404);

  const groupMembers = await call(`/api/groups/${groupId}/members`, { token: owner.token });
  const ids = groupMembers.payload.data.members.map((item) => item.id);
  assert.equal(ids.length, 3);

  const equal = await call(`/api/groups/${groupId}/expenses`, { token: owner.token, method: "POST", body: { description: "Equal test", amountPaise: "101", splitType: "equal", participants: ids.map((userId) => ({ userId })), category: "groceries", notes: "Synthetic note", expenseDate: "2026-12-17" } });
  assert.equal(equal.status, 201);
  assert.equal(equal.payload.data.expense.shares.reduce((sum, item) => sum + BigInt(item.sharePaise), 0n), 101n);
  assert.deepEqual(equal.payload.data.expense.shares.map((item) => item.sharePaise), ["34", "34", "33"]);
  assert.equal((await call(`/api/groups/${groupId}/expenses`, { token: owner.token, method: "POST", body: { description: "Bad date", amountPaise: "1", splitType: "equal", participants: [{ userId: ids[0] }], expenseDate: "2026-02-31" } })).status, 400);
  assert.equal((await call(`/api/groups/${groupId}/expenses`, { token: owner.token, method: "POST", body: { description: "Bad category", amountPaise: "1", splitType: "equal", participants: [{ userId: ids[0] }], category: "secret" } })).status, 400);

  const exact = await call(`/api/groups/${groupId}/expenses`, { token: owner.token, method: "POST", body: { description: "Exact test", amountPaise: "1000", splitType: "exact", participants: [{ userId: ids[0], weight: "0" }, { userId: ids[1], weight: "750" }, { userId: ids[2], weight: "250" }], category: "groceries", notes: "Kitchen restock", expenseDate: "2026-12-17" } });
  assert.equal(exact.status, 201);
  assert.deepEqual(exact.payload.data.expense.shares.map((item) => item.sharePaise), ["0", "750", "250"]);
  const exactListed = await call(`/api/groups/${groupId}/expenses`, { token: owner.token });
  const savedExact = exactListed.payload.data.expenses.find((item) => item.description === "Exact test");
  assert.equal(savedExact.category, "groceries");
  assert.equal(savedExact.notes, "Kitchen restock");
  assert.equal(savedExact.expense_date, "2026-12-17");

  const percentage = await call(`/api/groups/${groupId}/expenses`, { token: owner.token, method: "POST", body: { description: "Percentage test", amountPaise: "1001", splitType: "percentage", participants: [{ userId: ids[0], weight: 3333 }, { userId: ids[1], weight: 3333 }, { userId: ids[2], weight: 3334 }] } });
  assert.equal(percentage.status, 201);
  assert.equal(percentage.payload.data.expense.shares.reduce((sum, item) => sum + BigInt(item.sharePaise), 0n), 1001n);

  const updated = await call(`/api/groups/${groupId}/expenses/${equal.payload.data.expense.id}`, { token: owner.token, method: "PATCH", body: { description: "Edited equal test", amountPaise: "200", splitType: "exact", participants: [{ userId: ids[0], weight: 50 }, { userId: ids[1], weight: 150 }, { userId: ids[2], weight: 0 }] } });
  assert.equal(updated.status, 200);
  assert.equal((await call(`/api/groups/${groupId}/expenses/${exact.payload.data.expense.id}`, { token: member.token, method: "PATCH", body: { description: "Unauthorized", amountPaise: "1000", splitType: "equal", participants: ids.map((userId) => ({ userId })) } })).status, 403);
  const template = await call(`/api/groups/${groupId}/expenses`, { token: owner.token, method: "POST", body: { description: "", amountPaise: "300", splitType: "equal", participants: ids.map((userId) => ({ userId })), templateKey: "mess" } });
  assert.equal(template.status, 201);
  assert.equal(template.payload.data.expense.description, "Mess expense");
  const badParticipant = await call(`/api/groups/${groupId}/expenses`, { token: owner.token, method: "POST", body: { description: "Invalid", amountPaise: "100", splitType: "equal", participants: [{ userId: String(outsider.user.id) }] } });
  assert.equal(badParticipant.status, 400);

  await pool.query("CREATE TRIGGER test_fail_expense_activity BEFORE INSERT ON activity_log FOR EACH ROW SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'test-only rollback injection'");
  triggerCreated = true;
  const rolledBack = await call(`/api/groups/${groupId}/expenses`, { token: owner.token, method: "POST", body: { description: "Must roll back", amountPaise: "100", splitType: "equal", participants: ids.map((userId) => ({ userId })) } });
  assert.equal(rolledBack.status, 500);
  await pool.query("DROP TRIGGER test_fail_expense_activity");
  triggerCreated = false;
  const [rollbackRows] = await pool.execute("SELECT id FROM expenses WHERE group_id = ? AND description = ?", [groupId, "Must roll back"]);
  assert.equal(rollbackRows.length, 0);

  const deniedDelete = await call(`/api/groups/${groupId}/expenses/${exact.payload.data.expense.id}`, { token: member.token, method: "DELETE" });
  assert.equal(deniedDelete.status, 403);
  const deleted = await call(`/api/groups/${groupId}/expenses/${equal.payload.data.expense.id}`, { token: owner.token, method: "DELETE" });
  assert.equal(deleted.status, 200);
  const listed = await call(`/api/groups/${groupId}/expenses`, { token: owner.token });
  assert.ok(!listed.payload.data.expenses.some((item) => item.id === equal.payload.data.expense.id));

  const analytics = await call(`/api/groups/${groupId}/analytics?month=2026-12`, { token: owner.token });
  assert.equal(analytics.status, 200);
  assert.ok(analytics.payload.data.categories.some((row) => row.category === "groceries"));
  assert.equal(analytics.payload.data.contributions.length, 3);
  assert.equal(analytics.payload.data.shares.length, 3);
  assert.equal((await call(`/api/groups/${groupId}/analytics?month=December`, { token: owner.token })).status, 400);
  assert.equal((await call(`/api/groups/${groupId}/analytics`, { token: outsider.token })).status, 404);
  const csvResponse = await fetch(`${base}/api/groups/${groupId}/expenses/export.csv`, { headers: { authorization: `Bearer ${owner.token}` } });
  assert.equal(csvResponse.status, 200);
  assert.match(await csvResponse.text(), /Description,Amount \(paise\),Category,Notes,Date,Split type,Paid by/);
  const deniedCsv = await fetch(`${base}/api/groups/${groupId}/expenses/export.csv`, { headers: { authorization: `Bearer ${outsider.token}` } });
  assert.equal(deniedCsv.status, 404);

  const beforeConcurrent = await call(`/api/groups/${groupId}/expenses/balances`, { token: owner.token });
  const sumBefore = beforeConcurrent.payload.data.balances.reduce((sum, item) => sum + BigInt(item.netPaise), 0n);
  assert.equal(sumBefore, 0n);
  const writes = await Promise.all([31, 47].map((amount, index) => call(`/api/groups/${groupId}/expenses`, { token: owner.token, method: "POST", body: { description: `Concurrent ${index}`, amountPaise: String(amount), splitType: "equal", participants: ids.map((userId) => ({ userId })) } })));
  assert.deepEqual(writes.map((item) => item.status), [201, 201]);

  const debtPlan = await call(`/api/groups/${groupId}/expenses/debt-plan`, { token: owner.token });
  assert.ok(debtPlan.payload.data.payments.length > 0);
  const payment = debtPlan.payload.data.payments[0];
  const payer = [owner, member, third].find((account) => String(account.user.id) === payment.fromUser);
  const payee = [owner, member, third].find((account) => String(account.user.id) === payment.toUser);
  const profile = await call("/api/auth/me", { token: payee.token });
  const profileUpdate = await call("/api/auth/me", { token: payee.token, method: "PATCH", body: { upiId: "demo.receiver@bank" } });
  assert.equal(profile.status, 200);
  assert.equal(profileUpdate.status, 200);

  const beforePending = await call(`/api/groups/${groupId}/expenses/balances`, { token: owner.token });
  const concurrentSettlements = await Promise.all([1, 2].map(() => call(`/api/groups/${groupId}/settlements`, { token: payer.token, method: "POST", body: { fromUser: payment.fromUser, toUser: payment.toUser, amountPaise: payment.amountPaise } })));
  assert.deepEqual(concurrentSettlements.map((item) => item.status).sort(), [201, 409]);
  const pending = concurrentSettlements.find((item) => item.status === 201).payload.data.settlement;
  const afterPending = await call(`/api/groups/${groupId}/expenses/balances`, { token: owner.token });
  assert.deepEqual(afterPending.payload.data.balances.map((item) => item.netPaise), beforePending.payload.data.balances.map((item) => item.netPaise));
  assert.equal((await call(`/api/groups/${groupId}/settlements/${pending.id}/confirm`, { token: payer.token, method: "PATCH" })).status, 403);
  const intent = await call(`/api/groups/${groupId}/settlements/${pending.id}/payment-intent`, { token: payer.token });
  assert.equal(intent.status, 200);
  assert.equal(intent.payload.data.currency, "INR");
  const intentUrl = new URL(intent.payload.data.paymentIntent);
  assert.equal(intentUrl.protocol, "upi:");
  assert.equal(intentUrl.searchParams.get("pa"), "demo.receiver@bank");
  assert.equal(intentUrl.searchParams.get("am"), `${BigInt(payment.amountPaise) / 100n}.${String(BigInt(payment.amountPaise) % 100n).padStart(2, "0")}`);
  const confirmation = await call(`/api/groups/${groupId}/settlements/${pending.id}/confirm`, { token: payee.token, method: "PATCH" });
  assert.equal(confirmation.status, 200);
  assert.equal(confirmation.payload.data.settlement.status, "confirmed");
  assert.equal((await call(`/api/groups/${groupId}/settlements/${pending.id}/confirm`, { token: payee.token, method: "PATCH" })).status, 409);
  const cancelExpense = await call(`/api/groups/${groupId}/expenses`, { token: owner.token, method: "POST", body: { description: "Cancellation balance", amountPaise: "10000", splitType: "equal", participants: [owner, member].map(({ user }) => ({ userId: String(user.id) })) } });
  assert.equal(cancelExpense.status, 201);
  const cancelPlan = (await call(`/api/groups/${groupId}/expenses/debt-plan`, { token: member.token })).payload.data.payments[0];
  const cancelPayer = [owner, member, third].find((account) => String(account.user.id) === cancelPlan.fromUser);
  const cancelPayee = [owner, member, third].find((account) => String(account.user.id) === cancelPlan.toUser);
  const cancelRequest = await call(`/api/groups/${groupId}/settlements`, { token: cancelPayer.token, method: "POST", body: { fromUser: cancelPlan.fromUser, toUser: cancelPlan.toUser, amountPaise: cancelPlan.amountPaise } });
  assert.equal(cancelRequest.status, 201);
  const cancelId = cancelRequest.payload.data.settlement.id;
  const unauthorizedCanceller = cancelPayer === member ? third : member;
  assert.equal((await call(`/api/groups/${groupId}/settlements/${cancelId}/cancel`, { token: unauthorizedCanceller.token, method: "PATCH" })).status, 403);
  assert.equal((await call(`/api/groups/${groupId}/settlements/${cancelId}/cancel`, { token: cancelPayer.token, method: "PATCH" })).payload.data.settlement.status, "cancelled");
  assert.equal((await call(`/api/groups/${groupId}/settlements/${cancelId}/cancel`, { token: cancelPayer.token, method: "PATCH" })).status, 409);
  const afterConfirmed = await call(`/api/groups/${groupId}/expenses/balances`, { token: owner.token });
  assert.equal(afterConfirmed.payload.data.balances.reduce((sum, item) => sum + BigInt(item.netPaise), 0n), 0n);

  const activity = await call(`/api/groups/${groupId}/activity?limit=100`, { token: owner.token });
  const actions = activity.payload.data.activity.map((item) => item.action);
  for (const action of ["group.created", "member.added", "expense.created", "expense.updated", "expense.deleted", "settlement.created", "settlement.confirmed", "settlement.cancelled"]) assert.ok(actions.includes(action), `missing activity ${action}`);
  assert.equal((await call(`/api/groups/${groupId}/activity?limit=101`, { token: owner.token })).status, 400);

  assert.equal((await call(`/api/groups/${groupId}/invitations`, { token: member.token, method: "POST", body: {} })).status, 404);
  assert.equal((await call(`/api/groups/${groupId}/invitations`, { token: owner.token, method: "POST", body: { expiresInDays: 31 } })).status, 400);
  const inviteCreated = await call(`/api/groups/${groupId}/invitations`, { token: owner.token, method: "POST", body: { expiresInDays: 7 } });
  assert.equal(inviteCreated.status, 201);
  const invitePath = inviteCreated.payload.data.invitation.path;
  const inviteToken = invitePath.split("/").at(-1);
  assert.equal(inviteToken.length, 64);
  const inviteHash = createHash("sha256").update(inviteToken).digest("hex");
  const [storedInvite] = await pool.execute("SELECT id, token_hash FROM group_invitations WHERE group_id = ?", [groupId]);
  assert.equal(storedInvite[0].token_hash, inviteHash);
  assert.equal((await call(`/api/invitations/${inviteToken}`)).status, 200);
  assert.equal((await call(`/api/invitations/${inviteToken}/accept`, { token: outsider.token, method: "POST" })).status, 201);
  assert.equal((await call(`/api/invitations/${inviteToken}/accept`, { token: outsider.token, method: "POST" })).status, 409);
  const revokedInvite = await call(`/api/groups/${groupId}/invitations`, { token: owner.token, method: "POST", body: {} });
  const revokedId = revokedInvite.payload.data.invitation.id;
  assert.equal((await call(`/api/groups/${groupId}/invitations/${revokedId}`, { token: member.token, method: "DELETE" })).status, 404);
  assert.equal((await call(`/api/groups/${groupId}/invitations/${revokedId}`, { token: owner.token, method: "DELETE" })).status, 200);
  const revokedToken = revokedInvite.payload.data.invitation.path.split("/").at(-1);
  assert.equal((await call(`/api/invitations/${revokedToken}`)).status, 404);
  const expiringInvite = await call(`/api/groups/${groupId}/invitations`, { token: owner.token, method: "POST", body: { expiresInDays: 1 } });
  const expiringToken = expiringInvite.payload.data.invitation.path.split("/").at(-1);
  await pool.execute("UPDATE group_invitations SET expires_at = DATE_SUB(CURRENT_TIMESTAMP, INTERVAL 1 SECOND) WHERE token_hash = ?", [createHash("sha256").update(expiringToken).digest("hex")]);
  assert.equal((await call(`/api/invitations/${expiringToken}`)).status, 404);
  assert.equal((await call(`/api/invitations/${expiringToken}/accept`, { token: third.token, method: "POST" })).status, 404);
});
