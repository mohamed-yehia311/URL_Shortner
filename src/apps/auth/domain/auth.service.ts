import argon2 from 'argon2'
import crypto from 'crypto'
import { withTransaction } from '../../../lib/db'
import { AppError, isPgError, PG_UNIQUE_VIOLATION } from '../../../lib/errors'
import authRepo, { UserRecord } from '../data-access/auth.repository'
import { createAccessToken } from './tokens'

export const REFRESH_TOKEN_TTL_MS = 7 * 24 * 60 * 60 * 1000 // AUTH-05: 7 days

export const REUSE_GRACE_MS = 10_000

export type PublicUser = UserRecord

export interface IssuedTokens {
  accessToken: string
  refreshToken: string
  refreshTokenExpiresAt: Date
}

export interface Session extends IssuedTokens {
  user: PublicUser
}

function invalidCredentials(): AppError {
  // AUTH-07: the same error for an unknown email and a wrong password.
  return new AppError(401, 'INVALID_CREDENTIALS', 'Email or password is incorrect.')
}

function invalidRefreshToken(): AppError {
  return new AppError(401, 'INVALID_REFRESH_TOKEN', 'Refresh token is invalid or expired.')
}

export function hashRefreshToken(token: string): string {
  return crypto.createHash('sha256').update(token).digest('hex')
}

function generateRefreshToken(): { token: string; tokenHash: string; expiresAt: Date } {
  const token = crypto.randomBytes(32).toString('base64url')
  return { token, tokenHash: hashRefreshToken(token), expiresAt: new Date(Date.now() + REFRESH_TOKEN_TTL_MS) }
}

let dummyHash: Promise<string> | undefined
function getDummyHash(): Promise<string> {
  dummyHash ??= argon2.hash('timing-equaliser-password', { type: argon2.argon2id })
  return dummyHash
}
getDummyHash().catch(() => {
  dummyHash = undefined
})

export async function signup(input: { email: string; password: string; name: string }): Promise<PublicUser> {
  const passwordHash = await argon2.hash(input.password, { type: argon2.argon2id })
  try {
    return await authRepo.createUser({ email: input.email, passwordHash, name: input.name })
  } catch (error) {
    if (isPgError(error, PG_UNIQUE_VIOLATION)) {
      throw new AppError(409, 'EMAIL_TAKEN', 'Email is already registered.')
    }
    throw error
  }
}

export async function login(email: string, password: string): Promise<Session> {
  const found = await authRepo.findUserByEmail(email)
  if (!found) {
    await argon2.verify(await getDummyHash(), password)
    throw invalidCredentials()
  }
  if (!(await argon2.verify(found.password_hash, password))) {
    throw invalidCredentials()
  }

  const { password_hash: _passwordHash, ...user } = found
  const refresh = generateRefreshToken()
  await authRepo.insertRefreshToken({ userId: user.id, tokenHash: refresh.tokenHash, expiresAt: refresh.expiresAt })

  return {
    user,
    accessToken: createAccessToken(user),
    refreshToken: refresh.token,
    refreshTokenExpiresAt: refresh.expiresAt,
  }
}

type RefreshOutcome = { ok: true; tokens: IssuedTokens } | { ok: false }


export async function refresh(presentedToken: string): Promise<IssuedTokens> {
  const outcome = await withTransaction<RefreshOutcome>(async (client) => {
    const record = await authRepo.findRefreshTokenForUpdate(hashRefreshToken(presentedToken), client)
    if (!record) {      return { ok: false }
    }
    if (record.revoked_ms_ago !== null) {
      if (record.revoked_ms_ago >= REUSE_GRACE_MS) {
        await authRepo.revokeAllUserRefreshTokens(record.user_id, client)
      }
      return { ok: false }
    }
    if (record.expired) {
      return { ok: false }
    }
    const user = await authRepo.findUserById(record.user_id, client)
    if (!user) {
      return { ok: false }
    }

    await authRepo.revokeRefreshToken(record.id, client)
    const next = generateRefreshToken()
    await authRepo.insertRefreshToken({ userId: user.id, tokenHash: next.tokenHash, expiresAt: next.expiresAt }, client)
    return {
      ok: true,
      tokens: { accessToken: createAccessToken(user), refreshToken: next.token, refreshTokenExpiresAt: next.expiresAt },
    }
  })

  if (!outcome.ok) {
    throw invalidRefreshToken()
  }
  return outcome.tokens
}

export async function logout(presentedToken: string | undefined): Promise<void> {
  if (!presentedToken) {
    return
  }
  await authRepo.revokeRefreshTokenByHash(hashRefreshToken(presentedToken))
}

export default { signup, login, refresh, logout }
