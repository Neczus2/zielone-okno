import { DateTime } from 'luxon'
import { z } from 'zod'
import { ApiError } from '../errors.js'

const timestamp = z.union([z.iso.datetime({ precision: -1 }), z.iso.datetime()])

const slotSchema = z.object({
  from: timestamp,
  to: timestamp,
  generationmix: z.array(z.object({ fuel: z.string(), perc: z.number() })),
})

const responseSchema = z.object({ data: z.array(slotSchema) })

export type Slot = z.infer<typeof slotSchema>

export async function fetchSlots(from: DateTime, to: DateTime): Promise<Slot[]> {
  const start = from.toUTC().toFormat("yyyy-MM-dd'T'HH:mm'Z'")
  const end = to.toUTC().toFormat("yyyy-MM-dd'T'HH:mm'Z'")

  try {
    const response = await fetch(
      `https://api.carbonintensity.org.uk/generation/${start}/${end}`,
      { signal: AbortSignal.timeout(8000) },
    )
    if (!response.ok) throw new Error(`HTTP ${response.status}`)

    return responseSchema.parse(await response.json()).data
      .filter((slot) => slot.generationmix.length > 0)
      .map((slot) => ({
        ...slot,
        from: new Date(slot.from).toISOString(),
        to: new Date(slot.to).toISOString(),
      }))
      .sort((a, b) => a.from.localeCompare(b.from))
  } catch (error) {
    console.error(error)
    throw new ApiError(502, 'ENERGY_API_ERROR', 'Nie udało się pobrać danych energetycznych.')
  }
}
