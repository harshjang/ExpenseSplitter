import { Router } from "express";
import pool from "../config/database.js";

const router = Router();

router.get("/", async (req, res) => {
  try {
    await pool.query("SELECT 1");

    res.status(200).json({
      success: true,
      message: "ExpenseSplitter API is running",
      services: {
        api: "healthy",
        database: "connected",
      },
      timestamp: new Date().toISOString(),
    });
  } catch (error) {
    console.error("Health check failed:", error.message);

    res.status(503).json({
      success: false,
      message: "Service unavailable",
      services: {
        api: "healthy",
        database: "disconnected",
      },
    });
  }
});

export default router;
