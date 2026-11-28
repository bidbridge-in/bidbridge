import type * as z from "zod";
import { AppError } from "./AppError.js";

export function parseOrThrow<TSchema extends z.ZodType>(
  schema: TSchema,
  input: unknown,
): z.infer<TSchema> {
  const result = schema.safeParse(input);
  if (!result.success) {
    const message = result.error.issues[0]?.message || "Invalid input";
    throw new AppError(400, message);
  }
  return result.data;
}
