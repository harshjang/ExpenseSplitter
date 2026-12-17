import express from "express";
import cors from "cors";
import helmet from "helmet";
import healthRoutes from "./routes/health.routes.js";
import { env } from "./config/env.js";

const app = express();

app.use(helmet());
app.use(cors({ origin: env.corsOrigin.split(",").map((origin) => origin.trim()) }));
app.use(express.json({ limit: "32kb" }));

app.get("/", (req, res) => {
  res.json({ name: "ExpenseSplitter API", version: "1.0.0", status: "running" });
});

app.use("/api/health", healthRoutes);

app.use((req, res) => {
  res.status(404).json({ success: false, error: { code: "NOT_FOUND", message: "Route not found" } });
});

app.use((error, req, res, next) => {
  if (res.headersSent) return next(error);
  const malformedJson = error instanceof SyntaxError && error.status === 400 && "body" in error;
  const tooLarge = error.status === 413;
  const status = malformedJson ? 400 : tooLarge ? 413 : 500;
  const code = malformedJson ? "INVALID_JSON" : tooLarge ? "REQUEST_TOO_LARGE" : "INTERNAL_ERROR";
  if (status === 500) console.error("Unhandled request error:", error.message);
  res.status(status).json({ success: false, error: { code, message: status === 500 ? "An unexpected error occurred" : error.message } });
});

export default app;
