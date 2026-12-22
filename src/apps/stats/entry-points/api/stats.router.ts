import express, { Request, Response } from 'express'
import { z } from 'zod'
import authenticate from '../../../auth/entry-points/api/authenticate.middleware'
import { actorOf } from '../../../links/entry-points/api/links.router'
import { linkIdParamsSchema } from '../../../links/entry-points/api/links.schemas'
import statsService from '../../domain/stats.service'
import { parseOrThrow } from '../../../../lib/validation'

const router = express.Router()

const day = z.iso.date('Must be a date in YYYY-MM-DD format.')
const statsQuerySchema = z.object({ from: day.optional(), to: day.optional() })

// GET /api/v1/links/:id/stats?from=YYYY-MM-DD&to=YYYY-MM-DD (4.4)
router.get('/:id/stats', authenticate, async (req: Request, res: Response) => {
  const { id } = parseOrThrow(linkIdParamsSchema, req.params, 'params')
  const range = parseOrThrow(statsQuerySchema, req.query, 'query')
  const stats = await statsService.getLinkStats(actorOf(req), id, {
    ...(range.from !== undefined && { from: range.from }),
    ...(range.to !== undefined && { to: range.to }),
  })
  res.status(200).json(stats)
})

export default router
