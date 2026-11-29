import { prisma, type Prisma } from "@bidbridge/db";
import type { StartupDirectoryQuery } from "@bidbridge/shared";
import { AppError } from "../utils/AppError.js";
import { scoreStartupOpportunityMatch } from "../utils/matching.js";

export class DirectoryService {
  static async searchStartups(query: StartupDirectoryQuery) {
    const where: Prisma.StartupProfileWhereInput = {
      isListed: true,
      user: { isActive: true },
    };

    if (query.domain) {
      where.domain = { contains: query.domain, mode: "insensitive" };
    }

    if (query.state) {
      where.state = { equals: query.state, mode: "insensitive" };
    }

    if (query.dpiitStatus) {
      where.dpiitStatus = query.dpiitStatus;
    }

    if (query.capability) {
      where.capabilities = { has: query.capability };
    }

    if (query.search) {
      where.OR = [
        { companyName: { contains: query.search, mode: "insensitive" } },
        { domain: { contains: query.search, mode: "insensitive" } },
        { description: { contains: query.search, mode: "insensitive" } },
        { location: { contains: query.search, mode: "insensitive" } },
      ];
    }

    const select = {
      id: true,
      companyName: true,
      domain: true,
      capabilities: true,
      state: true,
      location: true,
      dpiitStatus: true,
      description: true,
      website: true,
      updatedAt: true,
    };

    const skip = (query.page - 1) * query.limit;

    if (query.opportunityId) {
      const opportunity = await prisma.opportunity.findUnique({
        where: { id: query.opportunityId },
        select: {
          id: true,
          title: true,
          sector: true,
          scope: true,
          eligibilityText: true,
          state: true,
          isPanIndia: true,
        },
      });
      if (!opportunity) {
        throw new AppError(404, "Opportunity not found");
      }

      const allMatches = await prisma.startupProfile.findMany({
        where,
        select,
      });
      const corpus = allMatches.map(
        (s) => `${s.domain} ${s.capabilities.join(" ")} ${s.description ?? ""}`,
      );
      const ranked = allMatches
        .map((startup) => ({
          ...startup,
          match: scoreStartupOpportunityMatch(startup, opportunity, corpus),
        }))
        .sort((a, b) => b.match.score - a.match.score);

      return {
        items: ranked.slice(skip, skip + query.limit),
        pagination: {
          page: query.page,
          limit: query.limit,
          total: ranked.length,
          totalPages: Math.ceil(ranked.length / query.limit),
        },
      };
    }

    const [items, total] = await prisma.$transaction([
      prisma.startupProfile.findMany({
        where,
        skip,
        take: query.limit,
        orderBy: [{ dpiitStatus: "desc" }, { updatedAt: "desc" }],
        select,
      }),
      prisma.startupProfile.count({ where }),
    ]);

    return {
      items,
      pagination: {
        page: query.page,
        limit: query.limit,
        total,
        totalPages: Math.ceil(total / query.limit),
      },
    };
  }
}
