import type { StartupProfile } from "@bidbridge/db";
import type { MatchingWeights } from "@bidbridge/shared";

export interface MatchableOpportunity {
  id: string;
  title: string;
  sector: string;
  scope: string;
  eligibilityText: string;
  state: string | null;
  isPanIndia: boolean;
}

export interface MatchBreakdown {
  score: number;
  signals: {
    sectorMatch: number;
    capabilityOverlap: number;
    stateEligibility: number;
    tfidfSimilarity: number;
  };
  chips: string[];
}

export const DEFAULT_MATCHING_WEIGHTS: MatchingWeights = {
  w1: 0.35,
  w2: 0.3,
  w3: 0.2,
  w4: 0.15,
};

const STOP_WORDS = new Set([
  "and",
  "the",
  "for",
  "with",
  "that",
  "this",
  "from",
  "into",
  "are",
  "was",
  "will",
  "have",
  "has",
  "can",
  "must",
  "only",
  "open",
  "pilot",
  "system",
  "platform",
]);

export function tokenize(text: string): string[] {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .split(/\s+/)
    .filter((token) => token.length >= 2 && !STOP_WORDS.has(token));
}

function computeSectorMatch(domain: string, sector: string): number {
  const d = domain.trim().toLowerCase();
  const s = sector.trim().toLowerCase();
  if (!d || !s) return 0;
  if (d === s || d.includes(s) || s.includes(d)) return 1;

  const dTokens = new Set(tokenize(d));
  const sTokens = tokenize(s);
  if (sTokens.length === 0) return 0;
  const overlap = sTokens.filter((t) => dTokens.has(t)).length;
  return overlap > 0 ? Math.min(0.8, overlap / sTokens.length) : 0;
}

function computeCapabilityOverlap(
  capabilities: string[],
  targetText: string,
): number {
  const capTokens = new Set(capabilities.flatMap((cap) => tokenize(cap)));
  if (capTokens.size === 0) return 0;

  const targetTokens = new Set(tokenize(targetText));
  let hits = 0;
  for (const token of capTokens) {
    if (targetTokens.has(token)) hits += 1;
  }

  return Math.min(1, hits / Math.min(capTokens.size, 4));
}

function computeStateEligibility(
  startupState: string,
  oppState: string | null,
  isPanIndia: boolean,
): number {
  if (isPanIndia || !oppState) return 1;
  return startupState.trim().toLowerCase() === oppState.trim().toLowerCase()
    ? 1
    : 0;
}

/**
 * Computes TF-IDF cosine similarity between two documents across a corpus
 * (fallback-safe for single-document pairs via smoothed IDF).
 */
export function computeTfIdfSimilarity(
  docA: string,
  docB: string,
  corpusTexts: string[] = [docA, docB],
): number {
  const tokensA = tokenize(docA);
  const tokensB = tokenize(docB);
  if (tokensA.length === 0 || tokensB.length === 0) return 0;

  const df = new Map<string, number>();
  const docs = corpusTexts.length > 0 ? corpusTexts : [docA, docB];
  for (const text of docs) {
    for (const term of new Set(tokenize(text))) {
      df.set(term, (df.get(term) ?? 0) + 1);
    }
  }

  const totalDocs = docs.length;
  const tfA = new Map<string, number>();
  const tfB = new Map<string, number>();
  for (const t of tokensA) tfA.set(t, (tfA.get(t) ?? 0) + 1);
  for (const t of tokensB) tfB.set(t, (tfB.get(t) ?? 0) + 1);

  const vocab = new Set([...tfA.keys(), ...tfB.keys()]);
  let dot = 0;
  let normA = 0;
  let normB = 0;

  for (const term of vocab) {
    const idf = Math.log((totalDocs + 1) / ((df.get(term) ?? 0) + 1)) + 1;
    const wA = ((tfA.get(term) ?? 0) / tokensA.length) * idf;
    const wB = ((tfB.get(term) ?? 0) / tokensB.length) * idf;
    dot += wA * wB;
    normA += wA * wA;
    normB += wB * wB;
  }

  if (normA === 0 || normB === 0) return 0;
  return Math.min(1, dot / (Math.sqrt(normA) * Math.sqrt(normB)));
}

export function scoreStartupOpportunityMatch(
  startup: Pick<
    StartupProfile,
    "domain" | "capabilities" | "state" | "description"
  >,
  opportunity: MatchableOpportunity,
  corpusTexts: string[] = [],
  weights: MatchingWeights = DEFAULT_MATCHING_WEIGHTS,
): MatchBreakdown {
  const oppText = `${opportunity.title} ${opportunity.sector} ${opportunity.scope} ${opportunity.eligibilityText}`;
  const startupText = `${startup.domain} ${startup.capabilities.join(" ")} ${startup.description ?? ""}`;

  const m1 = computeSectorMatch(startup.domain, opportunity.sector);
  const m2 = computeCapabilityOverlap(startup.capabilities, oppText);
  const m3 = computeStateEligibility(
    startup.state,
    opportunity.state,
    opportunity.isPanIndia,
  );
  const m4 = computeTfIdfSimilarity(
    startupText,
    oppText,
    corpusTexts.length > 0 ? [...corpusTexts, startupText] : [startupText, oppText],
  );

  const score = Number(
    (
      weights.w1 * m1 +
      weights.w2 * m2 +
      weights.w3 * m3 +
      weights.w4 * m4
    ).toFixed(4),
  );

  const chips: string[] = [];
  if (m1 >= 0.8) chips.push("sector match");
  else if (m1 > 0) chips.push("related sector");
  if (m2 >= 0.5) chips.push("capability overlap");
  if (opportunity.isPanIndia) chips.push("pan-India");
  else if (m3 === 1) chips.push("state eligible");
  if (m4 >= 0.25) chips.push("scope keyword match");

  return {
    score,
    signals: {
      sectorMatch: Number(m1.toFixed(4)),
      capabilityOverlap: Number(m2.toFixed(4)),
      stateEligibility: m3,
      tfidfSimilarity: Number(m4.toFixed(4)),
    },
    chips,
  };
}
