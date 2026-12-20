import express, { Request, Response } from 'express'
import healthRepo from '../../data-access/health.repository'
import { AppError } from '../../../../lib/errors'
import logger from '../../../../lib/logger'

const router = express.Router()

router.get('/health', async (_req: Request, res: Response) => {
  try {
    await healthRepo.pingDatabase()
  } catch (error) {
    logger.warn({ err: error }, 'health check failed: database unreachable')
    throw new AppError(503, 'DATABASE_UNAVAILABLE', 'Database is not reachable.')
  }
  res.status(200).json({ status: 'ok' })
})

export default router
