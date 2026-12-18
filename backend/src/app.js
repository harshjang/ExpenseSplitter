import express from "express";
import cors from "cors";
import helmet from "helmet";
import { randomUUID } from "node:crypto";
import healthRoutes from "./routes/health.routes.js";
import authRoutes from "./routes/auth.routes.js";
import groupsRoutes from "./routes/groups.routes.js";
import invitationsRoutes from "./routes/invitations.routes.js";
import { env } from "./config/env.js";

const app = express();
app.use((req, res, next) => {
  req.requestId = randomUUID();
  res.setHeader("X-Request-Id", req.requestId);
  next();
});
app.use(helmet());
app.use(cors({ origin: env.corsOrigin.split(",").map((origin) => origin.trim()) }));
app.use(express.json({ limit: "32kb" }));
app.get("/", (req, res) => res.json({ name: "ExpenseSplitter API", version: "1.0.0", status: "running" }));
app.use("/api/health", healthRoutes);
app.use("/api/auth", authRoutes);
app.use("/api/invitations", invitationsRoutes);
app.use("/api/groups", groupsRoutes);
app.use((req, res) => res.status(404).json({ success: false, error: { code: "NOT_FOUND", message: "Route not found" } }));
app.use((error, req, res, next) => {
  if (res.headersSent) return next(error);
  const status = Number.isInteger(error.status) && error.status >= 400 && error.status < 500 ? error.status : 500;
  const malformedJson = error instanceof SyntaxError && error.status === 400 && "body" in error;
  const finalStatus = malformedJson ? 400 : status === 500 && error.status === 413 ? 413 : status;
  const code = malformedJson ? "INVALID_JSON" : error.code || (finalStatus === 500 ? "INTERNAL_ERROR" : "REQUEST_ERROR");
  if (finalStatus >= 500) {
    console.error(JSON.stringify({
      event: "request_error",
      requestId: req.requestId,
      method: req.method,
      path: req.path,
      status: finalStatus,
      code,
      errorName: error.name,
      errorCode: error.code,
      message: error.message,
      stack: error.stack,
    }));
  }
  res.status(finalStatus).json({ success: false, error: { code, message: finalStatus === 500 ? "An unexpected error occurred" : error.message } });
});
export default app;
