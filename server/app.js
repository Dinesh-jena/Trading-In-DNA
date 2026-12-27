import express from "express";
import cors from "cors";
import path from "path";
import { fileURLToPath } from "url";

import authRoutes from "./routes/auth.routes.js";
import journalRoutes from "./routes/journal.routes.js";
import notificationRoutes from "./routes/notification.routes.js";
import marketRoutes from "./routes/market.routes.js";
import signalRoutes from "./routes/signal.routes.js";
import adminRoutes from "./routes/admin.routes.js";
import ownerRoutes from "./routes/owner.routes.js";
import analystRoutes from "./routes/analyst.routes.js";
import chartLevelRoutes from "./routes/chartLevel.routes.js";
import errorHandler from "./middleware/errorHandler.js";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();

app.use(cors({
  origin: process.env.CLIENT_URL || "http://localhost:5173",
  credentials: true,
}));
app.use(express.json({ limit: "1mb" }));
app.use(express.urlencoded({ extended: true }));

// Static (local proof uploads etc.)
app.use("/uploads", express.static(path.join(__dirname, "uploads")));

app.get("/api/health", (_req, res) => {
  res.json({ status: "ok", service: "trading-in-dna-api" });
});

app.use("/api/auth", authRoutes);
app.use("/api/journal", journalRoutes);
app.use("/api/notifications", notificationRoutes);
app.use("/api/market", marketRoutes);
app.use("/api/signals", signalRoutes);
app.use("/api/admin", adminRoutes);
app.use("/api/owner", ownerRoutes);
app.use("/api/analysts", analystRoutes);
app.use("/api/chart-levels", chartLevelRoutes);

// 404
app.use((req, res) => {
  res.status(404).json({ message: `Route not found: ${req.method} ${req.originalUrl}` });
});

app.use(errorHandler);

export default app;