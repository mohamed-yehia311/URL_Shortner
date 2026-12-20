import adminRepo from '../data-access/admin.repository'
import type { UserRecord } from '../../auth/data-access/auth.repository'

export interface UserPage {
  data: UserRecord[]
  page: number
  limit: number
  total: number
}

export async function listUsers(paging: { page: number; limit: number }): Promise<UserPage> {
  const { users, total } = await adminRepo.listUsers(paging.limit, (paging.page - 1) * paging.limit)
  return { data: users, page: paging.page, limit: paging.limit, total }
}

export default { listUsers }
