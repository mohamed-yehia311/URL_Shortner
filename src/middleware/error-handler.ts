import { Request, Response, NextFunction } from 'express'
import { AppError } from '../lib/errors'
import logger from '../lib/logger'

interface HttpError extends Error {
  type?: string
  status?: number
  expose?: boolean
}

function toAppError(error: unknown): AppError | undefined {
  if (error instanceof AppError) {
    return error
  }
  const httpError = error as HttpError | undefined
  const type = httpError?.type
  if (type === 'entity.parse.failed') {
    return new AppError(422, 'VALIDATION_ERROR', 'Request body must be valid JSON.', [
      { field: 'body', message: 'Malformed JSON.' },
    ])
  }
  if (type === 'entity.too.large') {
    return new AppError(413, 'PAYLOAD_TOO_LARGE', 'Request body is too large.')
  }
  if (error instanceof URIError) {
    return new AppError(404, 'NOT_FOUND', 'Route not found.')
  }
  if (type === 'charset.unsupported' || type === 'encoding.unsupported') {
    return new AppError(415, 'UNSUPPORTED_MEDIA_TYPE', 'Request body encoding is not supported.')
  }
  if (httpError?.expose === true && typeof httpError.status === 'number' && httpError.status >= 400 && httpError.status < 500) {
    return new AppError(httpError.status, 'BAD_REQUEST', 'The request could not be processed.')
  }
  return undefined
}

export function notFoundHandler(_req: Request, _res: Response, next: NextFunction): void {
  next(new AppError(404, 'NOT_FOUND', 'Route not found.'))
}


export default function errorHandler(error: unknown, req: Request, res: Response, next: NextFunction): void {
  if (res.headersSent) {
    next(error)
    return
  }

  const appError = toAppError(error)
  if (appError) {
    res.status(appError.statusCode).json({
      error: { code: appError.code, message: appError.message, details: appError.details },
    })
    return
  }

  logger.error({ err: error, method: req.method, path: req.originalUrl?.split('?')[0] }, 'unhandled error')
  res.status(500).json({
    error: { code: 'INTERNAL_ERROR', message: 'An unexpected error occurred.', details: [] },
  })
}
