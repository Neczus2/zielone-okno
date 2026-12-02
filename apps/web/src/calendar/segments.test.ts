import { DateTime } from 'luxon'
import { expect, it } from 'vitest'
import { getSegment } from './segments'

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

it('na wiosennej zmianie czasu używa godzin lokalnego zegara', () => {
  const springDay = DateTime.fromISO('2026-03-29', { zone: 'Europe/Warsaw' })
  expect(getSegment('2026-03-29T00:30Z', '2026-03-29T01:30Z', springDay))
    .toEqual({ startRow: 3, rowCount: 4 })
})
