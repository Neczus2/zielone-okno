import { Router } from 'express'
import { DateTime } from 'luxon'
import { z } from 'zod'
import { ApiError } from '../errors.js'
import { findBestWindow } from '../services/chargingWindow.js'
import { energyMix, groupEnergyDays, londonDayStart } from '../services/energy.js'
import { fetchSlots } from '../services/energyApi.js'

export const energyRouter = Router()

const hoursSchema = z.string().regex(/^[1-6]$/).transform(Number)

function fetchForecast(now: DateTime) {
  const start = londonDayStart(now)
  return fetchSlots(start, start.plus({ days: 3, hours: 1 }))
}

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
