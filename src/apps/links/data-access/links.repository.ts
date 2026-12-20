import pool, { Queryable } from '../../../lib/db'

export interface LinkRecord {
  id: number
  user_id: number
  short_key: string
  original_url: string
  is_active: boolean
  expires_at: Date | null
  created_at: Date
  updated_at: Date
  deleted_at: Date | null
}

export interface NewLink {
  userId: number
  originalUrl: string
  expiresAt: Date | null
  /** null for generated keys: set to Base62(id) right after the insert, in the same transaction (LINK-01). */
  shortKey: string | null
}

export interface LinkChanges {
  originalUrl?: string
  expiresAt?: Date | null
  isActive?: boolean
}

const LINK_COLUMNS = 'id, user_id, short_key, original_url, is_active, expires_at, created_at, updated_at, deleted_at'

export async function insertLink(input: NewLink, db: Queryable = pool): Promise<LinkRecord> {
  const result = await db.query<LinkRecord>(
    `INSERT INTO urls (user_id, original_url, expires_at, short_key)
     VALUES ($1, $2, $3, $4)
     RETURNING ${LINK_COLUMNS}`,
    [input.userId, input.originalUrl, input.expiresAt, input.shortKey],
  )
  return result.rows[0]
}

export async function setShortKey(id: number, shortKey: string, db: Queryable): Promise<LinkRecord> {
  const result = await db.query<LinkRecord>(
    `UPDATE urls SET short_key = $2 WHERE id = $1 RETURNING ${LINK_COLUMNS}`,
    [id, shortKey],
  )
  return result.rows[0]
}

/** Returns the link even when soft-deleted; the service decides what that means. */
export async function findLinkById(id: number): Promise<LinkRecord | undefined> {
  const result = await pool.query<LinkRecord>(`SELECT ${LINK_COLUMNS} FROM urls WHERE id = $1`, [id])
  return result.rows[0]
}

/** Redirect lookup by the unique short_key index (RED-01). Includes soft-deleted rows. */
export async function findLinkByShortKey(shortKey: string): Promise<LinkRecord | undefined> {
  const result = await pool.query<LinkRecord>(`SELECT ${LINK_COLUMNS} FROM urls WHERE short_key = $1`, [shortKey])
  return result.rows[0]
}

/** A user's links that are not deleted, newest first (index urls(user_id, created_at DESC)). */
export async function listLinksByUser(
  userId: number,
  limit: number,
  offset: number,
): Promise<{ links: LinkRecord[]; total: number }> {
  const [page, count] = await Promise.all([
    pool.query<LinkRecord>(
      `SELECT ${LINK_COLUMNS} FROM urls
       WHERE user_id = $1 AND deleted_at IS NULL
       ORDER BY created_at DESC, id DESC
       LIMIT $2 OFFSET $3`,
      [userId, limit, offset],
    ),
    pool.query<{ total: number }>(
      `SELECT count(*) AS total FROM urls WHERE user_id = $1 AND deleted_at IS NULL`,
      [userId],
    ),
  ])
  return { links: page.rows, total: count.rows[0].total }
}

/**
 * Updates only the provided columns (fixed whitelist, values parameterised) and bumps updated_at.
 * Returns undefined if the link does not exist or was deleted meanwhile.
 */
export async function updateLink(id: number, changes: LinkChanges): Promise<LinkRecord | undefined> {
  const assignments: string[] = []
  const values: unknown[] = []
  const assign = (column: string, value: unknown): void => {
    values.push(value)
    assignments.push(`${column} = $${values.length}`)
  }
  if (changes.originalUrl !== undefined) assign('original_url', changes.originalUrl)
  if (changes.expiresAt !== undefined) assign('expires_at', changes.expiresAt)
  if (changes.isActive !== undefined) assign('is_active', changes.isActive)
  assignments.push('updated_at = now()')
  values.push(id)

  const result = await pool.query<LinkRecord>(
    `UPDATE urls SET ${assignments.join(', ')}
     WHERE id = $${values.length} AND deleted_at IS NULL
     RETURNING ${LINK_COLUMNS}`,
    values,
  )
  return result.rows[0]
}

/** Soft delete: the row (and so its short_key) stays, so the key is never reused (LINK-04). */
export async function softDeleteLink(id: number): Promise<void> {
  await pool.query(`UPDATE urls SET deleted_at = now(), updated_at = now() WHERE id = $1 AND deleted_at IS NULL`, [id])
}

export default {
  insertLink,
  setShortKey,
  findLinkById,
  findLinkByShortKey,
  listLinksByUser,
  updateLink,
  softDeleteLink,
}
