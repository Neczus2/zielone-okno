import { cleanShare } from './energy.js'
import type { Slot } from './energyApi.js'

export type ChargingWindow = {
  start: string
  end: string
  cleanPercentage: number
}

// Przedziały są posortowane od najwcześniejszego. Każdy trwa pół godziny.
export function findBestWindow(slots: Slot[], hours: number, excludedStart?: number): ChargingWindow | null {
  const slotsPerWindow = hours * 2
  let best: ChargingWindow | null = null

  for (let start = 0; start + slotsPerWindow <= slots.length; start++) {
    if (excludedStart !== undefined && Date.parse(slots[start].from) === excludedStart) continue
    const window = slots.slice(start, start + slotsPerWindow)
    const isContinuous = window.every(
      (slot, index) => index === 0 || window[index - 1].to === slot.from,
    )
    if (!isContinuous) continue

    const total = window.reduce((sum, slot) => sum + cleanShare(slot), 0)
    const cleanPercentage = total / slotsPerWindow

    // Przy remisie zachowujemy wcześniejsze okno.
    if (best === null || cleanPercentage > best.cleanPercentage + 1e-9) {
      best = {
        start: window[0].from,
        end: window[window.length - 1].to,
        cleanPercentage,
      }
    }
  }

  return best
}
