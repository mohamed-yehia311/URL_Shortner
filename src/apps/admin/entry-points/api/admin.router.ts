import express, { Request, Response } from 'express'
import authenticate, { requireRole } from '../../../auth/entry-points/api/authenticate.middleware'
import { listQuerySchema } from '../../../links/entry-points/api/links.schemas'
import adminService from '../../domain/admin.service'
import { parseOrThrow } from '../../../../lib/validation'

const router = express.Router()

router.use(authenticate, requireRole('ADMIN'))

// GET /api/v1/admin/users?page=1&limit=20
router.get('/users', async (req: Request, res: Response) => {
  const paging = parseOrThrow(listQuerySchema, req.query, 'query')
  res.status(200).json(await adminService.listUsers(paging))
})

export default router
