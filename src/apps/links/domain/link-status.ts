export type LinkStatus = 'active' | 'disabled' | 'expired' | 'deleted'

export interface LinkStateFields {
  is_active: boolean
  expires_at: Date | null
  deleted_at: Date | null
}


export function getLinkStatus(link: LinkStateFields, now: Date = new Date()): LinkStatus {
  if (link.deleted_at) return 'deleted'
  if (!link.is_active) return 'disabled'
  if (link.expires_at && new Date(link.expires_at).getTime() <= now.getTime()) return 'expired'
  return 'active'
}
