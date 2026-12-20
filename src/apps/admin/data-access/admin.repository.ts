import pool from '../../../lib/db'
import type { UserRecord } from '../../auth/data-access/auth.repository'

export async function listUsers(limit: number, offset: number): Promise<{ users: UserRecord[]; total: number }> {
  const [page, count] = await Promise.all([
    pool.query<UserRecord>(
      `SELECT id, email, name, role, created_at FROM users ORDER BY created_at DESC, id DESC LIMIT $1 OFFSET $2`,
      [limit, offset],
    ),
    pool.query<{ total: number }>(`SELECT count(*) AS total FROM users`),
  ])
  return { users: page.rows, total: count.rows[0].total }
}

export default { listUsers }
