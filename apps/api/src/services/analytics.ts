import type { DateTime } from 'luxon'
import { pool } from '../db/pool.js'

const CLEAN_PERCENTAGE_THRESHOLD = 60

export async function getAnalytics(userId: string, now: DateTime, days: number | null) {
  const from = days === null ? null : now.minus({ days }).toJSDate()
  const { rows: charges } = await pool.query<{
    startsAt: Date; hours: number; cleanPercentage: number | null
    inRecommendedWindow: boolean | null; comparisonCleanPercentage: number | null
  }>(`
    select starts_at as "startsAt",
      (extract(epoch from (ends_at - starts_at)) / 3600)::float8 as hours,
      clean_percentage::float8 as "cleanPercentage",
      in_recommended_window as "inRecommendedWindow",
      comparison_clean_percentage::float8 as "comparisonCleanPercentage"
    from public.reservations
    where user_id = $1 and ends_at <= $2 and ($3::timestamptz is null or starts_at >= $3)
    order by starts_at
  `, [userId, now.toJSDate(), from])

  let hours = 0
  let measuredHours = 0
  let weightedShare = 0
  let measuredCount = 0
  let cleanCount = 0
  for (const charge of charges) {
    hours += charge.hours
    if (charge.cleanPercentage === null) continue
    measuredCount += 1
    if (charge.cleanPercentage >= CLEAN_PERCENTAGE_THRESHOLD) cleanCount += 1
    measuredHours += charge.hours
    weightedShare += charge.hours * charge.cleanPercentage
  }
  const cleanPercentage = measuredHours ? weightedShare / measuredHours : null
  return { count: charges.length, hours, cleanPercentage, cleanCount, measuredCount, charges }
}
