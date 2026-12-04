import { DateTime } from 'luxon'
import { pool } from '../db/pool.js'
import { ApiError } from '../errors.js'
import { findBestWindow } from './chargingWindow.js'
import { fetchForecast, groupEnergyDays, londonDayStart } from './energy.js'
import type { Slot } from './energyApi.js'

type Reservation = { id: string; chargerId: string; startsAt: Date; endsAt: Date }

export async function listReservations(userId: string) {
  const { rows } = await pool.query<Reservation & { chargerName: string; cleanPercentage: number | null }>(`
    select r.id, r.charger_id as "chargerId", c.name as "chargerName",
      r.starts_at as "startsAt", r.ends_at as "endsAt", r.clean_percentage::float8 as "cleanPercentage"
    from public.reservations r
    join public.chargers c on c.id = r.charger_id
    where r.user_id = $1
    order by r.starts_at
  `, [userId])
  return rows
}

function cleanPercentageForStart(slots: Slot[], start: Date, hours: number) {
  const from = start.toISOString()
  const to = new Date(start.getTime() + hours * 3600000).toISOString()
  const window = findBestWindow(slots.filter((slot) => slot.from >= from && slot.to <= to), hours)
  return window?.start === from && window.end === to ? window.cleanPercentage : null
}

export async function createReservation(
  userId: string, chargerId: string, startsAt: Date, endsAt: Date, comparisonStartsAt?: Date,
) {
  let cleanPercentage: number | null = null
  let inRecommendedWindow: boolean | null = null
  let comparisonCleanPercentage: number | null = null
  const now = DateTime.now()
  const horizon = londonDayStart(now).plus({ days: 3 }).toMillis()
  if (endsAt.getTime() <= horizon) {
    try {
      const forecast = groupEnergyDays(await fetchForecast(now), now)
      const slots = forecast.flatMap((day) => day.slots)
      const hours = (endsAt.getTime() - startsAt.getTime()) / 3600000
      cleanPercentage = cleanPercentageForStart(slots, startsAt, hours)
      if (cleanPercentage !== null) {
        const recommendation = findBestWindow(forecast.slice(1).flatMap((day) => day.slots), hours)
        if (recommendation) inRecommendedWindow = recommendation.start === startsAt.toISOString()
        if (comparisonStartsAt && comparisonStartsAt.getTime() !== startsAt.getTime()) {
          comparisonCleanPercentage = cleanPercentageForStart(slots, comparisonStartsAt, hours)
        }
      }
    } catch (error) {
      if (!(error instanceof ApiError && error.status === 502)) throw error
    }
  }

  try {
    const { rows } = await pool.query<Reservation>(`
      insert into public.reservations (
        charger_id, user_id, starts_at, ends_at, clean_percentage, in_recommended_window, comparison_clean_percentage
      )
      values ($1, $2, $3, $4, $5, $6, $7)
      returning id, charger_id as "chargerId", starts_at as "startsAt", ends_at as "endsAt"
    `, [chargerId, userId, startsAt, endsAt, cleanPercentage, inRecommendedWindow, comparisonCleanPercentage])
    return rows[0]
  } catch (error) {
    if (error instanceof Error && 'code' in error) {
      if (error.code === '23P01') {
        throw new ApiError(409, 'SLOT_TAKEN', 'Ten termin jest już zajęty.')
      }
      if (error.code === '23503' && 'constraint' in error && error.constraint === 'reservations_charger_id_fkey') {
        throw new ApiError(404, 'CHARGER_NOT_FOUND', 'Nie znaleziono ładowarki.')
      }
    }
    throw error
  }
}

export async function deleteReservation(id: string, userId: string) {
  const { rowCount } = await pool.query(
    'delete from public.reservations where id = $1 and user_id = $2', [id, userId],
  )
  if (rowCount === 0) throw new ApiError(404, 'RESERVATION_NOT_FOUND', 'Nie znaleziono rezerwacji.')
}
