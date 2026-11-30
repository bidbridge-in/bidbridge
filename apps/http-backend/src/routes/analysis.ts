import type { NextFunction, Request, Response } from "express";
import { Router } from "express";
import { authMiddleware } from "../middlewares/auth.middleware.js";
import { AppError } from "../utils/AppError.js";
import { AnalysisController } from "../analysis/analysis.controller.js";

// shortcut: in-memory per-user sliding window limiter for single-instance prototype; move to Redis in multi-instance prod.
const analysisHits = new Map<string, number[]>();
const WINDOW_MS = 60_000;
const MAX_REQUESTS_PER_WINDOW = 10;

function analysisRateLimit(req: Request, _res: Response, next: NextFunction) {
  const key = req.user?.id ?? req.ip ?? "anon";
  const now = Date.now();
  const recent = (analysisHits.get(key) ?? []).filter(
    (ts) => now - ts < WINDOW_MS,
  );
  if (recent.length >= MAX_REQUESTS_PER_WINDOW) {
    throw new AppError(
      429,
      "Too many AI analysis requests; please retry after a minute",
    );
  }
  recent.push(now);
  analysisHits.set(key, recent);
  next();
}

const router: Router = Router();

router.use(authMiddleware);

router.post("/tender/:opportunityId", analysisRateLimit, AnalysisController.trigger);
router.get("/tender/:opportunityId", AnalysisController.get);

export default router;
