import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import * as z from "zod";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Load root or backend .env if present (Node 20.12+ built-in, no extra package needed)
for (const candidate of [
  path.resolve(__dirname, "../../.env"),
  path.resolve(__dirname, "../../../../.env"),
]) {
  if (fs.existsSync(candidate) && typeof process.loadEnvFile === "function") {
    process.loadEnvFile(candidate);
  }
}

const envSchema = z.object({
  NODE_ENV: z
    .enum(["development", "test", "production"])
    .default("development"),
  PORT: z.coerce.number().int().positive().default(4000),
  CORS_ORIGIN: z.string().trim().min(1).default("http://localhost:3000"),
  JWT_SECRET: z
    .string()
    .min(16, "JWT_SECRET must be at least 16 characters")
    .default("dev-only-jwt-secret-change-in-prod"),
  JWT_EXPIRES_IN: z.string().trim().min(1).default("7d"),
  R2_ENDPOINT: z.string().trim().optional(),
  R2_REGION: z.string().trim().default("auto"),
  R2_BUCKET_NAME: z.string().trim().optional(),
  R2_ACCESS_KEY_ID: z.string().trim().optional(),
  R2_SECRET_ACCESS_KEY: z.string().trim().optional(),
  R2_SIGNED_URL_TTL_SECONDS: z.coerce
    .number()
    .int()
    .positive()
    .max(3600)
    .default(300),
  GEMINI_API_KEY: z.string().trim().optional(),
  GEMINI_MODEL: z.string().trim().default("gemini-2.5-flash"),
});

const parsed = envSchema.safeParse(process.env);
if (!parsed.success) {
  console.error("Invalid environment configuration:", parsed.error.issues);
  process.exit(1);
}

if (
  parsed.data.NODE_ENV === "production" &&
  parsed.data.JWT_SECRET === "dev-only-jwt-secret-change-in-prod"
) {
  console.error("JWT_SECRET must be explicitly set in production.");
  process.exit(1);
}

export const env = parsed.data;
