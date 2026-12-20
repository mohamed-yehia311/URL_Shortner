import express, { Request, Response } from 'express'
import authenticate from '../../../auth/entry-points/api/authenticate.middleware'
import linksService, { Actor } from '../../domain/links.service'
import type { LinkRecord } from '../../data-access/links.repository'
import { AppError } from '../../../../lib/errors'
import { parseOrThrow } from '../../../../lib/validation'
import { createLinkSchema, linkIdParamsSchema, listQuerySchema, updateLinkSchema } from './links.schemas'

const router = express.Router()

router.use(authenticate)

export function actorOf(req: Request): Actor {
  if (!req.user) {
    throw new AppError(401, 'UNAUTHORIZED', 'A valid Bearer access token is required.')
  }
  return { id: req.user.id, role: req.user.role }
}

export function toLinkResponse(link: LinkRecord) {
  return {
    id: link.id,
    user_id: link.user_id,
    short_key: link.short_key,
    original_url: link.original_url,
    is_active: link.is_active,
    expires_at: link.expires_at,
    created_at: link.created_at,
    updated_at: link.updated_at,
  }
}

function linkId(req: Request): number {
  return parseOrThrow(linkIdParamsSchema, req.params, 'params').id
}

// POST /api/v1/links
router.post('/', async (req: Request, res: Response) => {
  const body = parseOrThrow(createLinkSchema, req.body)
  const link = await linksService.createLink(actorOf(req), {
    originalUrl: body.original_url,
    ...(body.custom_alias !== undefined && { customAlias: body.custom_alias }),
    ...(body.expires_at !== undefined && { expiresAt: body.expires_at }),
  })
  res.status(201).json(toLinkResponse(link))
})

// GET /api/v1/links?page=1&limit=20
router.get('/', async (req: Request, res: Response) => {
  const paging = parseOrThrow(listQuerySchema, req.query, 'query')
  const result = await linksService.listLinks(actorOf(req), paging)
  res.status(200).json({ ...result, data: result.data.map(toLinkResponse) })
})

// GET /api/v1/links/:id
router.get('/:id', async (req: Request, res: Response) => {
  const link = await linksService.getLink(actorOf(req), linkId(req))
  res.status(200).json(toLinkResponse(link))
})

// PATCH /api/v1/links/:id
router.patch('/:id', async (req: Request, res: Response) => {
  const id = linkId(req)
  const body = parseOrThrow(updateLinkSchema, req.body)
  const link = await linksService.updateLink(actorOf(req), id, {
    ...(body.original_url !== undefined && { originalUrl: body.original_url }),
    ...(body.expires_at !== undefined && { expiresAt: body.expires_at }),
    ...(body.is_active !== undefined && { isActive: body.is_active }),
  })
  res.status(200).json(toLinkResponse(link))
})

// DELETE /api/v1/links/:id
router.delete('/:id', async (req: Request, res: Response) => {
  await linksService.deleteLink(actorOf(req), linkId(req))
  res.status(204).end()
})

export default router
