import { Pool, PoolClient, types } from 'pg'
import config from '../config'
import logger from './logger'

export const parseBigInt = (value: string): number => Number(value)
types.setTypeParser(20, parseBigInt)

const pool = new Pool({
  host: config.PGHOST,
  port: config.PGPORT,
  database: config.PGDATABASE,
  user: config.PGUSER,
  password: config.PGPASSWORD,
  max: config.DB_POOL_MAX,
  connectionTimeoutMillis: 5_000,
  idleTimeoutMillis: 30_000,
  query_timeout: 10_000,
  statement_timeout: 10_000,
})

pool.on('error', (error: Error) => {
  logger.error({ err: error }, 'unexpected PostgreSQL pool error')
})

export type Queryable = Pick<PoolClient, 'query'>

export async function withTransaction<T>(work: (client: PoolClient) => Promise<T>): Promise<T> {
  const client = await pool.connect()
  let broken = false
  try {
    await client.query('BEGIN')
    const result = await work(client)
    await client.query('COMMIT')
    return result
  } catch (error) {
    try {
      await client.query('ROLLBACK')
    } catch (rollbackError) {
      broken = true
      logger.error({ err: rollbackError }, 'transaction rollback failed')
    }
    throw error
  } finally {
    client.release(broken || undefined)
  }
}

export default pool
