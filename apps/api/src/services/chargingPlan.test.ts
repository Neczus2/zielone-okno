import { expect, it } from 'vitest'
import { chooseChargingPlan, type PlanCharger } from './chargingPlan.js'
import { makeSlot } from './energyTestSlots.js'

const slots = [10, 20, 90, 90].map((share, index) => (
  makeSlot(`2026-12-02T0${Math.floor(index / 2)}:${index % 2 ? '30' : '00'}Z`, share)
))
const a: PlanCharger = { id: 'a', name: 'A', reservations: [] }
const b: PlanCharger = { id: 'b', name: 'B', reservations: [] }
const busy = (start: number, end: number) => ({ start: slots[start].from, end: slots[end].to })

it('wybiera stanowisko z czystszym wolnym terminem', () => {
  const result = chooseChargingPlan(slots, [{ ...a, reservations: [busy(2, 3)] }, b], 1)
  expect(result.plan).toMatchObject({ chargerId: 'b', start: slots[2].from, cleanPercentage: 90 })
})

it('szuka alternatywy z innym startem, zachowując sąsiadujące półgodziny', () => {
  const result = chooseChargingPlan(slots, [a, b], 1, Date.parse(slots[2].from))
  expect(result.plan).toMatchObject({ chargerId: 'a', start: slots[1].from, cleanPercentage: 55 })
})

it('nie łączy przedziałów rozdzielonych rezerwacją', () => {
  expect(chooseChargingPlan(slots.slice(0, 3), [{ ...a, reservations: [busy(1, 1)] }], 1).reason)
    .toBe('NO_FREE_WINDOW')
})

it('dopuszcza stykanie się okna z rezerwacją', () => {
  const result = chooseChargingPlan(slots, [{ ...a, reservations: [busy(0, 1)] }], 1)
  expect(result.plan?.start).toBe(slots[1].to)
})

it('zgłasza brak ciągłej prognozy', () => {
  expect(chooseChargingPlan([slots[0], slots[2]], [a], 1).reason).toBe('NO_FORECAST')
})

it('zgłasza brak terminu, jeśli wszystko jest zajęte', () => {
  expect(chooseChargingPlan(slots, [{ ...a, reservations: [busy(0, 3)] }], 1).reason).toBe('NO_FREE_WINDOW')
})

it('przy remisie porównuje najpierw czas, potem nazwę', () => {
  const equal = slots.map((slot) => ({ ...slot, generationmix: [{ fuel: 'wind', perc: 50 }] }))
  const lateA = { ...a, reservations: [busy(0, 1)] }
  expect(chooseChargingPlan(equal, [lateA, b], 1).plan?.chargerId).toBe('b')
  expect(chooseChargingPlan(equal, [b, a], 1).plan?.chargerId).toBe('a')
})
