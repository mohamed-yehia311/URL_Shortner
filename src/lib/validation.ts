import { z } from 'zod'
import { AppError } from './errors'

/**
 * Parses untrusted input with a zod schema (SRS API-03).
 * On failure throws a 422 VALIDATION_ERROR with one `{ field, message }` entry per issue.
 * `rootName` names the input when the issue is about the input as a whole (e.g. "body", "query").
 */
export function parseOrThrow<T>(schema: z.ZodType<T>, input: unknown, rootName = 'body'): T {
  const result = schema.safeParse(input)
  if (result.success) {
    return result.data
  }
  const details = result.error.issues.map((issue) => ({
    field: issue.path.length > 0 ? issue.path.map(String).join('.') : rootName,
    message: issue.message,
  }))
  throw new AppError(422, 'VALIDATION_ERROR', 'Request validation failed.', details)
}
