export type Range = { from: string; to: string }
export type ForecastSlot = { start: string; end: string; cleanPercentage: number }

export type ChargingPlan = {
  plan: { chargerId: string; chargerName: string; start: string; end: string; cleanPercentage: number } | null
  reason: 'NO_FORECAST' | 'NO_FREE_WINDOW' | null
  forecastUntil: string | null
}

export type Charger = {
  id: string
  name: string
  location: string
  available?: boolean
}

export type ChargingWindow = {
  hours: number
  start: string
  end: string
  cleanPercentage: number
  availableSlots: number
  expectedSlots: number
}

export type Reservation = { startsAt: string; endsAt: string; isOwn: boolean }

export type Session = { token: string; user: { id: string; username: string } }
export type Credentials = { username: string; password: string }
export type Booking = { chargerId: string; chargerName: string; startsAt: string; hours: number; comparisonStartsAt?: string }
export type SavedReservation = {
  id: string; chargerId: string; chargerName: string; startsAt: string; endsAt: string
  cleanPercentage?: number | null
}
export type EnergyDay = {
  date: string
  availableSlots: number
  expectedSlots: number
  cleanPercentage: number | null
  sources: { fuel: string; percentage: number }[]
}

export type AnalyticsPeriod = '3' | '7' | '14' | '30' | 'all'

export type Analytics = {
  count: number
  hours: number
  cleanPercentage: number | null
  cleanCount: number
  measuredCount: number
  charges: {
    startsAt: string; hours: number; cleanPercentage: number | null
    inRecommendedWindow?: boolean | null; comparisonCleanPercentage?: number | null
  }[]
}
