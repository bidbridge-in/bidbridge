import bcrypt from "bcrypt";
import jwt from "jsonwebtoken";
import { prisma, type User, type UserRole } from "@bidbridge/db";
import type { SignupInput } from "@bidbridge/shared";
import { AppError } from "../utils/AppError.js";
import { env } from "../utils/env.js";
import { recordAuditLog } from "../utils/audit.js";

const SALT_ROUNDS = 10;

export class AuthService {
  private static async hashPassword(password: string): Promise<string> {
    return bcrypt.hash(password, SALT_ROUNDS);
  }

  static async verifyPassword(
    password: string,
    hash: string,
  ): Promise<boolean> {
    return bcrypt.compare(password, hash);
  }

  static async findByEmail(email: string): Promise<User | null> {
    return prisma.user.findUnique({ where: { email } });
  }

  static async createUser(input: SignupInput) {
    const passwordHash = await this.hashPassword(input.password);

    const user = await prisma.user.create({
      data: {
        name: input.name,
        email: input.email,
        passwordHash,
        role: input.role,
      },
      select: {
        id: true,
        name: true,
        email: true,
        role: true,
        isActive: true,
        createdAt: true,
      },
    });

    await recordAuditLog({
      actorId: user.id,
      action: "USER_REGISTERED",
      entity: "User",
      entityId: user.id,
      metadata: { role: user.role },
    });

    return user;
  }

  static createToken(userId: string, role: UserRole): string {
    return jwt.sign({ role }, env.JWT_SECRET, {
      subject: userId,
      expiresIn: env.JWT_EXPIRES_IN as jwt.SignOptions["expiresIn"],
    });
  }

  static async getMe(userId: string) {
    const user = await prisma.user.findUnique({
      where: { id: userId },
      select: {
        id: true,
        name: true,
        email: true,
        role: true,
        isActive: true,
        createdAt: true,
        startupProfile: true,
        departmentProfile: true,
      },
    });

    if (!user) {
      throw new AppError(404, "User not found");
    }

    return user;
  }
}
