import type { Analytics, AnalyticsPeriod, Charger, ChargingPlan, ChargingWindow, Credentials, EnergyDay, ForecastSlot, Range, Reservation, SavedReservation, Session } from './types'

const reviewHost = 'zielone-okno-web-git-feat-analityka-rekomendacji-neczus.vercel.app'
const apiUrl = window.location.hostname === reviewHost
  ? window.location.origin
  : import.meta.env.VITE_API_URL ?? 'http://localhost:3000'

export class ApiError extends Error {
  readonly status: number
  readonly code: string

  constructor(status: number, code: string, message: string) {
    super(message)
    this.status = status
    this.code = code
  }
}

type RequestOptions = {
  signal?: AbortSignal
  params?: Record<string, string>
  method?: 'POST' | 'DELETE'
  token?: string
  body?: Credentials | { chargerId: string; startsAt: string; hours: number; comparisonStartsAt?: string }
}

async function request<T>(path: string, { signal, params, method, token, body }: RequestOptions): Promise<T> {
  const url = new URL(path, apiUrl)
  if (params) url.search = new URLSearchParams(params).toString()
  const headers = new Headers()
  if (token) headers.set('Authorization', `Bearer ${token}`)
  if (body) headers.set('Content-Type', 'application/json')

  let response: Response
  try {
    response = await fetch(url, { signal, method, headers, body: body && JSON.stringify(body) })
  } catch (error) {
    if (signal?.aborted) throw error
    throw new ApiError(0, 'NETWORK_ERROR', 'Nie udało się połączyć z API. Sprawdź połączenie z internetem.')
  }

  if (response.status === 204) return undefined as T

  if (!response.ok) {
    const body = await response.json().catch(() => null) as {
      error?: { code?: string; message?: string }
    } | null
    throw new ApiError(response.status, body?.error?.code ?? 'HTTP_ERROR',
      body?.error?.message ?? 'Nie udało się pobrać danych.')
  }

  try {
    return await response.json() as T
  } catch {
    throw new ApiError(response.status, 'INVALID_RESPONSE', 'API zwróciło nieczytelną odpowiedź.')
  }
}

export function getChargers(signal: AbortSignal, range?: Range) {
  return request<{ chargers: Charger[] }>('/api/chargers', { signal, params: range })
}

export function getChargingWindow(hours: number, signal: AbortSignal) {
  return request<ChargingWindow>('/api/charging-window', { signal, params: { hours: String(hours) } })
}

export async function getChargingPlan(hours: number, range: Range, signal: AbortSignal, excludeStart?: string): Promise<ChargingPlan> {
  const load = (params: Range) => request<ChargingPlan>('/api/charging-plan', {
    signal, params: { ...params, hours: String(hours), ...(excludeStart && { excludeStart }) },
  })
  const from = Date.parse(range.from)
  const to = Date.parse(range.to)
  const limit = 24 * 3600000
  if (to - from <= limit) return load(range)

  // Dwa zachodzące zakresy podczas jesiennej zmiany czasu obejmują każde okno 1–6 h.
  const results = await Promise.all([
    load({ from: range.from, to: new Date(from + limit).toISOString() }),
    load({ from: new Date(to - limit).toISOString(), to: range.to }),
  ])
  const plan = results.flatMap((result) => result.plan ? [result.plan] : [])
    .sort((a, b) => {
      const difference = b.cleanPercentage - a.cleanPercentage
      return Math.abs(difference) > 1e-9 ? difference
        : a.start.localeCompare(b.start) || a.chargerName.localeCompare(b.chargerName)
    })[0] ?? null
  return {
    plan,
    reason: plan ? null : results.some((result) => result.reason === 'NO_FREE_WINDOW')
      ? 'NO_FREE_WINDOW' : 'NO_FORECAST',
    forecastUntil: results.flatMap((result) => result.forecastUntil ?? []).sort().at(-1) ?? null,
  }
}

export function getAvailability(chargerId: string, range: Range, signal: AbortSignal, token?: string) {
  return request<{ reservations: Reservation[] }>(
    `/api/chargers/${encodeURIComponent(chargerId)}/availability`, { signal, params: range, token },
  )
}

export function getStationAvailability(range: Range, signal: AbortSignal, token?: string) {
  return request<{ chargers: (Charger & { reservations: Reservation[] })[] }>('/api/chargers/availability', {
    signal, params: range, token,
  })
}

export function login(body: Credentials) {
  return request<Session>('/api/auth/login', { method: 'POST', body })
}

export function register(body: Credentials) {
  return request<Session>('/api/auth/register', { method: 'POST', body })
}

export function getEnergyMix(signal: AbortSignal) {
  return request<{ days: EnergyDay[] }>('/api/energy-mix', { signal })
}

export function getForecast(signal: AbortSignal) {
  return request<{ slots: ForecastSlot[] }>('/api/forecast', { signal })
}

export function getReservations(token: string, signal: AbortSignal) {
  return request<{ reservations: SavedReservation[] }>('/api/reservations', { signal, token })
}

export function getAnalytics(token: string, period: AnalyticsPeriod, signal: AbortSignal) {
  return request<Analytics>('/api/analytics', { token, params: { period }, signal })
}

export function createReservation(token: string, body: { chargerId: string; startsAt: string; hours: number; comparisonStartsAt?: string }) {
  return request<{ reservation: Omit<SavedReservation, 'chargerName'> }>('/api/reservations', {
    method: 'POST', token, body,
  })
}

export function deleteReservation(token: string, id: string) {
  return request<void>(`/api/reservations/${encodeURIComponent(id)}`, { method: 'DELETE', token })
}
