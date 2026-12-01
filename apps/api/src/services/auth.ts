import bcrypt from 'bcryptjs'
import jwt from 'jsonwebtoken'
import { pool } from '../db/pool.js'
import { ApiError } from '../errors.js'

type User = { id: string; username: string }

export function jwtSecret() {
  const secret = process.env.JWT_SECRET
  if (!secret) throw new Error('Ustaw JWT_SECRET, aby obsługiwać logowanie.')
  return secret
}

function session(user: User, secret: string) {
  const token = jwt.sign({}, secret, {
    subject: user.id,
    algorithm: 'HS256',
    expiresIn: '7d',
    noTimestamp: true,
  })
  return { token, user: { id: user.id, username: user.username } }
}

export async function register(username: string, password: string) {
  const secret = jwtSecret()
  const passwordHash = await bcrypt.hash(password, 10)

  try {
    const { rows } = await pool.query<User>(`
      insert into public.users (username, password_hash)
      values ($1, $2)
      returning id, username
    `, [username, passwordHash])
    return session(rows[0], secret)
  } catch (error) {
    if (error instanceof Error && 'code' in error && error.code === '23505') {
      throw new ApiError(409, 'USERNAME_TAKEN', 'Ta nazwa użytkownika jest już zajęta.')
    }
    throw error
  }
}

export async function login(username: string, password: string) {
  const secret = jwtSecret()
  const { rows: [user] } = await pool.query<User & { password_hash: string }>(`
    select id, username, password_hash from public.users
    where lower(username) = lower($1)
  `, [username])

  if (!user || bcrypt.truncates(password) || !(await bcrypt.compare(password, user.password_hash))) {
    throw new ApiError(401, 'INVALID_CREDENTIALS', 'Nieprawidłowa nazwa użytkownika lub hasło.')
  }
  return session(user, secret)
}
