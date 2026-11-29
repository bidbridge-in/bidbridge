import { prisma, type UserRole } from "@bidbridge/db";
import type {
  DepartmentProfileInput,
  StartupProfileInput,
} from "@bidbridge/shared";
import { AppError } from "../utils/AppError.js";
import { recordAuditLog } from "../utils/audit.js";

export class ProfilesService {
  static async getMyProfile(userId: string, role: UserRole) {
    if (role === "STARTUP") {
      const profile = await prisma.startupProfile.findUnique({
        where: { userId },
      });
      return { role, profile };
    }

    if (role === "DEPARTMENT") {
      const profile = await prisma.departmentProfile.findUnique({
        where: { userId },
      });
      return { role, profile };
    }

    return { role, profile: null };
  }

  static async upsertStartupProfile(
    userId: string,
    input: StartupProfileInput,
  ) {
    const normalizedWebsite =
      input.website && input.website.trim().length > 0 ? input.website : null;

    const profile = await prisma.startupProfile.upsert({
      where: { userId },
      update: {
        companyName: input.companyName,
        domain: input.domain,
        capabilities: input.capabilities,
        state: input.state,
        location: input.location,
        dpiitStatus: input.dpiitStatus,
        dpiitCertNumber: input.dpiitCertNumber ?? null,
        isListed: input.isListed,
        description: input.description ?? null,
        website: normalizedWebsite,
      },
      create: {
        userId,
        companyName: input.companyName,
        domain: input.domain,
        capabilities: input.capabilities,
        state: input.state,
        location: input.location,
        dpiitStatus: input.dpiitStatus,
        dpiitCertNumber: input.dpiitCertNumber ?? null,
        isListed: input.isListed,
        description: input.description ?? null,
        website: normalizedWebsite,
      },
    });

    await recordAuditLog({
      actorId: userId,
      action: "STARTUP_PROFILE_SAVED",
      entity: "StartupProfile",
      entityId: profile.id,
      metadata: {
        domain: profile.domain,
        state: profile.state,
        dpiitStatus: profile.dpiitStatus,
        isListed: profile.isListed,
      },
    });

    return profile;
  }

  static async upsertDepartmentProfile(
    userId: string,
    input: DepartmentProfileInput,
  ) {
    const state =
      input.jurisdictionType === "CENTRAL" ? null : (input.state ?? null);

    if (input.jurisdictionType !== "CENTRAL" && !state) {
      throw new AppError(400, "State is required for STATE/MUNICIPAL profiles");
    }

    const profile = await prisma.departmentProfile.upsert({
      where: { userId },
      update: {
        departmentName: input.departmentName,
        ministryOrBody: input.ministryOrBody ?? null,
        jurisdictionType: input.jurisdictionType,
        state,
      },
      create: {
        userId,
        departmentName: input.departmentName,
        ministryOrBody: input.ministryOrBody ?? null,
        jurisdictionType: input.jurisdictionType,
        state,
      },
    });

    await recordAuditLog({
      actorId: userId,
      action: "DEPARTMENT_PROFILE_SAVED",
      entity: "DepartmentProfile",
      entityId: profile.id,
      metadata: {
        jurisdictionType: profile.jurisdictionType,
        state: profile.state,
      },
    });

    return profile;
  }
}
