import jwt from 'jsonwebtoken'
import config from '../../../config'
import { AppError } from '../../../lib/errors'
import type { Role } from '../data-access/auth.repository'

export const ACCESS_TOKEN_TTL_SECONDS = 15 * 60 // AUTH-05
const ROLES: readonly Role[] = ['USER', 'ADMIN']

export interface AccessTokenClaims {
  userId: number
  role: Role
}

function invalidToken(): AppError {
  return new AppError(401, 'INVALID_TOKEN', 'Access token is invalid or expired.')
}

export function createAccessToken(user: { id: number; role: Role }): string {
  return jwt.sign({ role: user.role }, config.ACCESS_TOKEN_SECRET, {
    algorithm: 'HS256',
    subject: String(user.id),
    expiresIn: ACCESS_TOKEN_TTL_SECONDS,
  })
}

export function verifyAccessToken(token: string): AccessTokenClaims {
  let payload: string | jwt.JwtPayload
  try {
    payload = jwt.verify(token, config.ACCESS_TOKEN_SECRET, { algorithms: ['HS256'] })
  } catch {
    throw invalidToken()
  }

  if (
    typeof payload !== 'object' ||
    typeof payload.sub !== 'string' ||
    !/^[1-9]\d{0,15}$/.test(payload.sub) ||
    typeof payload.exp !== 'number' ||
    !ROLES.includes(payload.role)
  ) {
    throw invalidToken()
  }
  return { userId: Number(payload.sub), role: payload.role as Role }
}
