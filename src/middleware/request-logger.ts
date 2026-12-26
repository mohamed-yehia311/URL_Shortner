import { Request, Response, NextFunction } from 'express'
import logger from '../lib/logger'

export default function requestLogger(req: Request, res: Response, next: NextFunction): void {
  const startedAt = process.hrtime.bigint()

  let logged = false
  const log = (aborted: boolean): void => {
    if (logged) return
    logged = true
    const durationMs = Number(process.hrtime.bigint() - startedAt) / 1e6
    const fields: Record<string, unknown> = {
      method: req.method,
      path: req.originalUrl.split('?')[0],
      // Nothing was sent if the client left before the response: report no status rather than the default 200.
      status: aborted && !res.headersSent ? null : res.statusCode,
      duration_ms: Math.round(durationMs * 100) / 100,
    }
    if (aborted) fields.aborted = true
    logger.info(fields, aborted ? 'request aborted' : 'request completed')
  }

  res.on('finish', () => log(false))
  // 'close' without a prior 'finish' means the client went away before the response was sent.
  res.on('close', () => log(true))

  next()
}
