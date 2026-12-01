import { expect, it } from 'vitest'
import { findBestWindow } from './chargingWindow.js'
import { makeSlot } from './energyTestSlots.js'

it('wybiera okno o najwyższym udziale czystej energii', () => {
  const slots = [
    makeSlot('2026-12-02T00:00Z', 10),
    makeSlot('2026-12-02T00:30Z', 30),
    makeSlot('2026-12-02T01:00Z', 50),
  ]
  expect(findBestWindow(slots, 1)).toEqual({
    start: slots[1].from, end: slots[2].to, cleanPercentage: 40,
  })
})

it('dopuszcza okno przez północ', () => {
  const slots = [makeSlot('2026-12-02T23:30Z', 20), makeSlot('2026-12-03T00:00Z', 30)]
  expect(findBestWindow(slots, 1)).toEqual({
    start: slots[0].from, end: slots[1].to, cleanPercentage: 25,
  })
})

it('pomija okna z dziurą w danych', () => {
  const slots = [
    makeSlot('2026-12-02T00:00Z', 100),
    makeSlot('2026-12-02T01:00Z', 100),
    makeSlot('2026-12-02T01:30Z', 20),
  ]
  expect(findBestWindow(slots, 1)).toEqual({
    start: slots[1].from, end: slots[2].to, cleanPercentage: 60,
  })
})

it('przy remisie wybiera wcześniejsze okno', () => {
  const slots = [
    makeSlot('2026-12-02T00:00Z', 20),
    makeSlot('2026-12-02T00:30Z', 20),
    makeSlot('2026-12-02T01:00Z', 20),
  ]
  expect(findBestWindow(slots, 1)?.start).toBe(slots[0].from)
})

it('szuka czterech ciągłych przedziałów dla dwóch godzin', () => {
  const slots = [
    makeSlot('2026-12-02T00:00Z', 90),
    makeSlot('2026-12-02T00:30Z', 90),
    makeSlot('2026-12-02T01:30Z', 90),
    makeSlot('2026-12-02T02:00Z', 90),
    makeSlot('2026-12-02T02:30Z', 20),
    makeSlot('2026-12-02T03:00Z', 20),
  ]
  expect(findBestWindow(slots, 2)).toEqual({
    start: slots[2].from, end: slots[5].to, cleanPercentage: 55,
  })
})

it('zwraca null, gdy przedziałów jest za mało', () => {
  expect(findBestWindow([makeSlot('2026-12-02T00:00Z', 30)], 1)).toBeNull()
})
