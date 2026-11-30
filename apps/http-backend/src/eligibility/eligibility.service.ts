import { prisma, type DocumentType } from "@bidbridge/db";
import type { ChecklistItemStatus } from "@bidbridge/shared";
import { AppError } from "../utils/AppError.js";

export interface ChecklistItem {
  key: string;
  label: string;
  status: ChecklistItemStatus;
  reason: string;
  appliedRuleCode?: string;
}

export class EligibilityService {
  static async evaluateForStartup(opportunityId: string, userId: string) {
    const [opportunity, startup, docs] = await Promise.all([
      prisma.opportunity.findUnique({
        where: { id: opportunityId },
        select: {
          id: true,
          title: true,
          status: true,
          jurisdictionType: true,
          state: true,
          isPanIndia: true,
          requiredDocTypes: true,
          eligibilityText: true,
        },
      }),
      prisma.startupProfile.findUnique({
        where: { userId },
        select: { id: true, state: true, dpiitStatus: true },
      }),
      prisma.document.findMany({
        where: { ownerId: userId },
        select: { docType: true },
      }),
    ]);

    if (!opportunity) {
      throw new AppError(404, "Opportunity not found");
    }

    if (opportunity.status === "DRAFT") {
      throw new AppError(
        403,
        "Eligibility checklist is available only for published opportunities",
      );
    }

    if (!startup) {
      throw new AppError(
        400,
        "Complete your startup profile before checking eligibility",
      );
    }

    const rules = await prisma.jurisdictionRule.findMany({
      where: {
        isActive: true,
        jurisdictionType: opportunity.jurisdictionType,
        OR: [{ state: null }, ...(opportunity.state ? [{ state: opportunity.state }] : [])],
      },
    });

    const uploadedDocTypes = new Set<DocumentType>(docs.map((d) => d.docType));
    const isDpiitRecognized = startup.dpiitStatus === "RECOGNIZED";
    const items: ChecklistItem[] = [];

    for (const docType of opportunity.requiredDocTypes) {
      if (uploadedDocTypes.has(docType)) {
        items.push({
          key: docType,
          label: docType.replace(/_/g, " "),
          status: "APPEARS_SATISFIED",
          reason: "Matching document record uploaded in your profile",
        });
        continue;
      }

      const exemptingRule = rules.find(
        (r) =>
          (!r.appliesToDpiit || isDpiitRecognized) &&
          r.exemptedDocTypes.includes(docType),
      );

      if (exemptingRule) {
        items.push({
          key: docType,
          label: docType.replace(/_/g, " "),
          status: "APPEARS_SATISFIED",
          reason: `Relaxed under ${exemptingRule.ruleCode}: ${exemptingRule.title}`,
          appliedRuleCode: exemptingRule.ruleCode,
        });
      } else {
        items.push({
          key: docType,
          label: docType.replace(/_/g, " "),
          status: "MISSING",
          reason: "Required document type is not uploaded",
        });
      }
    }

    const geoMatch =
      opportunity.isPanIndia ||
      !opportunity.state ||
      startup.state.trim().toLowerCase() ===
        opportunity.state.trim().toLowerCase();

    items.push({
      key: "GEOGRAPHIC_ELIGIBILITY",
      label: "Geographic / State Eligibility",
      status: geoMatch ? "APPEARS_SATISFIED" : "MANUAL_VERIFICATION_REQUIRED",
      reason: geoMatch
        ? opportunity.isPanIndia
          ? "Opportunity is open Pan-India"
          : `Startup state (${startup.state}) matches ${opportunity.state}`
        : `Startup state (${startup.state}) differs from tender state (${opportunity.state}); verify regional clauses`,
    });

    // Nuanced clauses (turnover, experience, domain certifications) always require human review
    items.push({
      key: "TENDER_SPECIFIC_CLAUSES",
      label: "Turnover, Experience & Technical Tender Clauses",
      status: "MANUAL_VERIFICATION_REQUIRED",
      reason:
        "Verify exact wording in the official tender PDF; relaxation rules apply only where adopted by the tender.",
    });

    const missingCount = items.filter((i) => i.status === "MISSING").length;

    return {
      opportunityId: opportunity.id,
      advisoryDisclaimer:
        "Preliminary deterministic checklist only. Official tender document prevails for legal eligibility.",
      missingCount,
      applicableRelaxations: rules
        .filter((r) => !r.appliesToDpiit || isDpiitRecognized)
        .map((r) => ({
          ruleCode: r.ruleCode,
          title: r.title,
          emdExempt: r.emdExempt,
          turnoverExempt: r.turnoverExempt,
          experienceExempt: r.experienceExempt,
        })),
      items,
    };
  }
}
