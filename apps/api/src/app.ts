import cors from 'cors'
import express, { type ErrorRequestHandler } from 'express'
import { DateTime } from 'luxon'
import { z } from 'zod'
import { ApiError } from './errors.js'
import { requireAuth } from './middleware/auth.js'
import { authRouter } from './routes/auth.js'
import { chargersRouter } from './routes/chargers.js'
import { energyRouter } from './routes/energy.js'
import { reservationsRouter } from './routes/reservations.js'
import { getAnalytics } from './services/analytics.js'

const app = express()
const analyticsPeriod = z.enum(['3', '7', '14', '30', 'all']).default('30')

app.use(cors({ origin: process.env.CORS_ORIGIN ?? 'http://localhost:5173' }))
app.use(express.json())

app.get('/api/health', (_request, response) => {
  response.json({ status: 'ok' })
})

app.use('/api/auth', authRouter)
app.use('/api/chargers', chargersRouter)
app.use('/api/reservations', reservationsRouter)
app.get('/api/analytics', requireAuth, async (request, response) => {
  const userId: string = response.locals.userId
  const period = analyticsPeriod.safeParse(request.query.period)
  if (!period.success) throw new ApiError(400, 'VALIDATION_ERROR', 'Nieprawidłowy okres analityki.')
  response.json(await getAnalytics(userId, DateTime.utc(), period.data === 'all' ? null : Number(period.data)))
})
app.use('/api', energyRouter)

app.use((_request, response) => {
  response.status(404).json({
    error: { code: 'NOT_FOUND', message: 'Nie znaleziono endpointu.' },
  })
})

const handleError: ErrorRequestHandler = (error: unknown, _request, response, next) => {
  if (response.headersSent) {
    next(error)
    return
  }

  if (error instanceof Error && 'type' in error && error.type === 'entity.parse.failed') {
    response.status(400).json({ error: { code: 'VALIDATION_ERROR', message: 'Nieprawidłowy JSON.' } })
    return
  }

  if (error instanceof Error && 'type' in error && error.type === 'entity.too.large') {
    response.status(413).json({ error: { code: 'PAYLOAD_TOO_LARGE', message: 'Treść żądania jest za duża.' } })
    return
  }

  if (error instanceof ApiError) {
    response.status(error.status).json({ error: { code: error.code, message: error.message } })
    return
  }

  console.error(error)
  response.status(500).json({
    error: { code: 'INTERNAL_ERROR', message: 'Wystąpił błąd serwera.' },
  })
}

app.use(handleError)

export default app
