import { withTransaction } from '../../../lib/db'
import { encodeBase62 } from '../../../lib/base62'
import { AppError, isPgError, PG_FOREIGN_KEY_VIOLATION, PG_UNIQUE_VIOLATION } from '../../../lib/errors'
import logger from '../../../lib/logger'
import clicksService, { Visit } from '../../stats/domain/clicks.service'
import { getLinkStatus } from './link-status'
import type { Role } from '../../auth/data-access/auth.repository'
import linksRepo, { LinkChanges, LinkRecord } from '../data-access/links.repository'

export interface Actor {
  id: number
  role: Role
}

export interface CreateLinkInput {
  originalUrl: string
  customAlias?: string
  expiresAt?: Date
}

export interface LinkPage {
  data: LinkRecord[]
  page: number
  limit: number
  total: number
}

export const MAX_KEY_ATTEMPTS = 5

const RESERVED_KEYS = new Set(['api', 'api-docs', 'health'])

export function isReservedKey(key: string): boolean {
  return RESERVED_KEYS.has(key.toLowerCase())
}

function linkNotFound(): AppError {
  return new AppError(404, 'LINK_NOT_FOUND', 'Link not found.')
}

function assertFutureExpiry(expiresAt: Date | null | undefined): void {
  if (expiresAt && expiresAt.getTime() <= Date.now()) {
    throw new AppError(422, 'VALIDATION_ERROR', 'Request validation failed.', [
      { field: 'expires_at', message: 'expires_at must be in the future.' },
    ])
  }
}

class KeyUnavailable extends Error {}

async function createWithGeneratedKey(actor: Actor, input: CreateLinkInput): Promise<LinkRecord> {
  for (let attempt = 1; attempt <= MAX_KEY_ATTEMPTS; attempt += 1) {
    try {
      return await withTransaction(async (client) => {
        const inserted = await linksRepo.insertLink(
          { userId: actor.id, originalUrl: input.originalUrl, expiresAt: input.expiresAt ?? null, shortKey: null },
          client,
        )
        const key = encodeBase62(inserted.id)
        if (isReservedKey(key)) {
          throw new KeyUnavailable(key)
        }
        return await linksRepo.setShortKey(inserted.id, key, client)
      })
    } catch (error) {
      if (!(error instanceof KeyUnavailable) && !isPgError(error, PG_UNIQUE_VIOLATION)) {
        throw error
      }
    }
  }
  throw new Error(`Could not allocate a unique short key after ${MAX_KEY_ATTEMPTS} attempts`)
}

export async function createLink(actor: Actor, input: CreateLinkInput): Promise<LinkRecord> {
  assertFutureExpiry(input.expiresAt)
  try {
    return input.customAlias ? await createWithAlias(actor, input, input.customAlias) : await createWithGeneratedKey(actor, input)
  } catch (error) {
    if (isPgError(error, PG_FOREIGN_KEY_VIOLATION)) {
      // The account was deleted while its access token is still valid.
      throw new AppError(401, 'UNAUTHORIZED', 'The account for this token no longer exists.')
    }
    throw error
  }
}

async function createWithAlias(actor: Actor, input: CreateLinkInput, customAlias: string): Promise<LinkRecord> {
  try {
    return await linksRepo.insertLink({
      userId: actor.id,
      originalUrl: input.originalUrl,
      expiresAt: input.expiresAt ?? null,
      shortKey: customAlias,
    })
  } catch (error) {
    if (isPgError(error, PG_UNIQUE_VIOLATION)) {
      // Taken by a live link or by a deleted one: deleted keys are never reused (LINK-04).
      throw new AppError(409, 'ALIAS_TAKEN', 'This alias is already taken.')
    }
    throw error
  }
}

export async function listLinks(actor: Actor, paging: { page: number; limit: number }): Promise<LinkPage> {
  const offset = (paging.page - 1) * paging.limit
  const { links, total } = await linksRepo.listLinksByUser(actor.id, paging.limit, offset)
  return { data: links, page: paging.page, limit: paging.limit, total }
}


export async function getLink(actor: Actor, id: number): Promise<LinkRecord> {
  const found = await linksRepo.findLinkById(id)
  if (!found || found.deleted_at || (found.user_id !== actor.id && actor.role !== 'ADMIN')) {
    throw linkNotFound()
  }
  return found
}

export async function updateLink(actor: Actor, id: number, changes: LinkChanges): Promise<LinkRecord> {
  await getLink(actor, id)
  assertFutureExpiry(changes.expiresAt)
  const updated = await linksRepo.updateLink(id, changes)
  if (!updated) {
    throw linkNotFound()
  }
  return updated
}

export async function deleteLink(actor: Actor, id: number): Promise<void> {
  await getLink(actor, id)
  await linksRepo.softDeleteLink(id)
}

const SHORT_KEY_PATTERN = /^[A-Za-z0-9_-]{1,16}$/


export async function resolveRedirect(
  shortKey: string,
  visit: Visit,
  options: { countClick: boolean } = { countClick: true },
): Promise<string> {
  if (!SHORT_KEY_PATTERN.test(shortKey)) {
    throw linkNotFound()
  }
  const link = await linksRepo.findLinkByShortKey(shortKey)
  const status = link ? getLinkStatus(link) : 'deleted'
  if (!link || status === 'deleted') {
    throw linkNotFound()
  }
  if (status !== 'active') {
    throw new AppError(410, 'LINK_GONE', 'This link has expired or been disabled.')
  }
  if (!/^https?:\/\//i.test(link.original_url)) {
    logger.warn({ link_id: link.id }, 'refusing to redirect to a non-http(s) URL')
    throw linkNotFound()
  }

  if (options.countClick) {
    try {
      await clicksService.recordClick(link.id, visit)
    } catch (error) {
      logger.error({ err: error, link_id: link.id }, 'failed to record click')
    }
  }
  return link.original_url
}

export default { createLink, listLinks, getLink, updateLink, deleteLink, resolveRedirect }
