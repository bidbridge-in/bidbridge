import type { NextFunction, Request, Response } from "express";
import jwt from "jsonwebtoken";
import { prisma, type UserRole } from "@bidbridge/db";
import { env } from "../utils/env.js";

interface JwtPayload {
  sub?: string;
  role?: UserRole;
}

export async function authMiddleware(
  req: Request,
  res: Response,
  next: NextFunction,
) {
  try {
    const token = req.cookies?.token as string | undefined;
    if (!token) {
      return res.status(401).json({ status: "error", message: "Unauthorized" });
    }

    const decoded = jwt.verify(token, env.JWT_SECRET) as JwtPayload;
    if (!decoded.sub) {
      return res.status(401).json({ status: "error", message: "Unauthorized" });
    }

    const user = await prisma.user.findUnique({
      where: { id: decoded.sub },
      select: { id: true, role: true, isActive: true },
    });

    if (!user || !user.isActive) {
      return res.status(401).json({ status: "error", message: "Unauthorized" });
    }

    req.user = {
      id: user.id,
      role: user.role,
    };
    return next();
  } catch {
    return res.status(401).json({ status: "error", message: "Unauthorized" });
  }
}
