import type { Request, Response } from "express";
import { loginSchema, signupSchema } from "@bidbridge/shared";
import { AuthService } from "./auth.service.js";
import { AppError } from "../utils/AppError.js";
import { env } from "../utils/env.js";
import { parseOrThrow } from "../utils/validate.js";

const COOKIE_MAX_AGE_MS = 7 * 24 * 60 * 60 * 1000;

function getCookieOptions() {
  return {
    httpOnly: true,
    secure: env.NODE_ENV === "production",
    sameSite: "lax" as const,
    maxAge: COOKIE_MAX_AGE_MS,
  };
}

export class AuthController {
  static async register(req: Request, res: Response) {
    const data = parseOrThrow(signupSchema, req.body);

    const existing = await AuthService.findByEmail(data.email);
    if (existing) {
      throw new AppError(409, "An account with this email already exists");
    }

    const user = await AuthService.createUser(data);
    const token = AuthService.createToken(user.id, user.role);

    res.cookie("token", token, getCookieOptions());

    return res.status(201).json({
      message: "User registered successfully",
      user,
    });
  }

  static async login(req: Request, res: Response) {
    const data = parseOrThrow(loginSchema, req.body);

    const user = await AuthService.findByEmail(data.email);
    if (!user) {
      throw new AppError(401, "Invalid email or password");
    }

    if (!user.isActive) {
      throw new AppError(403, "Account is suspended");
    }

    const isMatch = await AuthService.verifyPassword(
      data.password,
      user.passwordHash,
    );
    if (!isMatch) {
      throw new AppError(401, "Invalid email or password");
    }

    const token = AuthService.createToken(user.id, user.role);
    res.cookie("token", token, getCookieOptions());

    return res.status(200).json({
      message: "Logged in successfully",
      user: {
        id: user.id,
        name: user.name,
        email: user.email,
        role: user.role,
      },
    });
  }

  static async logout(_req: Request, res: Response) {
    res.clearCookie("token", {
      httpOnly: true,
      secure: env.NODE_ENV === "production",
      sameSite: "lax",
    });

    return res.status(200).json({ message: "Logged out successfully" });
  }

  static async me(req: Request, res: Response) {
    if (!req.user) {
      throw new AppError(401, "Unauthorized");
    }

    const user = await AuthService.getMe(req.user.id);
    return res.status(200).json({ user });
  }
}
