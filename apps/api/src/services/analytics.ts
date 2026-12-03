import { DateTime } from 'luxon'
import { pool } from '../db/pool.js'

export async function getAnalytics(userId: string, now: DateTime, period: '30' | 'all') {
  const end = now.toJSDate()
  const from = period === '30' ? now.minus({ days: 30 }).toJSDate() : null
  const { rows } = await pool.query<{
    count: number
    hours: number
    cleanPercentage: number | null
    charges: { startsAt: string; cleanPercentage: number }[]
  }>(`
    with completed as (
      select starts_at, clean_percentage, extract(epoch from (ends_at - starts_at)) / 3600 as hours
      from public.reservations
      where user_id = $1 and ends_at <= $2 and ($3::timestamptz is null or starts_at >= $3)
    )
    select count(*)::int as count, coalesce(sum(hours), 0)::float8 as hours,
      (sum(hours * clean_percentage) /
        nullif(sum(hours) filter (where clean_percentage is not null), 0))::float8 as "cleanPercentage",
      coalesce(json_agg(json_build_object('startsAt', starts_at, 'cleanPercentage', clean_percentage)
        order by starts_at) filter (where clean_percentage is not null), '[]'::json) as charges
    from completed
  `, [userId, end, from])
  return rows[0]
}
