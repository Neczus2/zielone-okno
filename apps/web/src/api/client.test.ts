import { expect, it, vi } from 'vitest'
import { ApiError, deleteReservation, getAvailability, getEnergyMix } from './client'

const signal = new AbortController().signal

it('zwraca status, kod i komunikat błędu API', async () => {
  vi.stubGlobal('fetch', vi.fn(async () => Response.json({
    error: { code: 'ENERGY_API_ERROR', message: 'Brak prognozy.' },
  }, { status: 502 })))
  const result = getEnergyMix(signal)
  await expect(result).rejects.toBeInstanceOf(ApiError)
  await expect(result).rejects.toMatchObject({ status: 502, code: 'ENERGY_API_ERROR', message: 'Brak prognozy.' })
})

it('wyjaśnia odpowiedź niebędącą JSON-em', async () => {
  vi.stubGlobal('fetch', vi.fn(async () => new Response('<html>')))
  await expect(getEnergyMix(signal)).rejects.toThrow('API zwróciło nieczytelną odpowiedź.')
})

it('wyjaśnia brak połączenia', async () => {
  vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError()))
  await expect(getEnergyMix(signal)).rejects.toThrow('Nie udało się połączyć z API.')
})

it('wysyła token i przyjmuje pustą odpowiedź 204', async () => {
  const fetcher = vi.fn(async (_url: URL, init: RequestInit) => {
    expect(new Headers(init.headers).get('Authorization')).toBe('Bearer token-testowy')
    return new Response(null, { status: 204 })
  })
  vi.stubGlobal('fetch', fetcher)
  await expect(deleteReservation('token-testowy', 'rezerwacja')).resolves.toBeUndefined()
})

it('koduje plus w obu datach zakresu', async () => {
  const fetcher = vi.fn(async (url: URL) => {
    expect(url.search.match(/%2B01%3A00/g)).toHaveLength(2)
    return Response.json({ reservations: [] })
  })
  vi.stubGlobal('fetch', fetcher)
  await getAvailability('A', { from: '2026-12-02T10:00:00+01:00', to: '2026-12-02T11:00:00+01:00' }, signal)
})

it.each([
  ['https://zielone-okno-web-git-feat-analityka-rekomendacji-neczus.vercel.app', 'https://zielone-okno-web-git-feat-analityka-rekomendacji-neczus.vercel.app'],
  ['https://web.example.com', 'https://api.example.com'],
])('wybiera właściwy origin API dla frontendu %s', async (frontend, backend) => {
  const fetcher = vi.fn(async (_url: URL) => Response.json({ days: [] }))
  vi.stubGlobal('window', { location: new URL(frontend) })
  vi.stubGlobal('fetch', fetcher)
  vi.stubEnv('VITE_API_URL', 'https://api.example.com')
  vi.resetModules()
  try {
    const client = await import('./client')
    await client.getEnergyMix(signal)
    expect(fetcher.mock.calls[0][0].href).toBe(backend + '/api/energy-mix')
  } finally {
    vi.unstubAllEnvs()
    vi.unstubAllGlobals()
    vi.resetModules()
  }
})
