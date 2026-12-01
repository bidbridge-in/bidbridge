import express from "express";
import cors from "cors";
import cookieParser from "cookie-parser";
import { env } from "./utils/env.js";
import { errorMiddleware } from "./middlewares/error.middleware.js";
import authRoutes from "./routes/auth.js";
import profileRoutes from "./routes/profiles.js";
import directoryRoutes from "./routes/directory.js";
import documentRoutes from "./routes/documents.js";
import opportunityRoutes from "./routes/opportunities.js";
import analysisRoutes from "./routes/analysis.js";
import eligibilityRoutes from "./routes/eligibility.js";
import proposalRoutes from "./routes/proposals.js";
import adminRoutes from "./routes/admin.js";

const app = express();

app.use(
  cors({
    origin: env.CORS_ORIGIN,
    credentials: true,
  }),
);
app.use(express.json({ limit: "1mb" }));
app.use(express.urlencoded({ extended: true }));
app.use(cookieParser());

app.get("/health", (_req, res) => {
  res.json({ status: "ok", service: "http-backend" });
});

app.use("/api/auth", authRoutes);
app.use("/api/profiles", profileRoutes);
app.use("/api/directory", directoryRoutes);
app.use("/api/documents", documentRoutes);
app.use("/api/opportunities", opportunityRoutes);
app.use("/api/analysis", analysisRoutes);
app.use("/api/eligibility", eligibilityRoutes);
app.use("/api/proposals", proposalRoutes);
app.use("/api/admin", adminRoutes);

app.use(errorMiddleware);

app.listen(env.PORT, () => {
  console.log(`HTTP Backend listening on http://localhost:${env.PORT}`);
});
