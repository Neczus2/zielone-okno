import type { DateTime } from 'luxon'
import type { Reservation } from '../api/types'

export function overlapsReservation(start: DateTime, hours: number, reservations: Reservation[]) {
  const end = start.plus({ hours }).toMillis()
  return reservations.some(({ startsAt, endsAt }) =>
    Date.parse(startsAt) < end && Date.parse(endsAt) > start.toMillis())
}
