import {
  DocumentType,
  DpiitStatus,
  JurisdictionType,
  OpportunityStatus,
  UserRole,
  prisma,
} from "../src/index.js";

// Pre-computed bcrypt hash for demo seed accounts ("DemoPass@123", cost 10)
const DEMO_PASSWORD_HASH =
  "$2b$10$3JRZDoQ9Kck2NLa4KdfY/uq4iIpu/Ej7JRrrIwm3BZUF.ECP2xTKC";

async function seedJurisdictionRules() {
  const rules = [
    {
      ruleCode: "GFR_170_I",
      jurisdictionType: JurisdictionType.CENTRAL,
      state: null,
      title: "GFR Rule 170(i) — Earnest Money Deposit (EMD) Exemption",
      description:
        "Central ministries, departments, and CPSEs may exempt DPIIT-recognized startups from furnishing Earnest Money Deposit (EMD) / Bid Security, subject to tender provisions.",
      appliesToDpiit: true,
      emdExempt: true,
      turnoverExempt: false,
      experienceExempt: false,
      exemptedDocTypes: [],
      isActive: true,
    },
    {
      ruleCode: "GFR_173_I",
      jurisdictionType: JurisdictionType.CENTRAL,
      state: null,
      title: "GFR Rule 173(i) — Prior Turnover & Experience Relaxation",
      description:
        "Central procuring entities may relax prior-turnover and prior-experience criteria for DPIIT-recognized startups, provided quality and technical specifications are met.",
      appliesToDpiit: true,
      emdExempt: false,
      turnoverExempt: true,
      experienceExempt: true,
      exemptedDocTypes: [DocumentType.EXPERIENCE_PROOF],
      isActive: true,
    },
    {
      ruleCode: "MSINS_STARTUP_PILOT_01",
      jurisdictionType: JurisdictionType.STATE,
      state: "Maharashtra",
      title: "MSInS Startup-Friendly Public Procurement Pilot Relaxation",
      description:
        "State-level pilot procurement relaxation enabling eligible DPIIT-recognized startups to participate in Maharashtra departmental innovation challenges without legacy vendor turnover barriers.",
      appliesToDpiit: true,
      emdExempt: true,
      turnoverExempt: true,
      experienceExempt: true,
      exemptedDocTypes: [],
      isActive: true,
    },
  ];

  for (const rule of rules) {
    await prisma.jurisdictionRule.upsert({
      where: { ruleCode: rule.ruleCode },
      update: rule,
      create: rule,
    });
  }
}

async function seedUsersAndProfiles() {
  const adminUser = await prisma.user.upsert({
    where: { email: "admin@bidbridge.in" },
    update: { name: "BidBridge Admin", role: UserRole.ADMIN, isActive: true },
    create: {
      name: "BidBridge Admin",
      email: "admin@bidbridge.in",
      passwordHash: DEMO_PASSWORD_HASH,
      role: UserRole.ADMIN,
    },
  });

  const deptUser = await prisma.user.upsert({
    where: { email: "dept.msins@maharashtra.gov.in" },
    update: {
      name: "MSInS Procurement Cell",
      role: UserRole.DEPARTMENT,
      isActive: true,
    },
    create: {
      name: "MSInS Procurement Cell",
      email: "dept.msins@maharashtra.gov.in",
      passwordHash: DEMO_PASSWORD_HASH,
      role: UserRole.DEPARTMENT,
    },
  });

  await prisma.departmentProfile.upsert({
    where: { userId: deptUser.id },
    update: {
      departmentName: "Maharashtra State Innovation Society (MSInS)",
      ministryOrBody:
        "Department of Skills, Employment, Entrepreneurship and Innovation",
      jurisdictionType: JurisdictionType.STATE,
      state: "Maharashtra",
    },
    create: {
      userId: deptUser.id,
      departmentName: "Maharashtra State Innovation Society (MSInS)",
      ministryOrBody:
        "Department of Skills, Employment, Entrepreneurship and Innovation",
      jurisdictionType: JurisdictionType.STATE,
      state: "Maharashtra",
    },
  });

  // Synthetic Startup Profiles S-01 through S-05 from paper Table IV
  const syntheticStartups = [
    {
      code: "s01",
      email: "civicai@startup.bidbridge.in",
      contactName: "Aarav Kulkarni",
      companyName: "CivicAI Labs Pvt Ltd",
      domain: "Civic AI",
      capabilities: ["Next.js", "Node.js", "NLP bots", "PostgreSQL"],
      state: "Maharashtra",
      location: "Pune, Maharashtra",
      dpiitStatus: DpiitStatus.RECOGNIZED,
      dpiitCertNumber: "DIPP-104201",
      docs: [
        DocumentType.DPIIT_CERTIFICATE,
        DocumentType.PAN_CARD,
        DocumentType.GST_CERTIFICATE,
        DocumentType.PITCH_DECK,
      ],
    },
    {
      code: "s02",
      email: "smartiot@startup.bidbridge.in",
      contactName: "Neha Deshmukh",
      companyName: "EdgePulse Smart IoT",
      domain: "Smart IoT",
      capabilities: ["Edge CV", "MQTT telemetry", "Traffic sensors"],
      state: "Maharashtra",
      location: "Mumbai, Maharashtra",
      dpiitStatus: DpiitStatus.RECOGNIZED,
      dpiitCertNumber: "DIPP-108844",
      docs: [
        DocumentType.DPIIT_CERTIFICATE,
        DocumentType.GST_CERTIFICATE,
        DocumentType.ARCHITECTURE_DOC,
      ],
    },
    {
      code: "s03",
      email: "healthsaas@startup.bidbridge.in",
      contactName: "Rohan Verma",
      companyName: "CareMesh Health SaaS",
      domain: "Health SaaS",
      capabilities: ["FHIR APIs", "Clinic dashboards", "Inventory"],
      state: "Karnataka",
      location: "Bengaluru, Karnataka",
      dpiitStatus: DpiitStatus.RECOGNIZED,
      dpiitCertNumber: "DIPP-112093",
      // Intentionally omits SLA_PLAN to test deterministic checklist soundness
      docs: [DocumentType.DPIIT_CERTIFICATE, DocumentType.PAN_CARD],
    },
    {
      code: "s04",
      email: "agritech@startup.bidbridge.in",
      contactName: "Priya Nair",
      companyName: "KrishiSat Analytics",
      domain: "AgriTech",
      capabilities: ["Remote sensing", "GIS analytics", "Yield ML"],
      state: "Maharashtra",
      location: "Nagpur, Maharashtra",
      dpiitStatus: DpiitStatus.RECOGNIZED,
      dpiitCertNumber: "DIPP-119305",
      docs: [
        DocumentType.DPIIT_CERTIFICATE,
        DocumentType.PAN_CARD,
        DocumentType.TEAM_CVS,
      ],
    },
    {
      code: "s05",
      email: "generalit@startup.bidbridge.in",
      contactName: "Karan Mehta",
      companyName: "BharatWeb Systems",
      domain: "General IT",
      capabilities: ["Web portals", "ERP integration", "Support"],
      state: "Delhi",
      location: "New Delhi, Delhi",
      dpiitStatus: DpiitStatus.NOT_REGISTERED,
      dpiitCertNumber: null,
      // Intentionally omits DPIIT_CERTIFICATE to test checklist soundness
      docs: [DocumentType.PAN_CARD, DocumentType.GST_CERTIFICATE],
    },
  ];

  for (const s of syntheticStartups) {
    const user = await prisma.user.upsert({
      where: { email: s.email },
      update: { name: s.contactName, role: UserRole.STARTUP, isActive: true },
      create: {
        name: s.contactName,
        email: s.email,
        passwordHash: DEMO_PASSWORD_HASH,
        role: UserRole.STARTUP,
      },
    });

    await prisma.startupProfile.upsert({
      where: { userId: user.id },
      update: {
        companyName: s.companyName,
        domain: s.domain,
        capabilities: s.capabilities,
        state: s.state,
        location: s.location,
        dpiitStatus: s.dpiitStatus,
        dpiitCertNumber: s.dpiitCertNumber,
        isListed: true,
      },
      create: {
        userId: user.id,
        companyName: s.companyName,
        domain: s.domain,
        capabilities: s.capabilities,
        state: s.state,
        location: s.location,
        dpiitStatus: s.dpiitStatus,
        dpiitCertNumber: s.dpiitCertNumber,
        isListed: true,
      },
    });

    for (const docType of s.docs) {
      const storageKey = `seed/startups/${s.code}/${docType.toLowerCase()}.pdf`;
      await prisma.document.upsert({
        where: { storageKey },
        update: {},
        create: {
          ownerId: user.id,
          docType,
          fileName: `${s.code}-${docType.toLowerCase()}.pdf`,
          mimeType: "application/pdf",
          fileSizeBytes: 245760,
          storageKey,
          isPublic: false,
        },
      });
    }
  }

  return { adminUser, deptUser };
}

async function seedSampleTenders(departmentId: string) {
  const daysFromNow = (days: number) =>
    new Date(Date.now() + days * 24 * 60 * 60 * 1000);

  // Sample Tender Scenarios T-01 through T-05 from paper Table III
  const tenders = [
    {
      referenceNumber: "BB-SEED-T01",
      title: "Traffic Analytics & Edge Camera Pilot for Urban Junctions",
      sector: "Smart City",
      scope:
        "Deploy an edge computer-vision and MQTT telemetry pilot at 10 urban traffic junctions to monitor congestion, queue lengths, and signal timing optimization.",
      eligibilityText:
        "Open to DPIIT-recognized startups with GST registration, 1 year operational track record (or eligible startup relaxation), and system architecture documentation.",
      jurisdictionType: JurisdictionType.STATE,
      state: "Maharashtra",
      isPanIndia: false,
      requiredDocTypes: [
        DocumentType.DPIIT_CERTIFICATE,
        DocumentType.GST_CERTIFICATE,
        DocumentType.ARCHITECTURE_DOC,
      ],
      deadline: daysFromNow(30),
    },
    {
      referenceNumber: "BB-SEED-T02",
      title: "Multilingual Citizen Grievance Routing & Chatbot Pilot",
      sector: "GovTech AI",
      scope:
        "Build a Marathi, Hindi, and English citizen grievance routing assistant with NLP classification, automated ticket tagging, and PostgreSQL audit reporting.",
      eligibilityText:
        "DPIIT-recognized startups with valid PAN, data security note, and working NLP chatbot prototype demonstration.",
      jurisdictionType: JurisdictionType.STATE,
      state: "Maharashtra",
      isPanIndia: false,
      requiredDocTypes: [
        DocumentType.DPIIT_CERTIFICATE,
        DocumentType.PAN_CARD,
        DocumentType.SECURITY_NOTE,
      ],
      deadline: daysFromNow(35),
    },
    {
      referenceNumber: "BB-SEED-T03",
      title: "Cloud Primary Health Center Inventory & Triage Portal",
      sector: "HealthTech",
      scope:
        "Cloud-hosted clinic triage and medicine inventory management portal supporting FHIR-compatible APIs for district primary health centers.",
      eligibilityText:
        "Registered startups with healthcare data privacy note and documented Service Level Agreement (SLA) plan.",
      jurisdictionType: JurisdictionType.CENTRAL,
      state: null,
      isPanIndia: true,
      requiredDocTypes: [
        DocumentType.DPIIT_CERTIFICATE,
        DocumentType.PRIVACY_NOTE,
        DocumentType.SLA_PLAN,
      ],
      deadline: daysFromNow(40),
    },
    {
      referenceNumber: "BB-SEED-T04",
      title: "Satellite Crop Advisory Dashboard for District Farmers",
      sector: "AgriTech",
      scope:
        "Remote-sensing and GIS machine-learning crop stress advisory dashboard delivering localized district alerts.",
      eligibilityText:
        "DPIIT-recognized startups demonstrating GIS/ML proof of concept and qualified technical team CVs.",
      jurisdictionType: JurisdictionType.STATE,
      state: "Maharashtra",
      isPanIndia: false,
      requiredDocTypes: [
        DocumentType.DPIIT_CERTIFICATE,
        DocumentType.TEAM_CVS,
        DocumentType.EXPERIENCE_PROOF,
      ],
      deadline: daysFromNow(45),
    },
    {
      referenceNumber: "BB-SEED-T05",
      title: "IoT Energy Monitoring for Municipal Public Buildings",
      sector: "CleanTech",
      scope:
        "Smart sub-metering and IoT energy telemetry dashboard across municipal public buildings to reduce peak electricity demand.",
      eligibilityText:
        "DPIIT-recognized startups providing hardware specifications and maintenance warranty commitment.",
      jurisdictionType: JurisdictionType.MUNICIPAL,
      state: "Maharashtra",
      isPanIndia: false,
      requiredDocTypes: [
        DocumentType.DPIIT_CERTIFICATE,
        DocumentType.ARCHITECTURE_DOC,
        DocumentType.SLA_PLAN,
      ],
      deadline: daysFromNow(50),
    },
  ];

  for (const t of tenders) {
    const existing = await prisma.opportunity.findFirst({
      where: { referenceNumber: t.referenceNumber },
    });

    if (existing) {
      continue;
    }

    const storageKey = `seed/tenders/${t.referenceNumber.toLowerCase()}.pdf`;
    const doc = await prisma.document.upsert({
      where: { storageKey },
      update: {},
      create: {
        ownerId: departmentId,
        docType: DocumentType.TENDER_PDF,
        fileName: `${t.referenceNumber}.pdf`,
        mimeType: "application/pdf",
        fileSizeBytes: 512000,
        storageKey,
        isPublic: true,
      },
    });

    await prisma.opportunity.create({
      data: {
        departmentId,
        referenceNumber: t.referenceNumber,
        title: t.title,
        sector: t.sector,
        scope: t.scope,
        eligibilityText: t.eligibilityText,
        jurisdictionType: t.jurisdictionType,
        state: t.state,
        isPanIndia: t.isPanIndia,
        requiredDocTypes: t.requiredDocTypes,
        deadline: t.deadline,
        tenderDocId: doc.id,
        status: OpportunityStatus.PUBLISHED,
        publishedAt: new Date(),
        criteria: {
          create: [
            {
              name: "Technical Solution & Innovation",
              description: "Clarity of architecture, scalability, and fit for outcome.",
              maxScore: 40,
              weight: 0.4,
              sortOrder: 1,
            },
            {
              name: "Pilot Readiness & Execution Plan",
              description: "Feasibility of deployment timeline and milestones.",
              maxScore: 30,
              weight: 0.3,
              sortOrder: 2,
            },
            {
              name: "Team Capability & Compliance",
              description: "Relevant domain expertise and statutory readiness.",
              maxScore: 30,
              weight: 0.3,
              sortOrder: 3,
            },
          ],
        },
      },
    });
  }
}

async function main() {
  await seedJurisdictionRules();
  const { deptUser } = await seedUsersAndProfiles();
  await seedSampleTenders(deptUser.id);
  console.log("Seeded BidBridge jurisdiction rules, users, startups, and tenders.");
}

main()
  .catch((err) => {
    console.error("Failed to seed database:", err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
