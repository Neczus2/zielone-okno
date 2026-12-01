import type { Slot } from './energyApi.js'

export type ChargingWindow = {
  start: string
  end: string
  cleanPercentage: number
}

// Slots są posortowane. Okno to hours * 2 ciągłych przedziałów (to poprzedniego
// równe from następnego). Może przejść przez północ. Przy remisie wygrywa
// wcześniejsze okno. Brak okna daje null. Wynik pozostaje niezaokrąglony.
export function findBestWindow(slots: Slot[], hours: number): ChargingWindow | null {
  throw new Error('TODO')
}
