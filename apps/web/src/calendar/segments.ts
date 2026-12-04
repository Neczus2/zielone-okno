import { DateTime } from 'luxon'

const halfHour = 30 * 60_000

export function getDaySlots(day: DateTime) {
  const start = day.startOf('day')
  const count = (start.plus({ days: 1 }).toMillis() - start.toMillis()) / halfHour
  return Array.from({ length: count }, (_, row) => start.plus({ minutes: row * 30 }))
}

export function formatSlotTime(time: DateTime) {
  return time.toFormat(time.getPossibleOffsets().length > 1 ? "HH:mm 'UTC'ZZ" : 'HH:mm')
}

export function getSegment(startIso: string, endIso: string, day: DateTime) {
  const start = DateTime.fromISO(startIso, { zone: day.zone })
  const end = DateTime.fromISO(endIso, { zone: day.zone })
  const dayStart = day.startOf('day')
  const nextDay = dayStart.plus({ days: 1 })

  if (!start.isValid || !end.isValid || end <= start || end <= dayStart || start >= nextDay) {
    return null
  }

  const startRow = Math.max(0, (start.toMillis() - dayStart.toMillis()) / halfHour)
  const endRow = (Math.min(end.toMillis(), nextDay.toMillis()) - dayStart.toMillis()) / halfHour
  return { startRow, rowCount: endRow - startRow }
}

export function clipSegment(segment: ReturnType<typeof getSegment>, firstRow: number, rowCount: number) {
  if (!segment) return null
  const start = Math.max(segment.startRow, firstRow)
  const end = Math.min(segment.startRow + segment.rowCount, firstRow + rowCount)
  return end > start ? { startRow: start - firstRow, rowCount: end - start } : null
}
