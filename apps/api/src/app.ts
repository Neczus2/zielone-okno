import cors from 'cors'
import express, { type ErrorRequestHandler } from 'express'
import { chargersRouter } from './routes/chargers.js'

const app = express()

app.use(cors({ origin: process.env.CORS_ORIGIN ?? 'http://localhost:5173' }))

app.get('/api/health', (_request, response) => {
  response.json({ status: 'ok' })
})

app.use('/api/chargers', chargersRouter)

app.use((_request, response) => {
  response.status(404).json({
    error: { code: 'NOT_FOUND', message: 'Nie znaleziono endpointu.' },
  })
})

const handleError: ErrorRequestHandler = (error: unknown, _request, response, next) => {
  console.error(error)

  if (response.headersSent) {
    next(error)
    return
  }

  response.status(500).json({
    error: { code: 'INTERNAL_ERROR', message: 'Wystąpił błąd serwera.' },
  })
}

app.use(handleError)

export default app
