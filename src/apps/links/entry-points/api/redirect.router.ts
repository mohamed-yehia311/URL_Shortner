import express, { Request, Response } from 'express'
import linksService from '../../domain/links.service'

const router = express.Router()

router.get('/:shortKey', async (req: Request, res: Response) => {
  res.set('Cache-Control', 'no-store')
  const target = await linksService.resolveRedirect(
    String(req.params.shortKey),
    { referrer: req.get('referer'), userAgent: req.get('user-agent') },
    { countClick: req.method === 'GET' },
  )
  res.redirect(302, target)
})

export default router
