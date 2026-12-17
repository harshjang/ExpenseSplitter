import jwt from "jsonwebtoken";
import { env } from "../config/env.js";

export function requireAuth(req, res, next) {
  const value = req.get("authorization") || "";
  const match = /^Bearer ([A-Za-z0-9._-]+)$/.exec(value);
  if (!match) return res.status(401).json({ success: false, error: { code: "UNAUTHENTICATED", message: "Authentication required" } });
  try {
    const payload = jwt.verify(match[1], env.jwtSecret, { algorithms: ["HS256"], issuer: "expensesplitter", audience: "expensesplitter-api" });
    if (!/^\d+$/.test(payload.sub || "")) throw new Error("Invalid subject");
    req.auth = { userId: payload.sub };
    next();
  } catch {
    res.status(401).json({ success: false, error: { code: "INVALID_TOKEN", message: "The access token is invalid or expired" } });
  }
}
