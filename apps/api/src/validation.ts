import { z } from 'zod'

export const dateTime = z.iso.datetime({ offset: true })

export const rangeSchema = z.object({ from: dateTime, to: dateTime })
  .refine(({ from, to }) => new Date(from).getTime() < new Date(to).getTime())

export const rangeMessage = 'Podaj razem from i to w formacie ISO z sekundami. from musi poprzedzać to.'
