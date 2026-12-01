import { Router } from 'express'
import { z } from 'zod'
import { ApiError } from '../errors.js'
import { login, register } from '../services/auth.js'

export const authRouter = Router()

const loginSchema = z.object({ username: z.string().min(1), password: z.string().min(1) })
const registerSchema = z.object({
  username: z.string().regex(/^[a-zA-Z0-9_]{3,30}$/),
  password: z.string().refine(
    (password) => Array.from(password).length >= 8 && Buffer.byteLength(password) <= 72,
  ),
})

authRouter.post('/register', async (request, response) => {
  const body = registerSchema.safeParse(request.body)
  if (!body.success) {
    throw new ApiError(400, 'VALIDATION_ERROR', 'Nazwa musi mieć 3–30 liter, cyfr lub podkreśleń, a hasło co najmniej 8 znaków i najwyżej 72 bajty.')
  }
  response.status(201).json(await register(body.data.username, body.data.password))
})

authRouter.post('/login', async (request, response) => {
  const body = loginSchema.safeParse(request.body)
  if (!body.success) throw new ApiError(400, 'VALIDATION_ERROR', 'Podaj nazwę użytkownika i hasło.')
  response.json(await login(body.data.username, body.data.password))
})
