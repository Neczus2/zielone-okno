import { DateTime } from 'luxon'

export function getSegment(startIso: string, endIso: string, day: DateTime) {
  const start = DateTime.fromISO(startIso, { zone: day.zone })
  const end = DateTime.fromISO(endIso, { zone: day.zone })
  const dayStart = day.startOf('day')
  const nextDay = dayStart.plus({ days: 1 })

  if (!start.isValid || !end.isValid || end <= start || end <= dayStart || start >= nextDay) {
    return null
  }

  // Siatka ma 48 wierszy także przy zmianie czasu, według lokalnego zegara.
  const startRow = start <= dayStart ? 0 : start.hour * 2 + start.minute / 30
  const endRow = end >= nextDay ? 48 : end.hour * 2 + end.minute / 30
  return endRow > startRow ? { startRow, rowCount: endRow - startRow } : null
}
