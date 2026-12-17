import { Router } from "express";
import pool from "../config/database.js";

const router = Router();

router.get("/", (req, res) => {
  res.status(200).json({ success: true, services: { api: "healthy" }, timestamp: new Date().toISOString() });
});

router.get("/ready", async (req, res) => {
  try {
    await pool.query("SELECT 1");
    res.status(200).json({ success: true, services: { api: "healthy", database: "connected" }, timestamp: new Date().toISOString() });
  } catch (error) {
    console.error(JSON.stringify({ event: "database_readiness_failed", code: error.code, errorName: error.name, message: error.message }));
    res.status(503).json({ success: false, error: { code: "NOT_READY", message: "Service unavailable" }, services: { api: "healthy", database: "disconnected" } });
  }
});

export default router;
