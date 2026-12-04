import type { DateTime } from 'luxon'
import type { Booking, ForecastSlot, Reservation } from '../api/types'

export type BookingDraft = Partial<Booking>

export const bookingDurations = [1, 2, 3, 4, 5, 6]

export function getBookingStart(row: DateTime) {
  // The API accepts :00 and :30 UTC, including for users in quarter-hour time zones.
  return row.plus({ minutes: (30 - row.toUTC().minute % 30) % 30 })
}

export function overlapsReservation(start: DateTime, hours: number, reservations: Reservation[]) {
  const end = start.plus({ hours }).toMillis()
  return reservations.some(({ startsAt, endsAt }) =>
    Date.parse(startsAt) < end && Date.parse(endsAt) > start.toMillis())
}

export function firstFreeStart(starts: DateTime[], now: number, reservations: Reservation[]) {
  return starts.find((start) => start.toMillis() >= now && !overlapsReservation(start, 1, reservations))
}

export function defaultBookingHours(start: DateTime, reservations: Reservation[]) {
  return [3, 2, 1].find((hours) => !overlapsReservation(start, hours, reservations))
}

export function getBookingCleanShare(start: DateTime, hours: number, slots: ForecastSlot[]) {
  const byStart = new Map(slots.map((slot) => [Date.parse(slot.start), slot]))
  const halfHour = 30 * 60_000
  let total = 0
  for (let index = 0; index < hours * 2; index++) {
    const time = start.toMillis() + index * halfHour
    const slot = byStart.get(time)
    if (!slot || Date.parse(slot.end) !== time + halfHour) return undefined
    total += slot.cleanPercentage
  }
  return total / (hours * 2)
}
