import { Router } from 'express'
import { listChargers } from '../services/chargers.js'

export const chargersRouter = Router()

chargersRouter.get('/', async (_request, response) => {
  const chargers = await listChargers()
  response.json({ chargers })
})
