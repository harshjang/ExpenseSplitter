import { Router } from "express";
import { createHash } from "node:crypto";
import pool from "../config/database.js";
import { requireAuth } from "../middleware/auth.js";
import { recordActivity } from "../services/activity.service.js";

const router = Router();
const fail = (res, status, code, message) => res.status(status).json({ success: false, error: { code, message } });
const hashToken = (token) => createHash("sha256").update(token, "utf8").digest("hex");
const tokenPattern = /^[a-f0-9]{64}$/;

router.get("/:token", async (req, res) => {
  if (!tokenPattern.test(req.params.token)) return fail(res, 404, "INVITATION_NOT_FOUND", "Invitation is invalid, expired, or revoked");
  const [rows] = await pool.execute("SELECT gi.id, gi.expires_at, g.name AS group_name FROM group_invitations gi INNER JOIN `groups` g ON g.id = gi.group_id WHERE gi.token_hash = ? AND gi.revoked_at IS NULL AND gi.expires_at > CURRENT_TIMESTAMP", [hashToken(req.params.token)]);
  if (!rows.length) return fail(res, 404, "INVITATION_NOT_FOUND", "Invitation is invalid, expired, or revoked");
  res.json({ success: true, data: { invitation: { groupName: rows[0].group_name, expiresAt: rows[0].expires_at } } });
});

router.post("/:token/accept", requireAuth, async (req, res) => {
  if (!tokenPattern.test(req.params.token)) return fail(res, 404, "INVITATION_NOT_FOUND", "Invitation is invalid, expired, or revoked");
  const connection = await pool.getConnection();
  try {
    await connection.beginTransaction();
    const [rows] = await connection.execute("SELECT gi.id, gi.group_id, gi.expires_at, gi.revoked_at, g.name FROM group_invitations gi INNER JOIN `groups` g ON g.id = gi.group_id WHERE gi.token_hash = ? FOR UPDATE", [hashToken(req.params.token)]);
    if (!rows.length || rows[0].revoked_at || new Date(rows[0].expires_at).getTime() <= Date.now()) {
      await connection.rollback();
      return fail(res, 404, "INVITATION_NOT_FOUND", "Invitation is invalid, expired, or revoked");
    }
    const invite = rows[0];
    const [existing] = await connection.execute("SELECT 1 FROM group_members WHERE group_id = ? AND user_id = ? FOR UPDATE", [invite.group_id, req.auth.userId]);
    if (existing.length) {
      await connection.rollback();
      return fail(res, 409, "ALREADY_A_MEMBER", "You are already a member of this group");
    }
    await connection.execute("INSERT INTO group_members (group_id, user_id, role) VALUES (?, ?, 'member')", [invite.group_id, req.auth.userId]);
    await connection.execute("INSERT INTO group_invitation_acceptances (invitation_id, user_id) VALUES (?, ?)", [invite.id, req.auth.userId]);
    await recordActivity(connection, { groupId: invite.group_id, userId: req.auth.userId, action: "invitation.accepted", entityType: "invitation", entityId: invite.id, after: { groupName: invite.name } });
    await connection.commit();
    res.status(201).json({ success: true, data: { group: { id: String(invite.group_id), name: invite.name } } });
  } catch (error) {
    await connection.rollback();
    if (error.code === "ER_DUP_ENTRY") return fail(res, 409, "ALREADY_A_MEMBER", "You are already a member of this group");
    throw error;
  } finally { connection.release(); }
});

export default router;
