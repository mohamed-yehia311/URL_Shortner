import { z } from 'zod'
import { getOriginalUrlProblem } from '../../domain/url-policy'
import { isReservedKey } from '../../domain/links.service'

export const ALIAS_PATTERN = /^[A-Za-z0-9_-]{3,16}$/ // LINK-02
export const DEFAULT_PAGE_LIMIT = 20
export const MAX_PAGE_LIMIT = 100 // 4.3

const originalUrl = z.string({ error: 'original_url is required.' }).superRefine((value, ctx) => {
  const problem = getOriginalUrlProblem(value)
  if (problem) {
    ctx.addIssue({ code: 'custom', message: problem })
  }
})

const customAlias = z
  .string()
  .regex(ALIAS_PATTERN, 'Alias must be 3-16 characters: letters, digits, "_" or "-".')
  .refine((value) => !isReservedKey(value), 'This alias is reserved.')

const isoDateTime = z.iso
  .datetime({ offset: true, error: 'Must be an ISO-8601 date-time with a timezone, e.g. 2027-01-31T12:00:00Z.' })
  .transform((value) => new Date(value))

export const createLinkSchema = z.object({
  original_url: originalUrl,
  custom_alias: customAlias.optional(),
  expires_at: isoDateTime.optional(),
})

export const updateLinkSchema = z
  .object({
    original_url: originalUrl.optional(),
    expires_at: isoDateTime.nullable().optional(),
    is_active: z.boolean().optional(),
  })
  .strict()
  .refine((body) => Object.keys(body).length > 0, 'Provide at least one of original_url, expires_at, is_active.')

export const listQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce
    .number()
    .int()
    .min(1)
    .default(DEFAULT_PAGE_LIMIT)
    .transform((value) => Math.min(value, MAX_PAGE_LIMIT)),
})

export const linkIdParamsSchema = z.object({
  id: z
    .string()
    .regex(/^[1-9]\d{0,14}$/, 'Link id must be a positive integer.')
    .transform(Number),
})
