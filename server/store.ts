import { Pool } from 'pg'
import type { Result } from '../shared/network'
const pool = process.env.DATABASE_URL
  ? new Pool({ connectionString: process.env.DATABASE_URL, connectionTimeoutMillis: 4000 })
  : null
export async function closeStore() {
  await pool?.end()
}
export async function initStore() {
  await pool?.query(
    'CREATE TABLE IF NOT EXISTS nightshift_results (race_id text PRIMARY KEY, event_id integer NOT NULL, finished_at timestamptz DEFAULT now(), podium jsonb NOT NULL)',
  )
}
export async function record(id: string, event: number, podium: Result[]) {
  await pool?.query(
    'INSERT INTO nightshift_results(race_id,event_id,podium) VALUES ($1,$2,$3) ON CONFLICT DO NOTHING',
    [id, event, JSON.stringify(podium)],
  )
}
