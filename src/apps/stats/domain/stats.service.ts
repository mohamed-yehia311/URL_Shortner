import { AppError } from '../../../lib/errors'
import linksService, { Actor } from '../../links/domain/links.service'
import statsRepo, { DailyClicks, ReferrerClicks } from '../data-access/stats.repository'

export const DEFAULT_RANGE_DAYS = 30 
export const MAX_RANGE_DAYS = 90
export const TOP_REFERRERS = 10

const DAY_MS = 86_400_000

export interface DateRange {
  from: string // YYYY-MM-DD, inclusive, UTC
  to: string // YYYY-MM-DD, inclusive, UTC
}

export interface LinkStats {
  link_id: number
  from: string
  to: string
  total_clicks: number
  clicks_per_day: DailyClicks[]
  top_referrers: ReferrerClicks[]
}

const toDay = (date: Date): string => date.toISOString().slice(0, 10)
const parseDay = (day: string): Date => new Date(`${day}T00:00:00Z`)
const addDays = (day: string, days: number): string => toDay(new Date(parseDay(day).getTime() + days * DAY_MS))

function rangeError(field: 'from' | 'to', message: string): AppError {
  return new AppError(422, 'VALIDATION_ERROR', 'Request validation failed.', [{ field, message }])
}


export function resolveRange(
  requested: { from?: string; to?: string },
  createdAt: Date,
  today: Date = new Date(),
): DateRange {
  const todayDay = toDay(today)
  const createdDay = toDay(createdAt)
  const to = requested.to ?? todayDay
  if (to > todayDay) {
    throw rangeError('to', `"to" must not be after today (${todayDay}, UTC).`)
  }
  const from = requested.from ?? addDays(to, -(DEFAULT_RANGE_DAYS - 1))
  if (from > to) {
    throw rangeError('from', '"from" must not be after "to".')
  }
  const days = (parseDay(to).getTime() - parseDay(from).getTime()) / DAY_MS + 1
  if (days > MAX_RANGE_DAYS) {
    throw rangeError('from', `The range may cover at most ${MAX_RANGE_DAYS} days.`)
  }
  if (to < createdDay) {
    throw rangeError('to', `"to" must not be before the link was created (${createdDay}, UTC).`)
  }
  return { from: from < createdDay ? createdDay : from, to }
}

function fillDays(range: DateRange, rows: DailyClicks[]): DailyClicks[] {
  const byDay = new Map(rows.map((row) => [row.date, row.clicks]))
  const days: DailyClicks[] = []
  for (let day = range.from; day <= range.to; day = addDays(day, 1)) {
    days.push({ date: day, clicks: byDay.get(day) ?? 0 })
  }
  return days
}


export async function getLinkStats(
  actor: Actor,
  linkId: number,
  requested: { from?: string; to?: string },
  today: Date = new Date(),
): Promise<LinkStats> {
  const link = await linksService.getLink(actor, linkId)
  const range = resolveRange(requested, link.created_at, today)
  const toExclusive = addDays(range.to, 1)
  const [perDay, referrers] = await Promise.all([
    statsRepo.clicksPerDay(link.id, range.from, toExclusive),
    statsRepo.topReferrers(link.id, range.from, toExclusive, TOP_REFERRERS),
  ])
  const days = fillDays(range, perDay)
  return {
    link_id: link.id,
    from: range.from,
    to: range.to,
    total_clicks: days.reduce((sum, day) => sum + day.clicks, 0),
    clicks_per_day: days,
    top_referrers: referrers,
  }
}

export default { getLinkStats }
