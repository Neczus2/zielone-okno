import { Router } from 'express'
import { z } from 'zod'
import { ApiError } from '../errors.js'
import { listChargers } from '../services/chargers.js'

export const chargersRouter = Router()

const dateTime = z.iso.datetime({ offset: true })

const rangeSchema = z.object({ from: dateTime, to: dateTime })
  .refine(({ from, to }) => new Date(from).getTime() < new Date(to).getTime())

chargersRouter.get('/', async (request, response) => {
  const { from, to } = request.query
  if (from === undefined && to === undefined) {
    response.json({ chargers: await listChargers() })
    return
  }

  const range = rangeSchema.safeParse({ from, to })
  if (!range.success) {
    throw new ApiError(400, 'VALIDATION_ERROR', 'Podaj razem from i to w formacie ISO z sekundami. from musi poprzedzać to.')
  }

  const chargers = await listChargers(range.data)
  response.json({ chargers })
})
