import { Request, Response, NextFunction, RequestHandler } from 'express'
import { AppError } from '../../../../lib/errors'
import { verifyAccessToken } from '../../domain/tokens'
import type { Role } from '../../data-access/auth.repository'

export interface AuthenticatedUser {
  id: number
  role: Role
}

declare global {
  namespace Express {
    interface Request {
      user?: AuthenticatedUser
    }
  }
}

function unauthorized(): AppError {
  return new AppError(401, 'UNAUTHORIZED', 'A valid Bearer access token is required.')
}

export default function authenticate(req: Request, _res: Response, next: NextFunction): void {
  const match = /^Bearer +(\S+)$/i.exec(req.get('authorization') ?? '')
  if (!match) {
    next(unauthorized())
    return
  }
  try {
    const claims = verifyAccessToken(match[1])
    req.user = { id: claims.userId, role: claims.role }
    next()
  } catch (error) {
    next(error)
  }
}

export function requireRole(...roles: Role[]): RequestHandler {
  return (req: Request, _res: Response, next: NextFunction): void => {
    if (!req.user) {
      next(unauthorized())
      return
    }
    if (!roles.includes(req.user.role)) {
      next(new AppError(403, 'FORBIDDEN', 'You do not have permission to perform this action.'))
      return
    }
    next()
  }
}
