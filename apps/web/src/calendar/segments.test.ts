import { DateTime } from 'luxon'
import { expect, it } from 'vitest'
import { formatSlotTime, getDaySlots, getSegment } from './segments'

const day = DateTime.fromISO('2026-12-01', { zone: 'Europe/Warsaw' })
const nextDay = day.plus({ days: 1 })

it('umieszcza początek o :30 w połowie godziny', () => {
  expect(getSegment('2026-12-01T08:30Z', '2026-12-01T09:30Z', day))
    .toEqual({ startRow: 19, rowCount: 2 })
})

it('dzieli przedział przez północ między dwa dni', () => {
  const start = '2026-12-01T22:30Z'
  const end = '2026-12-02T00:30Z'
  expect(getSegment(start, end, day)).toEqual({ startRow: 47, rowCount: 1 })
  expect(getSegment(start, end, nextDay)).toEqual({ startRow: 0, rowCount: 3 })
})

it('pomija kolejny dzień, jeśli przedział kończy się o północy', () => {
  expect(getSegment('2026-12-01T22:30Z', '2026-12-01T23:00Z', nextDay)).toBeNull()
})

it('pomija dzień poza przedziałem', () => {
  expect(getSegment('2026-12-03T08:00Z', '2026-12-03T09:00Z', day)).toBeNull()
})

it('na wiosennej zmianie czasu pomija nieistniejące półgodziny', () => {
  const springDay = DateTime.fromISO('2026-03-29', { zone: 'Europe/Warsaw' })
  expect(getDaySlots(springDay)).toHaveLength(46)
  expect(getSegment('2026-03-29T00:30Z', '2026-03-29T01:30Z', springDay))
    .toEqual({ startRow: 3, rowCount: 2 })
})

it('na jesiennej zmianie czasu rozróżnia oba wystąpienia 02:30', () => {
  const autumnDay = DateTime.fromISO('2026-10-25', { zone: 'Europe/Warsaw' })
  const slots = getDaySlots(autumnDay)
  expect(slots).toHaveLength(50)
  expect(slots.filter((slot) => slot.hour === 2 && slot.minute === 30).map(formatSlotTime))
    .toEqual(['02:30 UTC+02:00', '02:30 UTC+01:00'])
  expect(getSegment('2026-10-25T00:30Z', '2026-10-25T01:30Z', autumnDay))
    .toEqual({ startRow: 5, rowCount: 2 })
})
