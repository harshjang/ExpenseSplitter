import { Router } from "express";
import { rateLimit } from "express-rate-limit";
import pool from "../config/database.js";
import { register, login } from "../services/auth.service.js";
import { requireAuth } from "../middleware/auth.js";
import { env } from "../config/env.js";
import { createHash, randomBytes } from "node:crypto";
import bcrypt from "bcryptjs";
import { sendPasswordResetEmail } from "../services/email.service.js";

const router = Router();
const authLimiter = rateLimit({ windowMs: 15 * 60 * 1000, limit: env.authRateLimit, standardHeaders: "draft-8", legacyHeaders: false, message: { success: false, error: { code: "RATE_LIMITED", message: "Too many sign-in or registration attempts from this network. Wait 15 minutes before trying again. The limit helps protect every account." } } });
const recoveryLimiter = rateLimit({ windowMs: 15 * 60 * 1000, limit: 5, standardHeaders: "draft-8", legacyHeaders: false, message: { success: false, error: { code: "RECOVERY_RATE_LIMITED", message: "Too many recovery attempts. Wait 15 minutes before requesting another link." } } });
const recoveryMessage = "If an account exists for that email, a password reset link will be sent.";

router.post("/password-reset/request", recoveryLimiter, async (req, res) => {
  const email = typeof req.body?.email === "string" ? req.body.email.trim().toLowerCase() : "";
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 254) {
    return res.status(200).json({ success: true, data: { message: recoveryMessage } });
  }
  const [users] = await pool.execute("SELECT id, email FROM users WHERE email = ?", [email]);
  if (users.length) {
    const rawToken = randomBytes(32).toString("hex");
    const tokenHash = createHash("sha256").update(rawToken).digest("hex");
    const connection = await pool.getConnection();
    try {
      await connection.beginTransaction();
      const [lockedUsers] = await connection.execute("SELECT id FROM users WHERE id = ? FOR UPDATE", [users[0].id]);
      if (lockedUsers.length) {
        await connection.execute("UPDATE password_reset_tokens SET used_at = CURRENT_TIMESTAMP WHERE user_id = ? AND used_at IS NULL", [users[0].id]);
        await connection.execute("INSERT INTO password_reset_tokens (user_id, token_hash, expires_at) VALUES (?, ?, DATE_ADD(CURRENT_TIMESTAMP, INTERVAL 30 MINUTE))", [users[0].id, tokenHash]);
      }
      await connection.commit();
    } catch (error) { await connection.rollback(); throw error; }
    finally { connection.release(); }
    const baseUrl = (process.env.PASSWORD_RESET_BASE_URL || "http://localhost:5173").replace(/\/$/, "");
    try {
      await sendPasswordResetEmail({ email: users[0].email, resetUrl: `${baseUrl}/reset-password/${rawToken}`, expiresMinutes: 30 });
    } catch (error) {
      // The response stays generic; production email configuration is a deployment prerequisite.
      console.error(JSON.stringify({ event: "password_reset_delivery_unavailable", code: error.code || "EMAIL_ERROR" }));
    }
  }
  res.status(200).json({ success: true, data: { message: recoveryMessage } });
});

router.post("/password-reset/complete", recoveryLimiter, async (req, res) => {
  const { token, password } = req.body || {};
  if (typeof token !== "string" || !/^[a-f0-9]{64}$/.test(token) || typeof password !== "string" || Buffer.byteLength(password, "utf8") < 10 || Buffer.byteLength(password, "utf8") > 72) {
    return res.status(400).json({ success: false, error: { code: "INVALID_RESET", message: "Use a valid reset link and a password between 10 and 72 bytes." } });
  }
  const passwordHash = await bcrypt.hash(password, 12);
  const connection = await pool.getConnection();
  try {
    await connection.beginTransaction();
    const tokenHash = createHash("sha256").update(token).digest("hex");
    const [rows] = await connection.execute("SELECT id, user_id FROM password_reset_tokens WHERE token_hash = ? AND used_at IS NULL AND expires_at > CURRENT_TIMESTAMP FOR UPDATE", [tokenHash]);
    if (!rows.length) {
      await connection.rollback();
      return res.status(400).json({ success: false, error: { code: "INVALID_RESET", message: "This reset link is invalid, expired or already used. Request a new link." } });
    }
    await connection.execute("UPDATE users SET password_hash = ? WHERE id = ?", [passwordHash, rows[0].user_id]);
    await connection.execute("UPDATE password_reset_tokens SET used_at = CURRENT_TIMESTAMP WHERE id = ?", [rows[0].id]);
    await connection.execute("UPDATE password_reset_tokens SET used_at = CURRENT_TIMESTAMP WHERE user_id = ? AND used_at IS NULL", [rows[0].user_id]);
    await connection.commit();
    res.json({ success: true, data: { message: "Password updated. You can now sign in." } });
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally { connection.release(); }
});

router.post("/register", authLimiter, async (req, res) => {
  const result = await register(req.body);
  res.status(201).json({ success: true, data: result });
});

router.post("/login", authLimiter, async (req, res) => {
  const result = await login(req.body);
  res.status(200).json({ success: true, data: result });
});

router.post("/logout", requireAuth, (req, res) => res.status(200).json({ success: true, data: { message: "Signed out. Discard the access token." } }));

router.get("/me", requireAuth, async (req, res) => {
  const [rows] = await pool.execute("SELECT id, name, email, upi_id, created_at FROM users WHERE id = ?", [req.auth.userId]);
  if (!rows.length) return res.status(401).json({ success: false, error: { code: "UNAUTHENTICATED", message: "Authentication required" } });
  res.json({ success: true, data: { user: rows[0] } });
});

router.patch("/me", requireAuth, async (req, res) => {
  const { name, upiId } = req.body || {};
  if (Object.keys(req.body || {}).some((key) => !["name", "upiId"].includes(key))) {
    return res.status(400).json({ success: false, error: { code: "INVALID_INPUT", message: "Only name and upiId can be updated" } });
  }
  if (name !== undefined && (typeof name !== "string" || name.trim().length < 1 || name.trim().length > 100)) {
    return res.status(400).json({ success: false, error: { code: "INVALID_INPUT", message: "Name must contain 1 to 100 characters" } });
  }
  if (upiId !== undefined && upiId !== null && (typeof upiId !== "string" || upiId.trim().length > 100 || !/^[A-Za-z0-9._-]{2,64}@[A-Za-z0-9.-]{2,35}$/.test(upiId.trim()))) {
    return res.status(400).json({ success: false, error: { code: "INVALID_UPI_ID", message: "Enter a valid UPI ID" } });
  }
  const fields = [];
  const values = [];
  if (name !== undefined) { fields.push("name = ?"); values.push(name.trim()); }
  if (upiId !== undefined) { fields.push("upi_id = ?"); values.push(upiId === null ? null : upiId.trim()); }
  if (fields.length) {
    try { await pool.execute(`UPDATE users SET ${fields.join(", ")} WHERE id = ?`, [...values, req.auth.userId]); }
    catch (error) {
      if (error.code === "ER_DUP_ENTRY") return res.status(409).json({ success: false, error: { code: "UPI_ID_IN_USE", message: "That UPI ID is already linked to another account" } });
      throw error;
    }
  }
  const [rows] = await pool.execute("SELECT id, name, email, upi_id, created_at FROM users WHERE id = ?", [req.auth.userId]);
  res.json({ success: true, data: { user: rows[0] } });
});

export default router;

