import express from "express";
import cors from "cors";
import helmet from "helmet";
import healthRoutes from "./routes/health.routes.js";

const app = express();

app.use(helmet());
app.use(cors());
app.use(express.json());

app.get("/", (req, res) => {
  res.json({
    name: "ExpenseSplitter API",
    version: "1.0.0",
    status: "running",
  });
});

app.use("/api/health", healthRoutes);

export default app;
