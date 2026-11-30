import {
  tenderSummaryStructuredSchema,
  type TenderSummaryStructured,
} from "@bidbridge/shared";
import { AppError } from "../utils/AppError.js";
import { env } from "../utils/env.js";

const CHUNK_CHAR_LIMIT = 24000;

const SYSTEM_INSTRUCTION = `You are a strictly factual government tender extraction assistant.
Extract ONLY facts explicitly written in the provided public tender document text.
Return a single JSON object matching these exact keys:
- "overview": string (or "Not Found")
- "scopeOfWork": string (or "Not Found")
- "eligibilityCriteria": string[] (or "Not Found" if absent)
- "mandatoryDocuments": string[] (or "Not Found" if absent)
- "submissionProcedure": string (or "Not Found")
- "keyDates": Array<{ "label": string, "value": string }> (or "Not Found" if absent)
- "evaluationCriteria": string[] (or "Not Found" if absent)
- "constraintsOrDeliverables": string[] (or "Not Found" if absent)

Never invent, assume, or infer missing details. Use "Not Found" whenever a field is absent.`;

export function partitionTenderText(
  text: string,
  maxChars = CHUNK_CHAR_LIMIT,
): string[] {
  if (text.length <= maxChars) return [text];

  const chunks: string[] = [];
  for (let i = 0; i < text.length; i += maxChars) {
    chunks.push(text.slice(i, i + maxChars));
  }
  return chunks;
}

export function parseGeminiJsonResponse(
  rawText: string,
): TenderSummaryStructured {
  const cleaned = rawText
    .trim()
    .replace(/^```json\s*/i, "")
    .replace(/^```\s*/i, "")
    .replace(/\s*```$/i, "");

  let parsedJson: unknown;
  try {
    parsedJson = JSON.parse(cleaned);
  } catch {
    throw new AppError(502, "Gemini returned non-JSON summary output");
  }

  const validated = tenderSummaryStructuredSchema.safeParse(parsedJson);
  if (!validated.success) {
    throw new AppError(
      502,
      `Gemini output failed structured schema validation: ${validated.error.issues[0]?.message ?? "invalid shape"}`,
    );
  }

  return validated.data;
}

function mergeStringField(values: string[]): string {
  const found = values
    .map((v) => v.trim())
    .filter((v) => v.length > 0 && v.toLowerCase() !== "not found");
  return found.length > 0 ? Array.from(new Set(found)).join("\n\n") : "Not Found";
}

function mergeArrayField(
  values: Array<"Not Found" | string[]>,
): "Not Found" | string[] {
  const items = new Set<string>();
  for (const val of values) {
    if (Array.isArray(val)) {
      for (const item of val) {
        if (item.trim() && item.trim().toLowerCase() !== "not found") {
          items.add(item.trim());
        }
      }
    }
  }
  return items.size > 0 ? Array.from(items) : "Not Found";
}

export function mergePartialSummaries(
  partials: TenderSummaryStructured[],
): TenderSummaryStructured {
  if (partials.length === 0) {
    throw new AppError(502, "No partial summaries generated");
  }
  if (partials.length === 1) {
    return partials[0]!;
  }

  const keyDatesMap = new Map<string, { label: string; value: string }>();
  for (const p of partials) {
    if (Array.isArray(p.keyDates)) {
      for (const kd of p.keyDates) {
        keyDatesMap.set(`${kd.label}::${kd.value}`, kd);
      }
    }
  }

  return tenderSummaryStructuredSchema.parse({
    overview: mergeStringField(partials.map((p) => p.overview)),
    scopeOfWork: mergeStringField(partials.map((p) => p.scopeOfWork)),
    eligibilityCriteria: mergeArrayField(
      partials.map((p) => p.eligibilityCriteria),
    ),
    mandatoryDocuments: mergeArrayField(
      partials.map((p) => p.mandatoryDocuments),
    ),
    submissionProcedure: mergeStringField(
      partials.map((p) => p.submissionProcedure),
    ),
    keyDates:
      keyDatesMap.size > 0 ? Array.from(keyDatesMap.values()) : "Not Found",
    evaluationCriteria: mergeArrayField(
      partials.map((p) => p.evaluationCriteria),
    ),
    constraintsOrDeliverables: mergeArrayField(
      partials.map((p) => p.constraintsOrDeliverables),
    ),
  });
}

async function extractSectionWithGemini(
  sectionText: string,
  sectionIndex: number,
  totalSections: number,
): Promise<TenderSummaryStructured> {
  if (!env.GEMINI_API_KEY) {
    throw new AppError(503, "GEMINI_API_KEY is not configured");
  }

  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(env.GEMINI_MODEL)}:generateContent`;

  const response = await fetch(endpoint, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "x-goog-api-key": env.GEMINI_API_KEY,
    },
    body: JSON.stringify({
      systemInstruction: {
        parts: [{ text: SYSTEM_INSTRUCTION }],
      },
      contents: [
        {
          role: "user",
          parts: [
            {
              text: `Tender Document Section ${sectionIndex + 1} of ${totalSections}:\n\n${sectionText}`,
            },
          ],
        },
      ],
      generationConfig: {
        responseMimeType: "application/json",
        temperature: 0.1,
      },
    }),
  });

  if (!response.ok) {
    throw new AppError(
      502,
      `Gemini API request failed with status ${response.status}`,
    );
  }

  const payload = (await response.json()) as {
    candidates?: Array<{
      content?: { parts?: Array<{ text?: string }> };
    }>;
  };
  const rawText = payload.candidates?.[0]?.content?.parts?.[0]?.text;
  if (!rawText) {
    throw new AppError(502, "Gemini returned an empty response");
  }

  return parseGeminiJsonResponse(rawText);
}

export async function summarizeTenderTextWithGemini(
  tenderText: string,
): Promise<TenderSummaryStructured> {
  const sections = partitionTenderText(tenderText);
  const partials: TenderSummaryStructured[] = [];

  for (let i = 0; i < sections.length; i += 1) {
    partials.push(
      await extractSectionWithGemini(sections[i]!, i, sections.length),
    );
  }

  return mergePartialSummaries(partials);
}
