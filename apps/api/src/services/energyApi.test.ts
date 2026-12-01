import { DateTime } from 'luxon'
import { afterEach, expect, it, vi } from 'vitest'
import { ApiError } from '../errors.js'
import { fetchSlots } from './energyApi.js'

afterEach(() => vi.unstubAllGlobals())

it('normalizuje znaczniki czasu z dokładnością do minuty', async () => {
  vi.stubGlobal('fetch', vi.fn(async () => Response.json({
    data: [
      { from: '2026-12-01T00:00Z', to: '2026-12-01T00:30Z', generationmix: [{ fuel: 'wind', perc: 40 }] },
      { from: '2026-12-01T00:30Z', to: '2026-12-01T01:00Z', generationmix: [] },
    ],
  })))
  const start = DateTime.fromISO('2026-12-01T00:00Z')

  await expect(fetchSlots(start, start.plus({ hours: 1 }))).resolves.toEqual([
    { from: '2026-12-01T00:00:00.000Z', to: '2026-12-01T00:30:00.000Z', generationmix: [{ fuel: 'wind', perc: 40 }] },
  ])
})

it('zamienia odpowiedź inną niż 2xx na ApiError 502', async () => {
  vi.stubGlobal('fetch', vi.fn(async () => new Response(null, { status: 503 })))
  const start = DateTime.fromISO('2026-12-01T00:00Z')
  const result = fetchSlots(start, start.plus({ hours: 1 }))

  await expect(result).rejects.toBeInstanceOf(ApiError)
  await expect(result).rejects.toMatchObject({ status: 502, code: 'ENERGY_API_ERROR' })
})
