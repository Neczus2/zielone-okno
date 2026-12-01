import { DateTime } from 'luxon'
import { expect, it } from 'vitest'
import { energyMix } from './energy.js'
import { makeSlot } from './energyTestSlots.js'

const now = DateTime.fromISO('2026-12-01T12:00Z')

it('przypisuje poprzednią datę UTC do pierwszego dnia w Londynie', () => {
  const [day] = energyMix(
    [makeSlot('2026-10-24T23:00Z', 40)],
    DateTime.fromISO('2026-10-25T12:00Z'),
  )
  expect(day).toMatchObject({ date: '2026-10-25', availableSlots: 1 })
})

it('pomija przedział z poprzedniego dnia', () => {
  const [day] = energyMix([makeSlot('2026-11-30T23:30Z', 100)], now)
  expect(day.availableSlots).toBe(0)
})

it('liczy średnią tylko z dostępnych przedziałów', () => {
  const [day] = energyMix([
    makeSlot('2026-12-01T00:00Z', 20),
    makeSlot('2026-12-01T01:00Z', 40),
  ], now)
  expect(day).toEqual({
    date: '2026-12-01',
    availableSlots: 2,
    expectedSlots: 48,
    cleanPercentage: 30,
    sources: [{ fuel: 'wind', percentage: 30 }, { fuel: 'gas', percentage: 70 }],
  })
})

it('zwraca pusty miks dla dnia bez danych', () => {
  const [day] = energyMix([], now)
  expect(day).toMatchObject({ availableSlots: 0, cleanPercentage: null, sources: [] })
})

it.each([['2026-10-25', 50], ['2027-03-28', 46]])(
  'liczy długość doby %s w Londynie',
  (date, expected) => {
    const [day] = energyMix([], DateTime.fromISO(`${date}T12:00Z`))
    expect(day.expectedSlots).toBe(expected)
  },
)
