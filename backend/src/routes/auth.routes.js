import { Router } from "express";
import { rateLimit } from "express-rate-limit";
import pool from "../config/database.js";
import { register, login } from "../services/auth.service.js";
import { requireAuth } from "../middleware/auth.js";
import { env } from "../config/env.js";

const router = Router();
const authLimiter = rateLimit({ windowMs: 15 * 60 * 1000, limit: env.authRateLimit, standardHeaders: "draft-8", legacyHeaders: false, message: { success: false, error: { code: "RATE_LIMITED", message: "Too many sign-in or registration attempts from this network. Wait 15 minutes before trying again. The limit helps protect every account." } } });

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

