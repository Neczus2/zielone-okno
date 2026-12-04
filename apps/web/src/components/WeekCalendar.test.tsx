import { fireEvent, render, screen } from '@testing-library/react'
import { createRef } from 'react'
import { DateTime } from 'luxon'
import { expect, it, vi } from 'vitest'
import { WeekCalendar } from './WeekCalendar'

it('pokazuje plan w tygodniu tylko na rekomendowanym stanowisku', () => {
  vi.stubGlobal('matchMedia', () => ({ matches: false }))
  const day = DateTime.fromISO('2026-12-02', { zone: 'Europe/Warsaw' })
  const props = {
    hours: 2, manualDetails: createRef<HTMLDetailsElement>(), days: [day], now: day, mobileDay: 0, onDayChange: () => {}, weekOffset: 0,
    onWeekChange: () => {}, window: { chargerId: 'b', start: '2026-12-02T10:00:00Z', end: '2026-12-02T12:00:00Z' },
    forecast: [], windowLoading: false, reservations: [], loading: false, retry: () => {}, onBook: () => {},
  }
  const { rerender } = render(<WeekCalendar {...props} chargerId="a" />)
  expect(screen.getAllByText('Najlepszy wolny termin')).toHaveLength(1)
  rerender(<WeekCalendar {...props} chargerId="b" />)
  expect(screen.getAllByText('Najlepszy wolny termin')).toHaveLength(2)
  const retryForecast = vi.fn()
  rerender(<WeekCalendar {...props} forecastError={new Error()} retryForecast={retryForecast} />)
  expect(screen.getByText('Nie udało się pobrać prognozy.')).toBeInTheDocument()
  fireEvent.click(screen.getByRole('button', { name: 'Spróbuj ponownie' }))
  expect(retryForecast).toHaveBeenCalledOnce()
})
