import type { z } from 'zod'

export type FieldErrors = Record<string, string>

/** Validates `values` with a zod schema and returns the first error per field (empty object = valid). */
export function validate<T>(schema: z.ZodType<T>, values: unknown): FieldErrors {
  const result = schema.safeParse(values)
  if (result.success) return {}
  const errors: FieldErrors = {}
  for (const issue of result.error.issues) {
    const key = String(issue.path[0] ?? 'form')
    errors[key] ??= issue.message
  }
  return errors
}
