import pool from '../../../lib/db'

export interface NewClick {
  urlId: number
  referrer: string | null
  userAgent: string | null
}

export async function insertClick(click: NewClick): Promise<void> {
  await pool.query(`INSERT INTO clicks (url_id, referrer, user_agent) VALUES ($1, $2, $3)`, [
    click.urlId,
    click.referrer,
    click.userAgent,
  ])
}

export interface DailyClicks {
  date: string
  clicks: number
}

export interface ReferrerClicks {
  referrer: string
  clicks: number
}

export const CLICKS_PER_DAY_SQL = `SELECT to_char(date_trunc('day', clicked_at AT TIME ZONE 'UTC'), 'YYYY-MM-DD') AS date,
            count(*) AS clicks
     FROM clicks
     WHERE url_id = $1
       AND clicked_at >= ($2::date)::timestamp AT TIME ZONE 'UTC'
       AND clicked_at <  ($3::date)::timestamp AT TIME ZONE 'UTC'
     GROUP BY 1
     ORDER BY 1`

export const TOP_REFERRERS_SQL = `SELECT referrer, count(*) AS clicks
     FROM clicks
     WHERE url_id = $1
       AND clicked_at >= ($2::date)::timestamp AT TIME ZONE 'UTC'
       AND clicked_at <  ($3::date)::timestamp AT TIME ZONE 'UTC'
       AND referrer IS NOT NULL
     GROUP BY referrer
     ORDER BY clicks DESC, referrer ASC
     LIMIT $4`

export async function clicksPerDay(urlId: number, fromDate: string, toDateExclusive: string): Promise<DailyClicks[]> {
  const result = await pool.query<DailyClicks>(
    CLICKS_PER_DAY_SQL,
    [urlId, fromDate, toDateExclusive],
  )
  return result.rows
}

export async function topReferrers(
  urlId: number,
  fromDate: string,
  toDateExclusive: string,
  limit: number,
): Promise<ReferrerClicks[]> {
  const result = await pool.query<ReferrerClicks>(
    TOP_REFERRERS_SQL,
    [urlId, fromDate, toDateExclusive, limit],
  )
  return result.rows
}

export default { insertClick, clicksPerDay, topReferrers }
