import dotenv from "dotenv";
import app from "./app.js";
import pool from "./config/database.js";

dotenv.config();

const PORT = process.env.PORT || 5000;

const server = app.listen(PORT, () => {
  console.log(`ExpenseSplitter API running at http://localhost:${PORT}`);
});

const shutdown = async () => {
  console.log("Shutting down server...");

  server.close(async () => {
    await pool.end();
    console.log("Database connections closed.");
    process.exit(0);
  });
};

process.on("SIGINT", shutdown);
process.on("SIGTERM", shutdown);
