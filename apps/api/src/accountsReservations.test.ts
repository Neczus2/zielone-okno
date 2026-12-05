import { once } from 'node:events'
import type { AddressInfo } from 'node:net'
import bcrypt from 'bcryptjs'
import jwt from 'jsonwebtoken'
import { afterAll, afterEach, beforeAll, beforeEach, expect, it, vi } from 'vitest'
import app from './app.js'
import * as energy from './services/energy.js'
import { makeSlot } from './services/energyTestSlots.js'

const { query } = vi.hoisted(() => ({ query: vi.fn() }))
vi.mock('./db/pool.js', () => ({ pool: { query } }))

const secret = 'test-secret'
const userId = 'c0a80101-0000-4000-8000-000000000001'
const chargerId = 'c0a80101-0000-4000-8000-000000000002'
const reservationId = 'c0a80101-0000-4000-8000-000000000003'
const otherUserId = 'c0a80101-0000-4000-8000-000000000004'
const credentials = { username: 'driver', password: 'password123' }
const reservation = { chargerId, startsAt: '2099-01-01T10:00:00Z', hours: 2 }
const authorization = `Bearer ${jwt.sign({}, secret, { subject: userId, algorithm: 'HS256' })}`
const server = app.listen(0, '127.0.0.1')
let baseUrl: string

beforeAll(async () => {
  if (!server.listening) await once(server, 'listening')
  baseUrl = `http://127.0.0.1:${(server.address() as AddressInfo).port}/api`
})
afterAll(() => new Promise<void>((resolve, reject) => {
  server.close((error) => error ? reject(error) : resolve())
}))
beforeEach(() => {
  vi.stubEnv('JWT_SECRET', secret)
  query.mockReset()
})
afterEach(() => vi.unstubAllEnvs())

function request(path: string, method: string, body?: string, auth?: string) {
  const headers = new Headers()
  if (body !== undefined) headers.set('Content-Type', 'application/json')
  if (auth !== undefined) headers.set('Authorization', auth)
  return fetch(baseUrl + path, { method, headers, body })
}

it.each([
  ['', 30], ['?period=3', 3], ['?period=7', 7], ['?period=14', 14], ['?period=30', 30], ['?period=all', null],
])('filtruje zakończone ładowania użytkownika dla okresu %s', async (search, days) => {
  query.mockResolvedValueOnce({ rows: [] })
  const response = await request('/analytics' + search, 'GET', undefined, authorization)
  expect(response.status).toBe(200)
  const [, [, to]] = query.mock.calls[0]
  expect(query).toHaveBeenCalledExactlyOnceWith(expect.stringContaining('user_id = $1 and ends_at <= $2'), [
    userId, expect.any(Date), days === null ? null : new Date(to.getTime() - days * 86_400_000),
  ])
})

it.each(['?period=8', '?period=', '?period=3&period=7'])('odrzuca nieprawidłowy okres %s', async (search) => {
  const response = await request('/analytics' + search, 'GET', undefined, authorization)
  expect(response.status).toBe(400)
  expect(await response.json()).toMatchObject({ error: { code: 'VALIDATION_ERROR' } })
  expect(query).not.toHaveBeenCalled()
})

it('zalicza dokładnie 60%, liczy średnią ważoną i zachowuje ładowania bez prognozy', async () => {
  const charges = [
    { startsAt: '2026-11-28T10:00:00.000Z', hours: 3, cleanPercentage: 60 },
    { startsAt: '2026-11-29T10:00:00.000Z', hours: 1, cleanPercentage: 40 },
    { startsAt: '2026-11-30T10:00:00.000Z', hours: 2, cleanPercentage: null },
  ]
  query.mockResolvedValueOnce({ rows: charges.map((charge) => ({ ...charge, startsAt: new Date(charge.startsAt) })) })
  const response = await request('/analytics', 'GET', undefined, authorization)
  expect(response.status).toBe(200)
  expect(await response.json()).toEqual({
    count: 3, hours: 6, cleanPercentage: 55, cleanCount: 1, measuredCount: 2, charges,
  })
})

it('zwraca pustą średnią, gdy żadne ładowanie nie ma zapisanej prognozy', async () => {
  query.mockResolvedValueOnce({ rows: [{ startsAt: new Date('2026-11-30T10:00:00Z'), hours: 2, cleanPercentage: null }] })
  const response = await request('/analytics', 'GET', undefined, authorization)
  expect(await response.json()).toMatchObject({ hours: 2, cleanPercentage: null, cleanCount: 0, measuredCount: 0 })
})

it.each([
  ['uszkodzony JSON', '{'],
  ['brak body', undefined],
  ['zła nazwa', JSON.stringify({ ...credentials, username: 'a!' })],
  ['hasło powyżej 72 bajtów', JSON.stringify({ ...credentials, password: 'ą'.repeat(37) })],
])('odrzuca rejestrację (%s) przed zapytaniem do bazy', async (_label, body) => {
  const response = await request('/auth/register', 'POST', body)
  expect(response.status).toBe(400)
  expect(await response.json()).toMatchObject({ error: { code: 'VALIDATION_ERROR' } })
  expect(query).not.toHaveBeenCalled()
})

it('zwraca 413, gdy JSON przekracza limit rozmiaru', async () => {
  const body = JSON.stringify({ ...credentials, password: 'a'.repeat(100 * 1024) })
  const response = await request('/auth/register', 'POST', body)

  expect(response.status).toBe(413)
  expect(await response.json()).toEqual({
    error: { code: 'PAYLOAD_TOO_LARGE', message: 'Treść żądania jest za duża.' },
  })
  expect(query).not.toHaveBeenCalled()
})

it('zwraca 409 dla zajętej nazwy', async () => {
  query.mockRejectedValueOnce(Object.assign(new Error(), { code: '23505' }))
  const response = await request('/auth/register', 'POST', JSON.stringify(credentials))
  expect(response.status).toBe(409)
  expect(await response.json()).toMatchObject({ error: { code: 'USERNAME_TAKEN' } })
  expect(query).toHaveBeenCalledTimes(1)
})

it('zwraca tę samą odpowiedź 401 dla złego hasła i nieznanego użytkownika', async () => {
  const password_hash = await bcrypt.hash('inne-haslo', 4)
  query.mockResolvedValueOnce({ rows: [{ id: userId, username: 'Driver', password_hash }] })
  query.mockResolvedValueOnce({ rows: [] })
  const wrongPassword = await request('/auth/login', 'POST', JSON.stringify(credentials))
  const unknownUser = await request('/auth/login', 'POST', JSON.stringify(credentials))
  expect(wrongPassword.status).toBe(401)
  expect(unknownUser.status).toBe(401)
  const body: unknown = await wrongPassword.json()
  expect(body).toMatchObject({ error: { code: 'INVALID_CREDENTIALS' } })
  expect(await unknownUser.json()).toEqual(body)
})

it('rejestruje konto i podpisuje token na 7 dni', async () => {
  query.mockResolvedValueOnce({ rows: [{ id: userId, username: credentials.username }] })
  const response = await request('/auth/register', 'POST', JSON.stringify(credentials))
  expect(response.status).toBe(201)
  const body = await response.json() as { token: string; user: unknown }
  expect(body.user).toEqual({ id: userId, username: credentials.username })
  const payload = jwt.verify(body.token, secret, { algorithms: ['HS256'] })
  expect(payload).toEqual({ sub: userId, exp: expect.any(Number) })
  if (typeof payload !== 'string') {
    expect(payload.exp! - Math.floor(Date.now() / 1000)).toBeGreaterThanOrEqual(7 * 86400 - 1)
  }
})

it.each([undefined, 'Bearer bad-token'])('chroni rezerwacje dla nagłówka %s', async (header) => {
  const response = await request('/reservations', 'GET', undefined, header)
  expect(response.status).toBe(401)
  expect(await response.json()).toMatchObject({ error: { code: 'UNAUTHORIZED' } })
  expect(query).not.toHaveBeenCalled()
})

it.each([
  ['start w przeszłości', { startsAt: '2000-01-01T10:00:00Z' }],
  ['start o :15 po przeliczeniu offsetu +05:45 na UTC', { startsAt: '2099-01-01T10:00:00+05:45' }],
  ['start o :15', { startsAt: '2099-01-01T10:15:00Z' }],
  ['7 godzin', { hours: 7 }],
])('odrzuca rezerwację (%s) przed zapytaniem do bazy', async (_label, change) => {
  const response = await request('/reservations', 'POST', JSON.stringify({ ...reservation, ...change }), authorization)
  expect(response.status).toBe(400)
  expect(await response.json()).toMatchObject({ error: { code: 'VALIDATION_ERROR' } })
  expect(query).not.toHaveBeenCalled()
})

it.each([
  ['23P01', undefined, 409, 'SLOT_TAKEN'],
  ['23503', 'reservations_charger_id_fkey', 404, 'CHARGER_NOT_FOUND'],
])('mapuje błąd bazy %s przy rezerwacji', async (code, constraint, status, apiCode) => {
  query.mockRejectedValueOnce(Object.assign(new Error(), { code, constraint }))
  const response = await request('/reservations', 'POST', JSON.stringify(reservation), authorization)
  expect(response.status).toBe(status)
  expect(await response.json()).toMatchObject({ error: { code: apiCode } })
})

it('używa userId z tokenu przy tworzeniu i samodzielnie oblicza koniec', async () => {
  const start = new Date(reservation.startsAt)
  const end = new Date('2099-01-01T12:00:00Z')
  query.mockResolvedValueOnce({ rows: [{ id: reservationId, chargerId, startsAt: start, endsAt: end }] })
  const response = await request('/reservations', 'POST', JSON.stringify({
    ...reservation, userId: otherUserId,
  }), authorization)
  expect(response.status).toBe(201)
  expect(query).toHaveBeenCalledExactlyOnceWith(expect.stringContaining('insert'), [chargerId, userId, start, end, null, null, null])
  expect(await response.json()).toEqual({
    reservation: { id: reservationId, chargerId, startsAt: start.toISOString(), endsAt: end.toISOString() },
  })
})

it('zapisuje rekomendację i oblicza udział porównywanego terminu po stronie API', async () => {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date('2026-12-01T10:00:00Z'))
  const forecast = vi.spyOn(energy, 'fetchForecast').mockResolvedValueOnce([
    makeSlot('2026-12-02T10:00:00Z', 45), makeSlot('2026-12-02T10:30:00Z', 45),
    makeSlot('2026-12-02T11:00:00Z', 72), makeSlot('2026-12-02T11:30:00Z', 84),
  ])
  try {
    const start = new Date('2026-12-02T11:00:00Z')
    const end = new Date('2026-12-02T12:00:00Z')
    query.mockResolvedValueOnce({ rows: [{ id: reservationId, chargerId, startsAt: start, endsAt: end }] })
    const response = await request('/reservations', 'POST', JSON.stringify({
      chargerId, startsAt: start.toISOString(), hours: 1, comparisonStartsAt: '2026-12-02T10:00:00Z',
      comparisonCleanPercentage: 99,
    }), authorization)
    expect(response.status).toBe(201)
    expect(query).toHaveBeenCalledExactlyOnceWith(expect.stringContaining('in_recommended_window'),
      [chargerId, userId, start, end, 78, true, 45])
  } finally {
    forecast.mockRestore()
    vi.useRealTimers()
  }
})

it('zwraca 404 przy anulowaniu cudzej rezerwacji', async () => {
  query.mockResolvedValueOnce({ rowCount: 0 })
  const response = await request(`/reservations/${reservationId}?userId=${otherUserId}`, 'DELETE', undefined, authorization)
  expect(response.status).toBe(404)
  expect(await response.json()).toMatchObject({ error: { code: 'RESERVATION_NOT_FOUND' } })
  expect(query).toHaveBeenCalledExactlyOnceWith(expect.stringContaining('where id = $1 and user_id = $2'), [reservationId, userId])
})

it.each([[undefined, false], [authorization, true]] as const)(
  'oznacza własne terminy w dostępności dla nagłówka %s',
  async (header, isOwn) => {
    const from = reservation.startsAt
    const to = '2099-01-01T12:00:00Z'
    query.mockResolvedValueOnce({ rows: [{ id: chargerId }] })
    query.mockResolvedValueOnce({ rows: [{ startsAt: from, endsAt: to, isOwn }] })
    const response = await request(`/chargers/${chargerId}/availability?from=${from}&to=${to}`, 'GET', undefined, header)
    expect(response.status).toBe(200)
    expect(await response.json()).toEqual({ reservations: [{ startsAt: from, endsAt: to, isOwn }] })
    expect(query).toHaveBeenLastCalledWith(expect.stringContaining('coalesce'), [chargerId, from, to, header ? userId : null])
  },
)
