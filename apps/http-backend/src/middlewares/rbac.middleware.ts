import type { NextFunction, Request, Response } from "express";
import type { UserRole } from "@bidbridge/db";
import { AppError } from "../utils/AppError.js";

export function requireRole(...allowedRoles: UserRole[]) {
  return (req: Request, _res: Response, next: NextFunction) => {
    if (!req.user) {
      throw new AppError(401, "Unauthorized");
    }

    if (!allowedRoles.includes(req.user.role)) {
      throw new AppError(403, "Forbidden: insufficient role permissions");
    }

    next();
  };
}
