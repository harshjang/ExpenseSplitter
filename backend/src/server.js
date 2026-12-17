import "dotenv/config";
import app from "./app.js";
import pool from "./config/database.js";
import { env } from "./config/env.js";

const server = app.listen(env.port, () => console.log(`ExpenseSplitter API listening on port ${env.port}`));
server.requestTimeout = 30000;
server.headersTimeout = 35000;
server.keepAliveTimeout = 5000;

let shuttingDown = false;
const shutdown = (signal) => {
  if (shuttingDown) return;
  shuttingDown = true;
  console.log(`Received ${signal}; closing server`);
  const timer = setTimeout(() => {
    console.error("Graceful shutdown timed out");
    process.exit(1);
  }, env.shutdownTimeoutMs).unref();
  server.close(async (error) => {
    clearTimeout(timer);
    try {
      await pool.end();
      if (error) throw error;
      process.exitCode = 0;
    } catch (closeError) {
      console.error("Shutdown failed:", closeError.message);
      process.exitCode = 1;
    }
  });
};

process.on("SIGINT", () => shutdown("SIGINT"));
process.on("SIGTERM", () => shutdown("SIGTERM"));
