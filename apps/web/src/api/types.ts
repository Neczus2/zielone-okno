export type Range = { from: string; to: string }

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
