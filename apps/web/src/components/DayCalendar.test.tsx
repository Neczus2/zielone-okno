import { fireEvent, render, screen, within } from '@testing-library/react'
import { createRef } from 'react'
import { DateTime } from 'luxon'
import { expect, it, vi } from 'vitest'
import { DayCalendar } from './DayCalendar'

const day = DateTime.fromISO('2026-12-02', { zone: 'Europe/Warsaw' }).setLocale('pl')
const props = {
  scroller: createRef<HTMLDivElement>(), hours: 2, manualDetails: createRef<HTMLDetailsElement>(), day, now: day, dayOffset: 0,
  onDayChange: () => {}, cleanestStart: '2026-12-03T10:00:00Z',
  chargers: [], forecast: [], windowLoading: false, reservations: {}, loading: false, retry: () => {}, onBook: () => {},
}

it('pokazuje siedem dni od dziś i oznacza dzień najczystszego okna', () => {
  const onDayChange = vi.fn()
  render(<DayCalendar {...props} onDayChange={onDayChange} />)
  const picker = within(screen.getByRole('group', { name: 'Dzień kalendarza' }))
  const buttons = picker.getAllByRole('button')
  expect(buttons).toHaveLength(7)
  expect(buttons[0]).toHaveAttribute('aria-pressed', 'true')
  expect(buttons[1]).toHaveAccessibleDescription('Najczystsze okno')
  fireEvent.click(buttons[1])
  expect(onDayChange).toHaveBeenCalledWith(1)
})

it('ponawia nieudane pobranie prognozy', () => {
  const retryForecast = vi.fn()
  render(<DayCalendar {...props} forecastError={new Error()} retryForecast={retryForecast} />)
  expect(screen.getByText('Nie udało się pobrać prognozy.')).toBeInTheDocument()
  fireEvent.click(screen.getByRole('button', { name: 'Spróbuj ponownie' }))
  expect(retryForecast).toHaveBeenCalledOnce()
})
