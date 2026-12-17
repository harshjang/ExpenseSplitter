import { Router } from "express";
import pool from "../config/database.js";
import { requireAuth } from "../middleware/auth.js";
import { recordActivity } from "../services/activity.service.js";

const router = Router({ mergeParams: true });
router.use(requireAuth);
const validId = (value) => typeof value === "string" && /^[1-9]\d*$/.test(value);
const reply = (res, status, code, message) => res.status(status).json({ success: false, error: { code, message } });

async function readNetBalances(connection, groupId) {
  const [rows] = await connection.execute(
    "SELECT gm.user_id, COALESCE(paid.total, 0) AS paid_paise, COALESCE(owed.total, 0) AS owed_paise FROM group_members gm LEFT JOIN (SELECT paid_by, SUM(amount_paise) AS total FROM expenses WHERE group_id = ? AND deleted_at IS NULL GROUP BY paid_by) paid ON paid.paid_by = gm.user_id LEFT JOIN (SELECT s.user_id, SUM(s.share_paise) AS total FROM splits s INNER JOIN expenses e ON e.id = s.expense_id WHERE e.group_id = ? AND e.deleted_at IS NULL GROUP BY s.user_id) owed ON owed.user_id = gm.user_id WHERE gm.group_id = ?",
    [groupId, groupId, groupId],
  );
  const balances = new Map(rows.map((row) => [String(row.user_id), BigInt(row.paid_paise) - BigInt(row.owed_paise)]));
  const [confirmed] = await connection.execute("SELECT from_user, to_user, amount_paise FROM settlements WHERE group_id = ? AND status = 'confirmed' FOR UPDATE", [groupId]);
  for (const item of confirmed) {
    const amount = BigInt(item.amount_paise);
    balances.set(String(item.from_user), (balances.get(String(item.from_user)) || 0n) + amount);
    balances.set(String(item.to_user), (balances.get(String(item.to_user)) || 0n) - amount);
  }
  return balances;
}

router.get("/", async (req, res) => {
  if (!validId(req.params.groupId)) return reply(res, 400, "INVALID_GROUP_ID", "Group ID must be a positive integer");
  const [rows] = await pool.execute(
    "SELECT s.id, s.from_user, s.to_user, s.amount_paise, s.status, s.created_by, s.created_at, s.confirmed_at FROM settlements s INNER JOIN group_members gm ON gm.group_id = s.group_id AND gm.user_id = ? WHERE s.group_id = ? ORDER BY s.id DESC",
    [req.auth.userId, req.params.groupId],
  );
  if (!rows.length) {
    const [member] = await pool.execute("SELECT 1 FROM group_members WHERE group_id = ? AND user_id = ?", [req.params.groupId, req.auth.userId]);
    if (!member.length) return reply(res, 404, "GROUP_NOT_FOUND", "Group not found");
  }
  res.json({ success: true, data: { settlements: rows.map((row) => ({ ...row, id: String(row.id), from_user: String(row.from_user), to_user: String(row.to_user), created_by: String(row.created_by), amount_paise: String(row.amount_paise) })) } });
});

router.get("/:settlementId/payment-intent", async (req, res) => {
  if (!validId(req.params.groupId) || !validId(req.params.settlementId)) return reply(res, 400, "INVALID_ID", "Group and settlement IDs must be positive integers");
  const [rows] = await pool.execute(
    "SELECT s.id, s.from_user, s.to_user, s.amount_paise, s.status, u.name, u.upi_id FROM settlements s INNER JOIN group_members gm ON gm.group_id = s.group_id AND gm.user_id = ? INNER JOIN users u ON u.id = s.to_user WHERE s.id = ? AND s.group_id = ?",
    [req.auth.userId, req.params.settlementId, req.params.groupId],
  );
  if (!rows.length || String(rows[0].from_user) !== String(req.auth.userId)) return reply(res, 404, "SETTLEMENT_NOT_FOUND", "Settlement not found");
  const settlement = rows[0];
  if (settlement.status !== "pending") return reply(res, 409, "SETTLEMENT_NOT_PENDING", "Payment intents are available for pending settlements only");
  if (!settlement.upi_id) return reply(res, 409, "PAYEE_HAS_NO_UPI", "The receiving member has not added a UPI ID");
  const paise = BigInt(settlement.amount_paise).toString().padStart(3, "0");
  const amount = `${paise.slice(0, -2)}.${paise.slice(-2)}`;
  const params = new URLSearchParams({ pa: settlement.upi_id, pn: settlement.name, am: amount, cu: "INR", tn: `ExpenseSplitter settlement ${settlement.id}`, tr: String(settlement.id) });
  res.json({ success: true, data: { paymentIntent: `upi://pay?${params.toString()}`, amountPaise: String(settlement.amount_paise), currency: "INR" } });
});

router.post("/", async (req, res) => {
  if (!validId(req.params.groupId)) return reply(res, 400, "INVALID_GROUP_ID", "Group ID must be a positive integer");
  const fromUser = String(req.body?.fromUser ?? "");
  const toUser = String(req.body?.toUser ?? "");
  const rawAmount = req.body?.amountPaise;
  if (!validId(fromUser) || !validId(toUser) || fromUser === toUser || !(Number.isSafeInteger(rawAmount) && rawAmount > 0) && !(typeof rawAmount === "string" && /^[1-9]\d*$/.test(rawAmount))) {
    return reply(res, 400, "INVALID_SETTLEMENT", "Provide distinct member IDs and a positive integer-paise amount");
  }
  if (fromUser !== String(req.auth.userId)) return reply(res, 403, "FORBIDDEN", "Only the paying member can initiate a settlement");
  const amount = BigInt(rawAmount);
  if (amount > 18446744073709551615n) return reply(res, 400, "INVALID_SETTLEMENT", "Amount exceeds the supported database range");
  const connection = await pool.getConnection();
  try {
    await connection.beginTransaction();
    await connection.execute("SELECT user_id FROM group_members WHERE group_id = ? FOR UPDATE", [req.params.groupId]);
    const balances = await readNetBalances(connection, req.params.groupId);
    if (!balances.has(fromUser) || !balances.has(toUser)) {
      await connection.rollback();
      return reply(res, 404, "GROUP_NOT_FOUND", "Group or settlement participant not found");
    }
    const [pending] = await connection.execute("SELECT from_user, to_user, amount_paise FROM settlements WHERE group_id = ? AND status = 'pending' FOR UPDATE", [req.params.groupId]);
    let pendingOut = 0n, pendingIn = 0n;
    for (const item of pending) {
      if (String(item.from_user) === fromUser) pendingOut += BigInt(item.amount_paise);
      if (String(item.to_user) === toUser) pendingIn += BigInt(item.amount_paise);
    }
    const availableDebt = -balances.get(fromUser) - pendingOut;
    const availableCredit = balances.get(toUser) - pendingIn;
    if (availableDebt < amount || availableCredit < amount) {
      await connection.rollback();
      return reply(res, 409, "INSUFFICIENT_BALANCE", "Settlement amount exceeds the outstanding group balance");
    }
    const [created] = await connection.execute(
      "INSERT INTO settlements (group_id, from_user, to_user, amount_paise, status, created_by) VALUES (?, ?, ?, ?, 'pending', ?)",
      [req.params.groupId, fromUser, toUser, amount.toString(), req.auth.userId],
    );
    await recordActivity(connection, { groupId: req.params.groupId, userId: req.auth.userId, action: "settlement.created", entityType: "settlement", entityId: created.insertId, after: { fromUser, toUser, amountPaise: amount.toString(), status: "pending" } });
    await connection.commit();
    res.status(201).json({ success: true, data: { settlement: { id: String(created.insertId), groupId: req.params.groupId, fromUser, toUser, amountPaise: amount.toString(), status: "pending" } } });
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally { connection.release(); }
});

async function transition(req, res, targetStatus) {
  if (!validId(req.params.groupId) || !validId(req.params.settlementId)) return reply(res, 400, "INVALID_ID", "Group and settlement IDs must be positive integers");
  const connection = await pool.getConnection();
  try {
    await connection.beginTransaction();
    const [rows] = await connection.execute(
      "SELECT s.id, s.from_user, s.to_user, s.status, gm.role FROM settlements s INNER JOIN group_members gm ON gm.group_id = s.group_id AND gm.user_id = ? WHERE s.id = ? AND s.group_id = ? FOR UPDATE",
      [req.auth.userId, req.params.settlementId, req.params.groupId],
    );
    if (!rows.length) {
      await connection.rollback();
      return reply(res, 404, "SETTLEMENT_NOT_FOUND", "Settlement not found");
    }
    const row = rows[0];
    const userId = String(req.auth.userId);
    const allowed = targetStatus === "confirmed" ? userId === String(row.to_user) : userId === String(row.from_user) || row.role === "admin";
    if (!allowed) {
      await connection.rollback();
      return reply(res, 403, "FORBIDDEN", targetStatus === "confirmed" ? "Only the receiving member can confirm" : "Only the paying member or a group admin can cancel");
    }
    if (row.status !== "pending") {
      await connection.rollback();
      return reply(res, 409, "SETTLEMENT_NOT_PENDING", "Only pending settlements can change status");
    }
    const sql = targetStatus === "confirmed"
      ? "UPDATE settlements SET status = 'confirmed', confirmed_at = CURRENT_TIMESTAMP WHERE id = ? AND group_id = ? AND status = 'pending'"
      : "UPDATE settlements SET status = 'cancelled' WHERE id = ? AND group_id = ? AND status = 'pending'";
    await connection.execute(sql, [req.params.settlementId, req.params.groupId]);
    await recordActivity(connection, { groupId: req.params.groupId, userId: req.auth.userId, action: `settlement.${targetStatus}`, entityType: "settlement", entityId: row.id, before: { status: "pending" }, after: { status: targetStatus } });
    await connection.commit();
    res.json({ success: true, data: { settlement: { id: String(row.id), status: targetStatus } } });
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally { connection.release(); }
}

router.patch("/:settlementId/confirm", (req, res) => transition(req, res, "confirmed"));
router.patch("/:settlementId/cancel", (req, res) => transition(req, res, "cancelled"));

export default router;
