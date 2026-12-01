import assert from "node:assert/strict";
import test from "node:test";
import zlib from "node:zlib";
import {
  documentUploadRequestSchema,
  matchingWeightsSchema,
  signupSchema,
  submitProposalEvaluationsSchema,
  tenderSummaryStructuredSchema,
} from "@bidbridge/shared";

// Configure test env before importing env-dependent modules
process.env.NODE_ENV = "test";
process.env.JWT_SECRET = "test-jwt-secret-must-be-16-plus";
process.env.R2_ENDPOINT = "https://123456.r2.cloudflarestorage.com";
process.env.R2_BUCKET_NAME = "bidbridge-test";
process.env.R2_ACCESS_KEY_ID = "test-access-key";
process.env.R2_SECRET_ACCESS_KEY = "test-secret-key";

const { R2Storage } = await import("../src/utils/r2.js");
const { extractTextFromPdfBuffer } = await import("../src/utils/pdf.js");
const { scoreStartupOpportunityMatch } = await import(
  "../src/utils/matching.js"
);
const {
  mergePartialSummaries,
  parseGeminiJsonResponse,
  partitionTenderText,
} = await import("../src/analysis/gemini.js");
const { requireRole } = await import("../src/middlewares/rbac.middleware.js");
const { AuthService } = await import("../src/auth/auth.service.js");
const { AppError } = await import("../src/utils/AppError.js");

test("R2 SigV4 presigned PUT & GET URLs include valid signature parameters", () => {
  const putUrl = new URL(
    R2Storage.createUploadUrl("tenders/opp-1/tender.pdf", 180),
  );
  assert.equal(putUrl.origin, "https://123456.r2.cloudflarestorage.com");
  assert.equal(putUrl.pathname, "/bidbridge-test/tenders/opp-1/tender.pdf");
  assert.equal(putUrl.searchParams.get("X-Amz-Algorithm"), "AWS4-HMAC-SHA256");
  assert.equal(putUrl.searchParams.get("X-Amz-Expires"), "180");
  assert.match(
    putUrl.searchParams.get("X-Amz-Signature") ?? "",
    /^[a-f0-9]{64}$/,
  );

  const getUrl = new URL(
    R2Storage.createDownloadUrl("startups/u1/doc.pdf", "my doc.pdf", 300),
  );
  assert.equal(
    getUrl.searchParams.get("response-content-disposition"),
    'attachment; filename="my doc.pdf"',
  );
  assert.match(
    getUrl.searchParams.get("X-Amz-Signature") ?? "",
    /^[a-f0-9]{64}$/,
  );
});

test("PDF extractor decodes FlateDecode BT/ET text streams and rejects invalid/scanned PDFs", () => {
  const compressed = zlib.deflateSync(
    Buffer.from("BT /F1 12 Tf (DPIIT Certificate Required) Tj ET", "latin1"),
  );
  const fakePdf = Buffer.concat([
    Buffer.from("%PDF-1.4\n1 0 obj\n<< /Length ", "latin1"),
    Buffer.from(String(compressed.length), "latin1"),
    Buffer.from(" /Filter /FlateDecode >>\nstream\n", "latin1"),
    compressed,
    Buffer.from("\nendstream\nendobj\n%%EOF", "latin1"),
  ]);

  const text = extractTextFromPdfBuffer(fakePdf);
  assert.match(text, /DPIIT Certificate Required/);

  assert.throws(
    () => extractTextFromPdfBuffer(Buffer.from("not a pdf", "utf8")),
    /Invalid PDF header/,
  );

  const emptyStreamPdf = Buffer.from(
    "%PDF-1.4\n1 0 obj\n<< /Length 0 >>\nstream\n\nendstream\n%%EOF",
    "latin1",
  );
  assert.throws(
    () => extractTextFromPdfBuffer(emptyStreamPdf),
    /No extractable text found/,
  );
});

test("Weighted matching S(s, o) ranks matching sector/capabilities/state higher", () => {
  const trafficOpp = {
    id: "opp-1",
    title: "Traffic analytics & edge camera pilot",
    sector: "Smart City",
    scope:
      "Edge CV and MQTT telemetry traffic sensors at urban junctions in Maharashtra",
    eligibilityText: "DPIIT recognized startups with architecture PDF",
    state: "Maharashtra",
    isPanIndia: false,
  };

  const smartIoT = {
    domain: "Smart City",
    capabilities: ["Edge CV", "MQTT telemetry", "Traffic sensors"],
    state: "Maharashtra",
    description: "Traffic analytics edge camera platform",
  };

  const unrelatedStartup = {
    domain: "AgriTech",
    capabilities: ["Crop yield ML", "Satellite imagery"],
    state: "Karnataka",
    description: "Farm advisory app",
  };

  const corpus = [
    `${trafficOpp.title} ${trafficOpp.sector} ${trafficOpp.scope} ${trafficOpp.eligibilityText}`,
  ];
  const matchA = scoreStartupOpportunityMatch(smartIoT, trafficOpp, corpus);
  const matchB = scoreStartupOpportunityMatch(
    unrelatedStartup,
    trafficOpp,
    corpus,
  );

  assert.ok(matchA.score > matchB.score);
  assert.equal(matchA.signals.sectorMatch, 1);
  assert.equal(matchA.signals.stateEligibility, 1);
  assert.equal(matchB.signals.stateEligibility, 0);
  assert.ok(matchA.chips.includes("sector match"));
  assert.ok(matchA.chips.includes("state eligible"));
});

test("Gemini parser & merger preserve Not Found fallback and deduplicate lists", () => {
  const p1 = parseGeminiJsonResponse(`\`\`\`json
  {
    "overview": "Traffic pilot",
    "scopeOfWork": "Not Found",
    "eligibilityCriteria": ["DPIIT Startup"],
    "mandatoryDocuments": ["DPIIT Certificate"],
    "submissionProcedure": "Upload PDF",
    "keyDates": "Not Found",
    "evaluationCriteria": ["Technical 40"],
    "constraintsOrDeliverables": "Not Found"
  }
  \`\`\``);

  const p2 = parseGeminiJsonResponse(
    JSON.stringify({
      overview: "Not Found",
      scopeOfWork: "Deploy 10 junction cameras",
      eligibilityCriteria: ["DPIIT Startup", "GST Registered"],
      mandatoryDocuments: "Not Found",
      submissionProcedure: "Not Found",
      keyDates: [{ label: "Deadline", value: "2026-12-15" }],
      evaluationCriteria: "Not Found",
      constraintsOrDeliverables: ["Monthly SLA report"],
    }),
  );

  const merged = mergePartialSummaries([p1, p2]);
  assert.equal(merged.overview, "Traffic pilot");
  assert.equal(merged.scopeOfWork, "Deploy 10 junction cameras");
  assert.deepEqual(merged.eligibilityCriteria, [
    "DPIIT Startup",
    "GST Registered",
  ]);
  assert.deepEqual(merged.mandatoryDocuments, ["DPIIT Certificate"]);
  assert.deepEqual(merged.keyDates, [
    { label: "Deadline", value: "2026-12-15" },
  ]);
  assert.deepEqual(partitionTenderText("abcdef", 2), ["ab", "cd", "ef"]);
  assert.ok(tenderSummaryStructuredSchema.safeParse(merged).success);
});

test("RBAC middleware blocks unauthorized roles and AuthService creates verifiable JWT", () => {
  const guard = requireRole("DEPARTMENT", "ADMIN");

  assert.throws(
    () => guard({} as never, {} as never, () => undefined),
    (err: unknown) => err instanceof AppError && err.statusCode === 401,
  );
  assert.throws(
    () =>
      guard({ user: { id: "u1", role: "STARTUP" } } as never, {} as never, () =>
        undefined,
      ),
    (err: unknown) => err instanceof AppError && err.statusCode === 403,
  );

  let passed = false;
  guard({ user: { id: "u2", role: "DEPARTMENT" } } as never, {} as never, () => {
    passed = true;
  });
  assert.equal(passed, true);

  const token = AuthService.createToken("user-123", "STARTUP");
  assert.equal(token.split(".").length, 3);
});

test("Shared Zod schemas enforce security & domain boundaries", () => {
  // Public signup cannot self-assign ADMIN
  assert.equal(
    signupSchema.safeParse({
      name: "Test",
      email: "a@b.com",
      password: "Password123",
      role: "ADMIN",
    }).success,
    false,
  );

  // Matching weights must sum to 1
  assert.equal(
    matchingWeightsSchema.safeParse({ w1: 0.5, w2: 0.5, w3: 0.5, w4: 0 }).success,
    false,
  );

  // Only PDF <= 15MB allowed
  assert.equal(
    documentUploadRequestSchema.safeParse({
      docType: "TENDER_PDF",
      fileName: "script.exe",
      mimeType: "application/x-msdownload",
      fileSizeBytes: 1024,
    }).success,
    false,
  );

  // Evaluation score cannot exceed maxScore
  assert.equal(
    submitProposalEvaluationsSchema.safeParse({
      evaluations: [{ criterion: "Tech", score: 45, maxScore: 40 }],
    }).success,
    false,
  );
});
