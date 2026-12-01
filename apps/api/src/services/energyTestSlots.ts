import type { Slot } from './energyApi.js'

export function makeSlot(start: string, wind: number): Slot {
  const from = new Date(start)
  return {
    from: from.toISOString(),
    to: new Date(from.getTime() + 30 * 60_000).toISOString(),
    generationmix: [{ fuel: 'wind', perc: wind }, { fuel: 'gas', perc: 100 - wind }],
  }
}
