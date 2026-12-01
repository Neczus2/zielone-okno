import type { Charger, ChargingWindow, Range, Reservation } from './types'

const apiUrl = import.meta.env.VITE_API_URL ?? 'http://localhost:3000'

export class ApiError extends Error {
  readonly status: number
  readonly code: string

  constructor(status: number, code: string, message: string) {
    super(message)
    this.status = status
    this.code = code
  }
}

async function get<T>(path: string, signal: AbortSignal, params?: Record<string, string>): Promise<T> {
  const url = new URL(path, apiUrl)
  if (params) url.search = new URLSearchParams(params).toString()

  let response: Response
  try {
    response = await fetch(url, { signal })
  } catch (error) {
    if (signal.aborted) throw error
    throw new Error('Nie udało się połączyć z API. Sprawdź połączenie z internetem.')
  }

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
    throw new Error('API zwróciło nieczytelną odpowiedź.')
  }
}

export function getChargers(signal: AbortSignal, range?: Range) {
  return get<{ chargers: Charger[] }>('/api/chargers', signal, range)
}

export function getChargingWindow(hours: number, signal: AbortSignal) {
  return get<ChargingWindow>('/api/charging-window', signal, { hours: String(hours) })
}

export function getAvailability(chargerId: string, range: Range, signal: AbortSignal) {
  return get<{ reservations: Reservation[] }>(
    `/api/chargers/${encodeURIComponent(chargerId)}/availability`, signal, range,
  )
}
