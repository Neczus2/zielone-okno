import type { Request, Response, NextFunction } from 'express'
import jwt, { type JwtPayload } from 'jsonwebtoken'
import { z } from 'zod'
import { ApiError } from '../errors.js'
import { jwtSecret } from '../services/auth.js'

const userIdSchema = z.uuid()

function verifyToken(header: string | undefined) {
  const token = header?.match(/^Bearer (\S+)$/i)?.[1]
  if (!token) throw new ApiError(401, 'UNAUTHORIZED', 'Wymagany jest prawidłowy token.')

  const secret = jwtSecret()
  let payload: string | JwtPayload
  try {
    payload = jwt.verify(token, secret, { algorithms: ['HS256'] })
  } catch {
    throw new ApiError(401, 'UNAUTHORIZED', 'Wymagany jest prawidłowy token.')
  }

  const userId = userIdSchema.safeParse(typeof payload === 'string' ? undefined : payload.sub)
  if (!userId.success) throw new ApiError(401, 'UNAUTHORIZED', 'Wymagany jest prawidłowy token.')
  return userId.data
}

export function requireAuth(request: Request, response: Response, next: NextFunction) {
  response.locals.userId = verifyToken(request.get('Authorization'))
  next()
}

export function optionalAuth(request: Request, response: Response, next: NextFunction) {
  const header = request.get('Authorization')
  if (header !== undefined) response.locals.userId = verifyToken(header)
  next()
}
