import pool, { Queryable } from '../../../lib/db'

export type Role = 'USER' | 'ADMIN'

export interface UserRecord {
  id: number
  email: string
  name: string
  role: Role
  created_at: Date
}

export interface UserWithPasswordHash extends UserRecord {
  password_hash: string
}

export interface RefreshTokenRecord {
  id: number
  user_id: number
  /** expires_at <= now(), judged by the database clock. */
  expired: boolean
  /** Milliseconds since revocation by the database clock, or null when the token is not revoked. */
  revoked_ms_ago: number | null
}

export interface NewRefreshToken {
  userId: number
  tokenHash: string
  expiresAt: Date
}

const USER_COLUMNS = 'id, email, name, role, created_at'

export async function createUser(input: { email: string; passwordHash: string; name: string }): Promise<UserRecord> {
  const result = await pool.query<UserRecord>(
    `INSERT INTO users (email, password_hash, name)
     VALUES ($1, $2, $3)
     RETURNING ${USER_COLUMNS}`,
    [input.email, input.passwordHash, input.name],
  )
  return result.rows[0]
}

export async function findUserByEmail(email: string): Promise<UserWithPasswordHash | undefined> {
  const result = await pool.query<UserWithPasswordHash>(
    `SELECT ${USER_COLUMNS}, password_hash FROM users WHERE email = $1`,
    [email],
  )
  return result.rows[0]
}

export async function findUserById(id: number, db: Queryable = pool): Promise<UserRecord | undefined> {
  const result = await db.query<UserRecord>(`SELECT ${USER_COLUMNS} FROM users WHERE id = $1`, [id])
  return result.rows[0]
}

export async function insertRefreshToken(token: NewRefreshToken, db: Queryable = pool): Promise<void> {
  await db.query(
    `INSERT INTO refresh_tokens (user_id, token_hash, expires_at) VALUES ($1, $2, $3)`,
    [token.userId, token.tokenHash, token.expiresAt],
  )
}


export async function findRefreshTokenForUpdate(tokenHash: string, db: Queryable): Promise<RefreshTokenRecord | undefined> {
  const result = await db.query<RefreshTokenRecord>(
    `SELECT id, user_id,
            expires_at <= now() AS expired,
            CASE WHEN revoked_at IS NULL THEN NULL
                 ELSE (extract(epoch FROM now() - revoked_at) * 1000)::float8 END AS revoked_ms_ago
     FROM refresh_tokens
     WHERE token_hash = $1
     FOR UPDATE`,
    [tokenHash],
  )
  return result.rows[0]
}

export async function revokeRefreshToken(id: number, db: Queryable): Promise<void> {
  await db.query(`UPDATE refresh_tokens SET revoked_at = now() WHERE id = $1 AND revoked_at IS NULL`, [id])
}

export async function revokeAllUserRefreshTokens(userId: number, db: Queryable): Promise<void> {
  await db.query(`UPDATE refresh_tokens SET revoked_at = now() WHERE user_id = $1 AND revoked_at IS NULL`, [userId])
}

export async function revokeRefreshTokenByHash(tokenHash: string): Promise<void> {
  await pool.query(`UPDATE refresh_tokens SET revoked_at = now() WHERE token_hash = $1 AND revoked_at IS NULL`, [tokenHash])
}

export default {
  createUser,
  findUserByEmail,
  findUserById,
  insertRefreshToken,
  findRefreshTokenForUpdate,
  revokeRefreshToken,
  revokeAllUserRefreshTokens,
  revokeRefreshTokenByHash,
}
