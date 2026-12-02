import { DateTime } from 'luxon'
import { pool } from '../db/pool.js'

export async function getAnalytics(userId: string, now: DateTime) {
  const london = now.setZone('Europe/London')
  const from = london.minus({ days: 30 }).toJSDate()
  const to = london.plus({ days: 30 }).toJSDate()
  const [mine, chargers, hourly] = await Promise.all([
    pool.query<{ count: number; hours: number; cleanPercentage: number | null; cleanCount: number }>(`
      select count(*)::int as count,
        coalesce(sum(extract(epoch from (ends_at - starts_at)) / 3600), 0)::float8 as hours,
        (sum(clean_percentage * extract(epoch from (ends_at - starts_at))) /
          nullif(sum(extract(epoch from (ends_at - starts_at))) filter (where clean_percentage is not null), 0)
        )::float8 as "cleanPercentage",
        count(clean_percentage)::int as "cleanCount"
      from public.reservations
      where starts_at >= $1 and starts_at < $2 and user_id = $3
    `, [from, to, userId]),
    pool.query<{ chargerName: string; count: number; hours: number }>(`
      select c.name as "chargerName", count(r.id)::int as count,
        coalesce(sum(extract(epoch from (r.ends_at - r.starts_at)) / 3600), 0)::float8 as hours
      from public.chargers c
      left join public.reservations r on r.charger_id = c.id and r.starts_at >= $1 and r.starts_at < $2
      group by c.id, c.name
      order by c.name
    `, [from, to]),
    pool.query<{ hour: number; hours: number }>(`
      with totals as (
        select extract(hour from bucket at time zone 'Europe/London')::int as hour,
          sum(extract(epoch from (least(ends_at, bucket + interval '1 hour')
            - greatest(starts_at, bucket))) / 3600)::float8 as hours
        from public.reservations
        cross join lateral generate_series(date_trunc('hour', starts_at, 'UTC'), ends_at, interval '1 hour') as slices(bucket)
        where starts_at >= $1 and starts_at < $2 and bucket < ends_at
        group by 1
      )
      select h.hour, coalesce(t.hours, 0) as hours
      from generate_series(0, 23) as h(hour)
      left join totals t on t.hour = h.hour
      order by h.hour
    `, [from, to]),
  ])
  return {
    period: { from: from.toISOString(), to: to.toISOString(), zone: 'Europe/London' },
    mine: mine.rows[0],
    station: { chargers: chargers.rows, hourly: hourly.rows },
  }
}
