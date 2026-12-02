import { DateTime } from 'luxon'
import { fetchSlots, type Slot } from './energyApi.js'

const zone = 'Europe/London'
const cleanFuels = new Set(['biomass', 'nuclear', 'hydro', 'wind', 'solar'])

export function londonDayStart(now: DateTime) {
  return now.setZone(zone).startOf('day')
}

export function fetchForecast(now: DateTime) {
  const start = londonDayStart(now)
  return fetchSlots(start, start.plus({ days: 3, hours: 1 }))
}

export function groupEnergyDays(slots: Slot[], now: DateTime) {
  const today = londonDayStart(now)
  const days = [0, 1, 2].map((offset) => {
    const start = today.plus({ days: offset })
    const end = start.plus({ days: 1 })
    return {
      date: start.toISODate(),
      expectedSlots: end.diff(start, 'minutes').minutes / 30,
      slots: [] as Slot[],
    }
  })

  for (const slot of slots) {
    const date = DateTime.fromISO(slot.from, { zone }).toISODate()
    days.find((day) => day.date === date)?.slots.push(slot)
  }

  return days
}

export function cleanShare(slot: Slot) {
  return slot.generationmix.reduce(
    (total, { fuel, perc }) => total + (cleanFuels.has(fuel) ? perc : 0), 0,
  )
}

export function energyMix(slots: Slot[], now: DateTime) {
  return groupEnergyDays(slots, now).map(({ date, expectedSlots, slots }) => {
    const sources = new Map<string, number>()

    for (const slot of slots) {
      for (const { fuel, perc } of slot.generationmix) {
        sources.set(fuel, (sources.get(fuel) ?? 0) + perc)
      }
    }

    const availableSlots = slots.length
    return {
      date,
      availableSlots,
      expectedSlots,
      cleanPercentage: availableSlots
        ? slots.reduce((total, slot) => total + cleanShare(slot), 0) / availableSlots
        : null,
      sources: Array.from(sources, ([fuel, total]) => ({
        fuel,
        percentage: total / availableSlots,
      })),
    }
  })
}
