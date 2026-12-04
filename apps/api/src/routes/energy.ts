import { Router } from 'express'
import { DateTime } from 'luxon'
import { z } from 'zod'
import { ApiError } from '../errors.js'
import { findBestWindow } from '../services/chargingWindow.js'
import { cleanShare, energyMix, fetchForecast, groupEnergyDays } from '../services/energy.js'
import { chooseChargingPlan } from '../services/chargingPlan.js'
import { listPlanChargers } from '../services/chargers.js'
import { dateTime, rangeSchema } from '../validation.js'

export const energyRouter = Router()

const hoursSchema = z.string().regex(/^[1-6]$/).transform(Number)

function roundPercentage(value: number) {
  return Math.round(value * 10) / 10
}

energyRouter.get('/energy-mix', async (_request, response) => {
  const now = DateTime.now()
  const slots = await fetchForecast(now)
  const days = energyMix(slots, now).map((day) => ({
    ...day,
    cleanPercentage: day.cleanPercentage === null ? null : roundPercentage(day.cleanPercentage),
    sources: day.sources.map(({ fuel, percentage }) => ({
      fuel,
      percentage: roundPercentage(percentage),
    })),
  }))

  response.json({ days })
})

energyRouter.get('/charging-window', async (request, response) => {
  const hours = hoursSchema.safeParse(request.query.hours)
  if (!hours.success) {
    throw new ApiError(400, 'VALIDATION_ERROR', 'Podaj liczbę pełnych godzin od 1 do 6.')
  }

  const now = DateTime.now()
  const slots = await fetchForecast(now)
  const forecast = groupEnergyDays(slots, now).slice(1)
  const candidates = forecast.flatMap((day) => day.slots)
  const window = findBestWindow(candidates, hours.data)

  if (!window) {
    throw new ApiError(422, 'NO_CHARGING_WINDOW', 'Brak kompletnego okna ładowania.')
  }

  response.json({
    hours: hours.data,
    ...window,
    cleanPercentage: roundPercentage(window.cleanPercentage),
    availableSlots: candidates.length,
    expectedSlots: forecast.reduce((total, day) => total + day.expectedSlots, 0),
  })
})

energyRouter.get('/charging-plan', async (request, response) => {
  const hours = hoursSchema.safeParse(request.query.hours)
  const range = rangeSchema.safeParse(request.query)
  const excludedStart = dateTime.optional().safeParse(request.query.excludeStart)
  if (!hours.success || !range.success || !excludedStart.success
      || Date.parse(range.data.to) - Date.parse(range.data.from) > 24 * 3600000) {
    throw new ApiError(400, 'VALIDATION_ERROR', 'Podaj czas od 1 do 6 godzin i zakres najwyżej 24 godzin.')
  }

  const now = DateTime.now()
  const from = Math.max(Date.parse(range.data.from), now.toMillis())
  const to = Date.parse(range.data.to)
  const slots = groupEnergyDays(await fetchForecast(now), now).flatMap((day) => day.slots)
  const candidates = slots.filter((slot) => Date.parse(slot.from) >= from && Date.parse(slot.to) <= to)
  const chargers = candidates.length >= hours.data * 2
    ? await listPlanChargers(range.data.from, range.data.to)
    : []
  const { plan, reason } = chooseChargingPlan(candidates, chargers, hours.data,
    excludedStart.data === undefined ? undefined : Date.parse(excludedStart.data))
  response.json({
    plan,
    reason,
    forecastUntil: slots.at(-1)?.to ?? null,
  })
})

energyRouter.get('/forecast', async (_request, response) => {
  const now = DateTime.now()
  const days = groupEnergyDays(await fetchForecast(now), now)
  response.json({ slots: days.flatMap((day) => day.slots.map((slot) => ({
    start: slot.from, end: slot.to, cleanPercentage: roundPercentage(cleanShare(slot)),
  }))) })
})
