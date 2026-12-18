import { Router } from "express";
import pool from "../config/database.js";
import { requireAuth } from "../middleware/auth.js";
import { calculateShares } from "../services/split.service.js";
import { simplifyDebts } from "../services/debt.service.js";
import { findExpenseTemplate } from "../services/expense-templates.service.js";
import { recordActivity } from "../services/activity.service.js";

const router = Router({ mergeParams: true });
router.use(requireAuth);
const validId = (value) => typeof value === "string" && /^[1-9]\d*$/.test(value);
const invalid = (code, message) => ({ success: false, error: { code, message } });
const categories = new Set(["food", "groceries", "transport", "utilities", "rent", "entertainment", "household", "other"]);
function validExpenseDate(value) {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const [year, month, day] = value.split("-").map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));
  return date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day;
}

router.get("/export.csv", async (req, res) => {
  if (!validId(req.params.groupId)) return res.status(400).json(invalid("INVALID_GROUP_ID", "Group ID must be a positive integer"));
  const [rows] = await pool.execute(
    "SELECT e.description, e.amount_paise, e.category, e.notes, e.expense_date, e.split_type, payer.name AS payer_name FROM expenses e INNER JOIN group_members mine ON mine.group_id = e.group_id AND mine.user_id = ? INNER JOIN users payer ON payer.id = e.paid_by WHERE e.group_id = ? AND e.deleted_at IS NULL ORDER BY e.expense_date, e.id",
    [req.auth.userId, req.params.groupId],
  );
  if (!rows.length) {
    const [member] = await pool.execute("SELECT 1 FROM group_members WHERE group_id = ? AND user_id = ?", [req.params.groupId, req.auth.userId]);
    if (!member.length) return res.status(404).json(invalid("GROUP_NOT_FOUND", "Group not found"));
  }
  const quote = (value) => {
    let cell = String(value ?? "");
    if (/^[\s\u0000-\u001f]*[=+@-]/.test(cell)) cell = `'${cell}`;
    return `"${cell.replaceAll('"', '""')}"`;
  };
  const csv = ["Description,Amount (paise),Category,Notes,Date,Split type,Paid by", ...rows.map((row) => [row.description, String(row.amount_paise), row.category, row.notes, new Date(row.expense_date).toISOString().slice(0, 10), row.split_type, row.payer_name].map(quote).join(","))].join("\r\n");
  res.setHeader("Content-Type", "text/csv; charset=utf-8");
  res.setHeader("Content-Disposition", `attachment; filename="expenses-group-${req.params.groupId}.csv"`);
  res.send(`\uFEFF${csv}`);
});

router.get("/", async (req, res) => {
  if (!validId(req.params.groupId)) return res.status(400).json(invalid("INVALID_GROUP_ID", "Group ID must be a positive integer"));
  const [rows] = await pool.execute(
    "SELECT e.id, e.paid_by, e.created_by, e.description, e.amount_paise, e.split_type, e.template_key, e.category, e.notes, DATE_FORMAT(e.expense_date, '%Y-%m-%d') AS expense_date, e.created_at FROM expenses e INNER JOIN group_members gm ON gm.group_id = e.group_id AND gm.user_id = ? WHERE e.group_id = ? AND e.deleted_at IS NULL ORDER BY e.expense_date DESC, e.id DESC",
    [req.auth.userId, req.params.groupId],
  );
  if (!rows.length) {
    const [membership] = await pool.execute("SELECT 1 FROM group_members WHERE group_id = ? AND user_id = ?", [req.params.groupId, req.auth.userId]);
    if (!membership.length) return res.status(404).json(invalid("GROUP_NOT_FOUND", "Group not found"));
  }
  const splitByExpense = new Map(rows.map((row) => [String(row.id), []]));
  if (rows.length) {
    const placeholders = rows.map(() => "?").join(", ");
    const [splits] = await pool.execute(`SELECT expense_id, user_id, share_paise FROM splits WHERE expense_id IN (${placeholders}) ORDER BY user_id`, rows.map((row) => String(row.id)));
    for (const split of splits) splitByExpense.get(String(split.expense_id)).push({ userId: String(split.user_id), sharePaise: String(split.share_paise) });
  }
  res.json({ success: true, data: { expenses: rows.map((row) => ({ ...row, id: String(row.id), paid_by: String(row.paid_by), created_by: String(row.created_by), amount_paise: String(row.amount_paise), splits: splitByExpense.get(String(row.id)) })) } });
});

router.patch("/:expenseId", async (req, res) => {
  if (!validId(req.params.groupId) || !validId(req.params.expenseId)) return res.status(400).json(invalid("INVALID_ID", "Group and expense IDs must be positive integers"));
  const body = req.body || {};
  const template = body.templateKey == null ? null : findExpenseTemplate(body.templateKey);
  if (body.templateKey != null && !template) return res.status(400).json(invalid("INVALID_TEMPLATE", "Choose a supported expense template"));
  const description = (typeof body.description === "string" ? body.description.trim() : "") || template?.description || "";
  const payerId = body.paidBy == null ? String(req.auth.userId) : String(body.paidBy);
  const category = body.category == null ? "other" : typeof body.category === "string" && categories.has(body.category) ? body.category : undefined;
  const notes = body.notes == null ? null : typeof body.notes === "string" && body.notes.trim().length <= 1000 ? body.notes.trim() || null : undefined;
  const expenseDate = body.expenseDate == null ? null : validExpenseDate(body.expenseDate) ? body.expenseDate : undefined;
  if (category === undefined || notes === undefined || expenseDate === undefined) return res.status(400).json(invalid("INVALID_EXPENSE_DETAILS", "Choose a supported category, provide notes up to 1,000 characters, and enter a valid date"));
  if (!description || description.length > 255 || !validId(payerId)) return res.status(400).json(invalid("INVALID_EXPENSE", "Description and a valid payer are required"));
  let shares;
  try { shares = calculateShares({ amountPaise: body.amountPaise, splitType: body.splitType, participants: body.participants }); }
  catch (error) { return res.status(400).json(invalid(error.code || "INVALID_SPLIT", error.message)); }

  const connection = await pool.getConnection();
  try {
    await connection.beginTransaction();
    const [rows] = await connection.execute(
      "SELECT e.id, e.created_by, e.description, e.amount_paise, e.split_type, e.paid_by, e.template_key, e.category, e.notes, e.expense_date, gm.role FROM expenses e INNER JOIN group_members gm ON gm.group_id = e.group_id AND gm.user_id = ? WHERE e.id = ? AND e.group_id = ? AND e.deleted_at IS NULL FOR UPDATE",
      [req.auth.userId, req.params.expenseId, req.params.groupId],
    );
    if (!rows.length) {
      await connection.rollback();
      return res.status(404).json(invalid("EXPENSE_NOT_FOUND", "Expense not found"));
    }
    const existing = rows[0];
    if (String(existing.created_by) !== String(req.auth.userId) && existing.role !== "admin") {
      await connection.rollback();
      return res.status(403).json(invalid("FORBIDDEN", "Only the expense creator or a group admin can edit it"));
    }
    const memberCandidates = [...new Set([String(req.auth.userId), payerId, ...shares.map((share) => share.userId)])];
    const placeholders = memberCandidates.map(() => "?").join(", ");
    const [members] = await connection.execute(`SELECT user_id FROM group_members WHERE group_id = ? AND user_id IN (${placeholders}) FOR UPDATE`, [req.params.groupId, ...memberCandidates]);
    const memberIds = new Set(members.map((row) => String(row.user_id)));
    if (!memberIds.has(String(req.auth.userId))) {
      await connection.rollback();
      return res.status(404).json(invalid("GROUP_NOT_FOUND", "Group not found"));
    }
    if (!memberIds.has(payerId) || shares.some(({ userId }) => !memberIds.has(userId))) {
      await connection.rollback();
      return res.status(400).json(invalid("INVALID_PARTICIPANT", "Payer and split participants must be group members"));
    }
    const [previousSplits] = await connection.execute("SELECT user_id, share_paise FROM splits WHERE expense_id = ? ORDER BY user_id FOR UPDATE", [req.params.expenseId]);
    const before = {
      description: existing.description, amountPaise: String(existing.amount_paise), splitType: existing.split_type,
      paidBy: String(existing.paid_by), templateKey: existing.template_key, category: existing.category, notes: existing.notes,
      splits: previousSplits.map((split) => ({ userId: String(split.user_id), sharePaise: String(split.share_paise) })),
    };
    await connection.execute(
      "UPDATE expenses SET paid_by = ?, description = ?, amount_paise = ?, split_type = ?, template_key = ?, category = ?, notes = ?, expense_date = COALESCE(?, expense_date) WHERE id = ? AND group_id = ?",
      [payerId, description, String(body.amountPaise), body.splitType, template?.key || null, category, notes, expenseDate, req.params.expenseId, req.params.groupId],
    );
    await connection.execute("DELETE FROM splits WHERE expense_id = ?", [req.params.expenseId]);
    for (const share of shares) {
      await connection.execute("INSERT INTO splits (expense_id, user_id, share_paise) VALUES (?, ?, ?)", [req.params.expenseId, share.userId, share.sharePaise]);
    }
    await recordActivity(connection, { groupId: req.params.groupId, userId: req.auth.userId, action: "expense.updated", entityType: "expense", entityId: req.params.expenseId, before, after: { description, amountPaise: String(body.amountPaise), splitType: body.splitType, paidBy: payerId, templateKey: template?.key || null, category, notes, splits: shares } });
    await connection.commit();
    res.json({ success: true, data: { expense: { id: String(req.params.expenseId), groupId: req.params.groupId, description, amountPaise: String(body.amountPaise), splitType: body.splitType, paidBy: payerId, templateKey: template?.key || null, shares } } });
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally { connection.release(); }
});

router.post("/", async (req, res) => {
  if (!validId(req.params.groupId)) return res.status(400).json(invalid("INVALID_GROUP_ID", "Group ID must be a positive integer"));
  const body = req.body || {};
  const template = body.templateKey == null ? null : findExpenseTemplate(body.templateKey);
  if (body.templateKey != null && !template) return res.status(400).json(invalid("INVALID_TEMPLATE", "Choose a supported expense template"));
  const description = (typeof body.description === "string" ? body.description.trim() : "") || template?.description || "";
  const payerId = body.paidBy == null ? String(req.auth.userId) : String(body.paidBy);
  const category = body.category == null ? "other" : typeof body.category === "string" && categories.has(body.category) ? body.category : undefined;
  const notes = body.notes == null ? null : typeof body.notes === "string" && body.notes.trim().length <= 1000 ? body.notes.trim() || null : undefined;
  const expenseDate = body.expenseDate == null ? null : validExpenseDate(body.expenseDate) ? body.expenseDate : undefined;
  if (category === undefined || notes === undefined || expenseDate === undefined) return res.status(400).json(invalid("INVALID_EXPENSE_DETAILS", "Choose a supported category, provide notes up to 1,000 characters, and enter a valid date"));
  if (!description || description.length > 255 || !validId(payerId)) return res.status(400).json(invalid("INVALID_EXPENSE", "Description and a valid payer are required"));
  let shares;
  try { shares = calculateShares({ amountPaise: body.amountPaise, splitType: body.splitType, participants: body.participants }); }
  catch (error) { return res.status(400).json(invalid(error.code || "INVALID_SPLIT", error.message)); }
  const connection = await pool.getConnection();
  try {
    await connection.beginTransaction();
    const memberCandidates = [...new Set([String(req.auth.userId), payerId, ...shares.map((share) => share.userId)])];
    const placeholders = memberCandidates.map(() => "?").join(", ");
    const [members] = await connection.execute(`SELECT user_id FROM group_members WHERE group_id = ? AND user_id IN (${placeholders}) FOR UPDATE`, [req.params.groupId, ...memberCandidates]);
    const memberIds = new Set(members.map((row) => String(row.user_id)));
    if (!memberIds.has(String(req.auth.userId))) {
      await connection.rollback();
      return res.status(404).json(invalid("GROUP_NOT_FOUND", "Group not found"));
    }
    if (!memberIds.has(payerId) || shares.some(({ userId }) => !memberIds.has(userId))) {
      await connection.rollback();
      return res.status(400).json(invalid("INVALID_PARTICIPANT", "Payer and split participants must be group members"));
    }
    const [created] = await connection.execute(
      "INSERT INTO expenses (group_id, paid_by, created_by, description, amount_paise, split_type, template_key, category, notes, expense_date) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, COALESCE(?, CURRENT_TIMESTAMP))",
      [req.params.groupId, payerId, req.auth.userId, description, String(body.amountPaise), body.splitType, template?.key || null, category, notes, expenseDate],
    );
    for (const share of shares) {
      await connection.execute("INSERT INTO splits (expense_id, user_id, share_paise) VALUES (?, ?, ?)", [created.insertId, share.userId, share.sharePaise]);
    }
    await recordActivity(connection, { groupId: req.params.groupId, userId: req.auth.userId, action: "expense.created", entityType: "expense", entityId: created.insertId, after: { description, amountPaise: String(body.amountPaise), splitType: body.splitType, paidBy: payerId, category, notes } });
    await connection.commit();
    res.status(201).json({ success: true, data: { expense: { id: String(created.insertId), groupId: req.params.groupId, paidBy: payerId, createdBy: String(req.auth.userId), description, amountPaise: String(body.amountPaise), splitType: body.splitType, shares } } });
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally { connection.release(); }
});

router.delete("/:expenseId", async (req, res) => {
  if (!validId(req.params.groupId) || !validId(req.params.expenseId)) return res.status(400).json(invalid("INVALID_ID", "Group and expense IDs must be positive integers"));
  const connection = await pool.getConnection();
  try {
    await connection.beginTransaction();
    const [rows] = await connection.execute(
      "SELECT e.id, e.created_by, e.description, gm.role FROM expenses e INNER JOIN group_members gm ON gm.group_id = e.group_id AND gm.user_id = ? WHERE e.id = ? AND e.group_id = ? AND e.deleted_at IS NULL FOR UPDATE",
      [req.auth.userId, req.params.expenseId, req.params.groupId],
    );
    if (!rows.length) {
      await connection.rollback();
      return res.status(404).json(invalid("EXPENSE_NOT_FOUND", "Expense not found"));
    }
    if (String(rows[0].created_by) !== String(req.auth.userId) && rows[0].role !== "admin") {
      await connection.rollback();
      return res.status(403).json(invalid("FORBIDDEN", "Only the expense creator or a group admin can remove it"));
    }
    await connection.execute("UPDATE expenses SET deleted_at = CURRENT_TIMESTAMP WHERE id = ? AND group_id = ?", [req.params.expenseId, req.params.groupId]);
    await recordActivity(connection, { groupId: req.params.groupId, userId: req.auth.userId, action: "expense.deleted", entityType: "expense", entityId: req.params.expenseId, before: { description: rows[0].description }, after: { deleted: true } });
    await connection.commit();
    res.json({ success: true, data: { deleted: true } });
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally { connection.release(); }
});

router.get("/balances", async (req, res) => {
  if (!validId(req.params.groupId)) return res.status(400).json(invalid("INVALID_GROUP_ID", "Group ID must be a positive integer"));
  const [authorized] = await pool.execute("SELECT 1 FROM group_members WHERE group_id = ? AND user_id = ?", [req.params.groupId, req.auth.userId]);
  if (!authorized.length) return res.status(404).json(invalid("GROUP_NOT_FOUND", "Group not found"));
  const [rows] = await pool.execute(
    "SELECT gm.user_id, u.name, COALESCE(paid.total, 0) AS paid_paise, COALESCE(owed.total, 0) AS owed_paise FROM group_members gm INNER JOIN users u ON u.id = gm.user_id LEFT JOIN (SELECT paid_by, SUM(amount_paise) AS total FROM expenses WHERE group_id = ? AND deleted_at IS NULL GROUP BY paid_by) paid ON paid.paid_by = gm.user_id LEFT JOIN (SELECT s.user_id, SUM(s.share_paise) AS total FROM splits s INNER JOIN expenses e ON e.id = s.expense_id WHERE e.group_id = ? AND e.deleted_at IS NULL GROUP BY s.user_id) owed ON owed.user_id = gm.user_id WHERE gm.group_id = ? ORDER BY gm.user_id",
    [req.params.groupId, req.params.groupId, req.params.groupId],
  );
  const [settlements] = await pool.execute("SELECT from_user, to_user, amount_paise FROM settlements WHERE group_id = ? AND status = 'confirmed'", [req.params.groupId]);
  const settled = new Map();
  for (const item of settlements) {
    const amount = BigInt(item.amount_paise);
    settled.set(String(item.from_user), (settled.get(String(item.from_user)) || 0n) + amount);
    settled.set(String(item.to_user), (settled.get(String(item.to_user)) || 0n) - amount);
  }
  const balances = rows.map((row) => {
    const userId = String(row.user_id);
    return { userId, name: row.name, paidPaise: String(row.paid_paise), owedPaise: String(row.owed_paise), netPaise: (BigInt(row.paid_paise) - BigInt(row.owed_paise) + (settled.get(userId) || 0n)).toString() };
  });
  res.json({ success: true, data: { balances } });
});

router.get("/debt-plan", async (req, res) => {
  if (!validId(req.params.groupId)) return res.status(400).json(invalid("INVALID_GROUP_ID", "Group ID must be a positive integer"));
  const [authorized] = await pool.execute("SELECT 1 FROM group_members WHERE group_id = ? AND user_id = ?", [req.params.groupId, req.auth.userId]);
  if (!authorized.length) return res.status(404).json(invalid("GROUP_NOT_FOUND", "Group not found"));
  const [rows] = await pool.execute(
    "SELECT gm.user_id, COALESCE(paid.total, 0) AS paid_paise, COALESCE(owed.total, 0) AS owed_paise FROM group_members gm LEFT JOIN (SELECT paid_by, SUM(amount_paise) AS total FROM expenses WHERE group_id = ? AND deleted_at IS NULL GROUP BY paid_by) paid ON paid.paid_by = gm.user_id LEFT JOIN (SELECT s.user_id, SUM(s.share_paise) AS total FROM splits s INNER JOIN expenses e ON e.id = s.expense_id WHERE e.group_id = ? AND e.deleted_at IS NULL GROUP BY s.user_id) owed ON owed.user_id = gm.user_id WHERE gm.group_id = ? ORDER BY gm.user_id",
    [req.params.groupId, req.params.groupId, req.params.groupId],
  );
  const [settlements] = await pool.execute("SELECT from_user, to_user, amount_paise FROM settlements WHERE group_id = ? AND status IN ('pending', 'confirmed')", [req.params.groupId]);
  const reserved = new Map();
  for (const item of settlements) {
    const amount = BigInt(item.amount_paise);
    reserved.set(String(item.from_user), (reserved.get(String(item.from_user)) || 0n) + amount);
    reserved.set(String(item.to_user), (reserved.get(String(item.to_user)) || 0n) - amount);
  }
  const balances = rows.map((row) => {
    const userId = String(row.user_id);
    return { userId, netPaise: (BigInt(row.paid_paise) - BigInt(row.owed_paise) + (reserved.get(userId) || 0n)).toString() };
  });
  res.json({ success: true, data: { payments: simplifyDebts(balances) } });
});

export default router;
