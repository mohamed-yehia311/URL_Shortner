import statsRepo from '../data-access/stats.repository'

export const MAX_HEADER_LENGTH = 2048

export interface Visit {
  referrer?: string
  userAgent?: string
}

function clean(value: string | undefined): string | null {
  const trimmed = value?.trim()
  return trimmed ? trimmed.slice(0, MAX_HEADER_LENGTH) : null
}

export async function recordClick(urlId: number, visit: Visit): Promise<void> {
  await statsRepo.insertClick({ urlId, referrer: clean(visit.referrer), userAgent: clean(visit.userAgent) })
}

export default { recordClick }
