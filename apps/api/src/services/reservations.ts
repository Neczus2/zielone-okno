import { DateTime } from 'luxon'
import { pool } from '../db/pool.js'
import { ApiError } from '../errors.js'
import { findBestWindow } from './chargingWindow.js'
import { fetchForecast, groupEnergyDays, londonDayStart } from './energy.js'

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

export async function createReservation(userId: string, chargerId: string, startsAt: Date, endsAt: Date) {
  let cleanPercentage: number | null = null
  const now = DateTime.now()
  const horizon = londonDayStart(now).plus({ days: 3 }).toMillis()
  if (endsAt.getTime() <= horizon) {
    try {
      const start = startsAt.toISOString()
      const end = endsAt.toISOString()
      const slots = groupEnergyDays(await fetchForecast(now), now).flatMap((day) => day.slots)
        .filter((slot) => slot.from >= start && slot.to <= end)
      const window = findBestWindow(slots, (endsAt.getTime() - startsAt.getTime()) / 3600000)
      if (window?.start === start && window.end === end) cleanPercentage = window.cleanPercentage
    } catch (error) {
      if (!(error instanceof ApiError && error.status === 502)) throw error
    }
  }

  try {
    const { rows } = await pool.query<Reservation>(`
      insert into public.reservations (charger_id, user_id, starts_at, ends_at, clean_percentage)
      values ($1, $2, $3, $4, $5)
      returning id, charger_id as "chargerId", starts_at as "startsAt", ends_at as "endsAt"
    `, [chargerId, userId, startsAt, endsAt, cleanPercentage])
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
