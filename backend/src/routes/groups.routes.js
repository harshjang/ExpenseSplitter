import { Router } from "express";
import pool from "../config/database.js";
import { requireAuth } from "../middleware/auth.js";
import expensesRoutes from "./expenses.routes.js";
import settlementsRoutes from "./settlements.routes.js";
import { expenseTemplates } from "../services/expense-templates.service.js";
import { recordActivity } from "../services/activity.service.js";
import { createHash, randomBytes } from "node:crypto";

const router = Router();
router.use(requireAuth);
router.use("/:groupId/expenses", expensesRoutes);
router.use("/:groupId/settlements", settlementsRoutes);

function validGroupId(value) {
  return typeof value === "string" && /^[1-9]\d*$/.test(value);
}

router.post("/", async (req, res) => {
  const name = typeof req.body?.name === "string" ? req.body.name.trim() : "";
  const description = req.body?.description;
  if (!name || name.length > 120 || (description != null && (typeof description !== "string" || description.length > 500))) {
    return res.status(400).json({ success: false, error: { code: "INVALID_GROUP", message: "Name is required (up to 120 characters); description must be up to 500 characters" } });
  }
  const connection = await pool.getConnection();
  try {
    await connection.beginTransaction();
    const [group] = await connection.execute("INSERT INTO `groups` (name, description, created_by) VALUES (?, ?, ?)", [name, description?.trim() || null, req.auth.userId]);
    await connection.execute("INSERT INTO group_members (group_id, user_id, role) VALUES (?, ?, 'admin')", [group.insertId, req.auth.userId]);
    await recordActivity(connection, { groupId: group.insertId, userId: req.auth.userId, action: "group.created", entityType: "group", entityId: group.insertId, after: { name } });
    await connection.commit();
    res.status(201).json({ success: true, data: { group: { id: String(group.insertId), name, description: description?.trim() || null, role: "admin" } } });
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally { connection.release(); }
});

router.get("/", async (req, res) => {
  const [rows] = await pool.execute(
    "SELECT g.id, g.name, g.description, g.created_by, g.created_at, gm.role FROM `groups` g INNER JOIN group_members gm ON gm.group_id = g.id WHERE gm.user_id = ? ORDER BY g.id DESC",
    [req.auth.userId],
  );
  res.json({ success: true, data: { groups: rows.map((row) => ({ ...row, id: String(row.id), created_by: String(row.created_by) })) } });
});

router.post("/:groupId/invitations", async (req, res) => {
  if (!validGroupId(req.params.groupId)) return res.status(400).json({ success: false, error: { code: "INVALID_GROUP_ID", message: "Group ID must be a positive integer" } });
  const days = req.body?.expiresInDays == null ? 7 : req.body.expiresInDays;
  if (!Number.isInteger(days) || days < 1 || days > 30) return res.status(400).json({ success: false, error: { code: "INVALID_EXPIRY", message: "Invitation expiry must be between 1 and 30 days" } });
  const token = randomBytes(32).toString("hex");
  const tokenHash = createHash("sha256").update(token).digest("hex");
  const connection = await pool.getConnection();
  try {
    await connection.beginTransaction();
    const [admins] = await connection.execute("SELECT role FROM group_members WHERE group_id = ? AND user_id = ? FOR UPDATE", [req.params.groupId, req.auth.userId]);
    if (!admins.length || admins[0].role !== "admin") { await connection.rollback(); return res.status(404).json({ success: false, error: { code: "GROUP_NOT_FOUND", message: "Group not found" } }); }
    const [result] = await connection.execute("INSERT INTO group_invitations (group_id, token_hash, created_by, expires_at) VALUES (?, ?, ?, DATE_ADD(CURRENT_TIMESTAMP, INTERVAL ? DAY))", [req.params.groupId, tokenHash, req.auth.userId, days]);
    const [rows] = await connection.execute("SELECT expires_at FROM group_invitations WHERE id = ?", [result.insertId]);
    await connection.commit();
    res.status(201).json({ success: true, data: { invitation: { id: String(result.insertId), path: `/invite/${token}`, expiresAt: rows[0].expires_at } } });
  } catch (error) { await connection.rollback(); throw error; }
  finally { connection.release(); }
});

router.delete("/:groupId/invitations/:invitationId", async (req, res) => {
  if (!validGroupId(req.params.groupId) || !validGroupId(req.params.invitationId)) return res.status(400).json({ success: false, error: { code: "INVALID_ID", message: "Group and invitation IDs must be positive integers" } });
  const [rows] = await pool.execute("SELECT gi.id FROM group_invitations gi INNER JOIN group_members gm ON gm.group_id = gi.group_id AND gm.user_id = ? AND gm.role = 'admin' WHERE gi.id = ? AND gi.group_id = ?", [req.auth.userId, req.params.invitationId, req.params.groupId]);
  if (!rows.length) return res.status(404).json({ success: false, error: { code: "INVITATION_NOT_FOUND", message: "Invitation not found" } });
  await pool.execute("UPDATE group_invitations SET revoked_at = CURRENT_TIMESTAMP WHERE id = ? AND group_id = ? AND revoked_at IS NULL", [req.params.invitationId, req.params.groupId]);
  res.json({ success: true, data: { revoked: true } });
});

router.get("/:groupId/expense-templates", async (req, res) => {
  if (!validGroupId(req.params.groupId)) return res.status(400).json({ success: false, error: { code: "INVALID_GROUP_ID", message: "Group ID must be a positive integer" } });
  const [membership] = await pool.execute("SELECT 1 FROM group_members WHERE group_id = ? AND user_id = ?", [req.params.groupId, req.auth.userId]);
  if (!membership.length) return res.status(404).json({ success: false, error: { code: "GROUP_NOT_FOUND", message: "Group not found" } });
  res.json({ success: true, data: { templates: expenseTemplates } });
});

router.get("/:groupId/analytics", async (req, res) => {
  if (!validGroupId(req.params.groupId)) return res.status(400).json({ success: false, error: { code: "INVALID_GROUP_ID", message: "Group ID must be a positive integer" } });
  const [member] = await pool.execute("SELECT 1 FROM group_members WHERE group_id = ? AND user_id = ?", [req.params.groupId, req.auth.userId]);
  if (!member.length) return res.status(404).json({ success: false, error: { code: "GROUP_NOT_FOUND", message: "Group not found" } });
  const month = req.query.month == null ? null : String(req.query.month);
  if (month !== null && !/^\d{4}-(0[1-9]|1[0-2])$/.test(month)) return res.status(400).json({ success: false, error: { code: "INVALID_MONTH", message: "Month must use YYYY-MM format" } });
  const dateFilter = month ? " AND DATE_FORMAT(e.expense_date, '%Y-%m') = ?" : "";
  const queryParams = month ? [req.params.groupId, month] : [req.params.groupId];
  const [monthly] = await pool.execute(`SELECT DATE_FORMAT(e.expense_date, '%Y-%m') AS month, SUM(e.amount_paise) AS amount_paise, COUNT(*) AS expense_count FROM expenses e WHERE e.group_id = ? AND e.deleted_at IS NULL${dateFilter} GROUP BY DATE_FORMAT(e.expense_date, '%Y-%m') ORDER BY month DESC LIMIT 24`, queryParams);
  const [categories] = await pool.execute(`SELECT e.category, SUM(e.amount_paise) AS amount_paise, COUNT(*) AS expense_count FROM expenses e WHERE e.group_id = ? AND e.deleted_at IS NULL${dateFilter} GROUP BY e.category ORDER BY amount_paise DESC`, queryParams);
  const [contributions] = await pool.execute(`SELECT u.id AS user_id, u.name, COALESCE(SUM(e.amount_paise), 0) AS amount_paise, COUNT(e.id) AS expense_count FROM group_members gm INNER JOIN users u ON u.id = gm.user_id LEFT JOIN expenses e ON e.group_id = gm.group_id AND e.paid_by = gm.user_id AND e.deleted_at IS NULL${dateFilter} WHERE gm.group_id = ? GROUP BY u.id, u.name ORDER BY u.id`, month ? [month, req.params.groupId] : [req.params.groupId]);
  const [shares] = await pool.execute(`SELECT u.id AS user_id, u.name, COALESCE(SUM(s.share_paise), 0) AS amount_paise FROM group_members gm INNER JOIN users u ON u.id = gm.user_id LEFT JOIN expenses e ON e.group_id = gm.group_id AND e.deleted_at IS NULL${dateFilter} LEFT JOIN splits s ON s.expense_id = e.id AND s.user_id = gm.user_id WHERE gm.group_id = ? GROUP BY u.id, u.name ORDER BY u.id`, month ? [month, req.params.groupId] : [req.params.groupId]);
  res.json({ success: true, data: { monthly: monthly.map((row) => ({ ...row, amount_paise: String(row.amount_paise || 0), expense_count: Number(row.expense_count) })), categories: categories.map((row) => ({ ...row, amount_paise: String(row.amount_paise || 0), expense_count: Number(row.expense_count) })), contributions: contributions.map((row) => ({ ...row, user_id: String(row.user_id), amount_paise: String(row.amount_paise || 0), expense_count: Number(row.expense_count) })), shares: shares.map((row) => ({ ...row, user_id: String(row.user_id), amount_paise: String(row.amount_paise || 0) })) } });
});

router.get("/:groupId/activity", async (req, res) => {
  if (!validGroupId(req.params.groupId)) return res.status(400).json({ success: false, error: { code: "INVALID_GROUP_ID", message: "Group ID must be a positive integer" } });
  const parsedLimit = Number(req.query.limit ?? 50);
  if (!Number.isInteger(parsedLimit) || parsedLimit < 1 || parsedLimit > 100) return res.status(400).json({ success: false, error: { code: "INVALID_LIMIT", message: "Limit must be between 1 and 100" } });
  const [rows] = await pool.execute(
    "SELECT a.id, a.user_id, a.action, a.entity_type, a.entity_id, a.before_json, a.after_json, a.created_at FROM activity_log a INNER JOIN group_members gm ON gm.group_id = a.group_id AND gm.user_id = ? WHERE a.group_id = ? ORDER BY a.id DESC LIMIT ?",
    [req.auth.userId, req.params.groupId, parsedLimit],
  );
  if (!rows.length) {
    const [member] = await pool.execute("SELECT 1 FROM group_members WHERE group_id = ? AND user_id = ?", [req.params.groupId, req.auth.userId]);
    if (!member.length) return res.status(404).json({ success: false, error: { code: "GROUP_NOT_FOUND", message: "Group not found" } });
  }
  res.json({ success: true, data: { activity: rows.map((row) => ({ ...row, id: String(row.id), user_id: row.user_id == null ? null : String(row.user_id), entity_id: row.entity_id == null ? null : String(row.entity_id) })) } });
});

router.get("/:groupId/members", async (req, res) => {
  if (!validGroupId(req.params.groupId)) return res.status(400).json({ success: false, error: { code: "INVALID_GROUP_ID", message: "Group ID must be a positive integer" } });
  const [rows] = await pool.execute(
    "SELECT u.id, u.name, u.email, gm.role, gm.joined_at FROM group_members mine INNER JOIN group_members gm ON gm.group_id = mine.group_id INNER JOIN users u ON u.id = gm.user_id WHERE mine.group_id = ? AND mine.user_id = ? ORDER BY gm.joined_at, u.id",
    [req.params.groupId, req.auth.userId],
  );
  if (!rows.length) return res.status(404).json({ success: false, error: { code: "GROUP_NOT_FOUND", message: "Group not found" } });
  res.json({ success: true, data: { members: rows.map((row) => ({ ...row, id: String(row.id) })) } });
});

router.post("/:groupId/members", async (req, res) => {
  if (!validGroupId(req.params.groupId)) return res.status(400).json({ success: false, error: { code: "INVALID_GROUP_ID", message: "Group ID must be a positive integer" } });
  const email = typeof req.body?.email === "string" ? req.body.email.trim().toLowerCase() : "";
  if (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return res.status(400).json({ success: false, error: { code: "INVALID_EMAIL", message: "Enter a valid member email" } });
  }
  const connection = await pool.getConnection();
  try {
    await connection.beginTransaction();
    const [admins] = await connection.execute("SELECT role FROM group_members WHERE group_id = ? AND user_id = ? FOR UPDATE", [req.params.groupId, req.auth.userId]);
    if (!admins.length || admins[0].role !== "admin") {
      await connection.rollback();
      return res.status(404).json({ success: false, error: { code: "GROUP_NOT_FOUND", message: "Group not found" } });
    }
    const [users] = await connection.execute("SELECT id, name, email FROM users WHERE email = ?", [email]);
    if (!users.length) {
      await connection.rollback();
      return res.status(404).json({ success: false, error: { code: "USER_NOT_FOUND", message: "No account was found for that email" } });
    }
    await connection.execute("INSERT INTO group_members (group_id, user_id, role) VALUES (?, ?, 'member')", [req.params.groupId, users[0].id]);
    await recordActivity(connection, { groupId: req.params.groupId, userId: req.auth.userId, action: "member.added", entityType: "user", entityId: users[0].id, after: { role: "member" } });
    await connection.commit();
    res.status(201).json({ success: true, data: { member: { id: String(users[0].id), name: users[0].name, email: users[0].email, role: "member" } } });
  } catch (error) {
    await connection.rollback();
    if (error.code === "ER_DUP_ENTRY") return res.status(409).json({ success: false, error: { code: "ALREADY_A_MEMBER", message: "That user is already a group member" } });
    throw error;
  } finally { connection.release(); }
});

export default router;
