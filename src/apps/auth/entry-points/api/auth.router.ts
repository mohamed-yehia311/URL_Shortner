import express, { CookieOptions, Request, Response } from 'express'
import authService, { REFRESH_TOKEN_TTL_MS } from '../../domain/auth.service'
import { ACCESS_TOKEN_TTL_SECONDS } from '../../domain/tokens'
import { AppError } from '../../../../lib/errors'
import { parseOrThrow } from '../../../../lib/validation'
import { loginSchema, signupSchema } from './auth.schemas'

const router = express.Router()

export const REFRESH_COOKIE = 'refresh_token'

const refreshCookieOptions: CookieOptions = {
  httpOnly: true,
  secure: true,
  sameSite: 'strict',
  path: '/api/v1/auth',
}

function setRefreshCookie(res: Response, token: string): void {
  res.cookie(REFRESH_COOKIE, token, { ...refreshCookieOptions, maxAge: REFRESH_TOKEN_TTL_MS })
}

function clearRefreshCookie(res: Response): void {
  res.clearCookie(REFRESH_COOKIE, refreshCookieOptions)
}

function readRefreshCookie(req: Request): string | undefined {
  const value: unknown = req.cookies?.[REFRESH_COOKIE]
  return typeof value === 'string' && value.length > 0 ? value : undefined
}

function accessTokenBody(accessToken: string) {
  return { access_token: accessToken, token_type: 'Bearer', expires_in: ACCESS_TOKEN_TTL_SECONDS }
}

// POST /api/v1/auth/signup (AUTH-01..04)
router.post('/signup', async (req: Request, res: Response) => {
  const input = parseOrThrow(signupSchema, req.body)
  const user = await authService.signup(input)
  res.status(201).json(user)
})

// POST /api/v1/auth/login (AUTH-05..07)
router.post('/login', async (req: Request, res: Response) => {
  const { email, password } = parseOrThrow(loginSchema, req.body)
  const session = await authService.login(email, password)
  setRefreshCookie(res, session.refreshToken)
  res.set('Cache-Control', 'no-store') // token responses must not be cached (RFC 6749 5.1)
  res.status(200).json({ user: session.user, ...accessTokenBody(session.accessToken) })
})

// POST /api/v1/auth/refresh (AUTH-08)
router.post('/refresh', async (req: Request, res: Response) => {
  const presented = readRefreshCookie(req)
  if (!presented) {
    throw new AppError(401, 'INVALID_REFRESH_TOKEN', 'Refresh token is invalid or expired.')
  }
  try {
    const tokens = await authService.refresh(presented)
    setRefreshCookie(res, tokens.refreshToken)
    res.set('Cache-Control', 'no-store')
    res.status(200).json(accessTokenBody(tokens.accessToken))
  } catch (error) {
    if (error instanceof AppError && error.statusCode === 401) {
      clearRefreshCookie(res)
    }
    throw error
  }
})

// POST /api/v1/auth/logout (AUTH-09)
router.post('/logout', async (req: Request, res: Response) => {
  await authService.logout(readRefreshCookie(req))
  clearRefreshCookie(res)
  res.status(204).end()
})

export default router
