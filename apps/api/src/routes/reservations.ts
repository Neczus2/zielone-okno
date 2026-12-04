import { Router } from 'express'
import { DateTime } from 'luxon'
import { z } from 'zod'
import { ApiError } from '../errors.js'
import { requireAuth } from '../middleware/auth.js'
import { createReservation, deleteReservation, listReservations } from '../services/reservations.js'
import { dateTime } from '../validation.js'

export const reservationsRouter = Router()
const idSchema = z.uuid()
const reservationSchema = z.object({
  chargerId: idSchema,
  startsAt: dateTime,
  hours: z.number().int().min(1).max(6),
  comparisonStartsAt: dateTime.optional(),
})

reservationsRouter.use(requireAuth)

reservationsRouter.get('/', async (_request, response) => {
  const userId: string = response.locals.userId
  response.json({ reservations: await listReservations(userId) })
})

reservationsRouter.post('/', async (request, response) => {
  const body = reservationSchema.safeParse(request.body)
  if (!body.success) {
    throw new ApiError(400, 'VALIDATION_ERROR', 'Podaj ładowarkę, start o :00 lub :30 i czas od 1 do 6 pełnych godzin.')
  }
  const start = DateTime.fromISO(body.data.startsAt).toUTC()
  const comparisonStart = body.data.comparisonStartsAt ? DateTime.fromISO(body.data.comparisonStartsAt).toUTC() : undefined
  if (!start.isValid || start.minute % 30 !== 0 || start.second !== 0 || start.millisecond !== 0) {
    throw new ApiError(400, 'VALIDATION_ERROR', 'Początek rezerwacji musi wypadać o :00 lub :30 UTC.')
  }
  if (start.toMillis() < Date.now()) {
    throw new ApiError(400, 'VALIDATION_ERROR', 'Początek rezerwacji nie może być w przeszłości.')
  }
  if (comparisonStart && (!comparisonStart.isValid || comparisonStart.minute % 30 !== 0
      || comparisonStart.second !== 0 || comparisonStart.millisecond !== 0)) {
    throw new ApiError(400, 'VALIDATION_ERROR', 'Początek porównywanego terminu musi wypadać o :00 lub :30 UTC.')
  }
  const userId: string = response.locals.userId
  const reservation = await createReservation(
    userId, body.data.chargerId, start.toJSDate(), start.plus({ hours: body.data.hours }).toJSDate(), comparisonStart?.toJSDate(),
  )
  response.status(201).json({ reservation })
})

reservationsRouter.delete('/:id', async (request, response) => {
  const id = idSchema.safeParse(request.params.id)
  if (!id.success) throw new ApiError(400, 'VALIDATION_ERROR', 'Podaj prawidłowe ID rezerwacji.')

  const userId: string = response.locals.userId
  await deleteReservation(id.data, userId)
  response.status(204).end()
})
