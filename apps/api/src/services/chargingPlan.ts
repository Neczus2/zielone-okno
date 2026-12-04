import { findBestWindow, type ChargingWindow } from './chargingWindow.js'
import type { Slot } from './energyApi.js'

export type PlanCharger = { id: string; name: string; reservations: { start: string; end: string }[] }
type Plan = ChargingWindow & { chargerId: string; chargerName: string }

export function chooseChargingPlan(slots: Slot[], chargers: PlanCharger[], hours: number, excludedStart?: number) {
  if (!findBestWindow(slots, hours, excludedStart)) return { plan: null, reason: 'NO_FORECAST' }

  let plan: Plan | null = null
  for (const charger of chargers) {
    const free = slots.filter((slot) => !charger.reservations.some(
      ({ start, end }) => slot.from < end && slot.to > start,
    ))
    const window = findBestWindow(free, hours, excludedStart)
    if (!window) continue
    const difference = window.cleanPercentage - (plan?.cleanPercentage ?? 0)
    if (!plan || difference > 1e-9 || (Math.abs(difference) <= 1e-9 && (
      window.start < plan.start || (window.start === plan.start && charger.name < plan.chargerName)
    ))) {
      plan = { ...window, chargerId: charger.id, chargerName: charger.name }
    }
  }
  return { plan, reason: plan ? null : 'NO_FREE_WINDOW' }
}
