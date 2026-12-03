import { Router } from 'express'
import { z } from 'zod'
import { ApiError } from '../errors.js'
import { optionalAuth } from '../middleware/auth.js'
import { listChargerAvailability, listChargers, listStationAvailability } from '../services/chargers.js'
import { rangeMessage, rangeSchema } from '../validation.js'

export const chargersRouter = Router()

chargersRouter.get('/', async (request, response) => {
  const { from, to } = request.query
  if (from === undefined && to === undefined) {
    response.json({ chargers: await listChargers() })
    return
  }

  const range = rangeSchema.safeParse({ from, to })
  if (!range.success) {
    throw new ApiError(400, 'VALIDATION_ERROR', rangeMessage)
  }

  const chargers = await listChargers(range.data)
  response.json({ chargers })
})

chargersRouter.get('/:id/availability', optionalAuth, async (request, response) => {
  const id = z.uuid().safeParse(request.params.id)
  if (!id.success) throw new ApiError(400, 'VALIDATION_ERROR', 'Podaj prawidłowe ID ładowarki.')

  const range = rangeSchema.safeParse(request.query)
  if (!range.success) throw new ApiError(400, 'VALIDATION_ERROR', rangeMessage)

  const userId: string | undefined = response.locals.userId
  const reservations = await listChargerAvailability(id.data, range.data, userId)
  response.json({ reservations })
})

chargersRouter.get('/availability', optionalAuth, async (request, response) => {
  const range = rangeSchema.safeParse(request.query)
  if (!range.success) throw new ApiError(400, 'VALIDATION_ERROR', rangeMessage)
  const userId: string | undefined = response.locals.userId
  response.json({ chargers: await listStationAvailability(range.data, userId) })
})
