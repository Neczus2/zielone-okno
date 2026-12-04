import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { expect, it, vi } from 'vitest'
import { ApiError } from '../api/client'
import { BestWindowCard } from './BestWindowCard'

const defaults = { loading: false, retry: () => {}, onBook: () => {}, chargerName: 'A', hours: 2, onHoursChange: () => {} }
const data = {
  hours: 2, start: '2026-12-02T10:00:00Z', end: '2026-12-02T12:00:00Z',
  cleanPercentage: 81.4, availableSlots: 88, expectedSlots: 96,
}

it('pokazuje godziny lokalne, polski procent i niepełną prognozę', () => {
  render(<BestWindowCard {...defaults} data={data} />)
  expect(screen.getByRole('heading', { name: 'Najczystsze okno od środy do czwartku' })).toBeInTheDocument()
  expect(screen.getByText('Wolne stanowisko A')).toBeInTheDocument()
  expect(screen.getByText('11:00')).toBeInTheDocument()
  expect(screen.getByText('13:00')).toBeInTheDocument()
  expect(screen.getByText(/81,4\s*%/)).toBeInTheDocument()
  expect(screen.getByText('Prognoza niepełna: dostępne 88 z 96 przedziałów')).toBeInTheDocument()
})

it('wyjaśnia brak pełnego okna po odpowiedzi 422', () => {
  render(<BestWindowCard {...defaults} error={new ApiError(422, 'NO_CHARGING_WINDOW', '')} />)
  expect(screen.getByRole('status')).toHaveTextContent('Brak pełnego okna')
})

it('pokazuje błąd 502 i pozwala ponowić pobranie', async () => {
  const retry = vi.fn()
  render(<BestWindowCard {...defaults} retry={retry} error={new ApiError(502, 'ENERGY_API_ERROR', 'Brak prognozy.')} />)
  expect(screen.getByText('Brak prognozy.')).toBeInTheDocument()
  await userEvent.click(screen.getByRole('button', { name: 'Spróbuj ponownie' }))
  expect(retry).toHaveBeenCalledOnce()
})

it('przekazuje początek okna, gdy rezerwowanie jest dostępne', async () => {
  const onBook = vi.fn()
  const { rerender } = render(<BestWindowCard {...defaults} data={data} onBook={onBook} chargerName={undefined} />)
  const button = screen.getByRole('button', { name: 'Zarezerwuj to okno' })
  expect(button).toBeDisabled()
  rerender(<BestWindowCard {...defaults} data={data} onBook={onBook} />)
  await userEvent.click(button)
  expect(onBook).toHaveBeenCalledExactlyOnceWith(data.start, expect.any(HTMLButtonElement))
})

it('gdy wszystkie stanowiska są zajęte, zamiast rezerwacji oferuje planer', async () => {
  const onPlan = vi.fn()
  render(<BestWindowCard {...defaults} data={data} chargerName={undefined} onPlan={onPlan} />)
  expect(screen.getByRole('button', { name: 'Zarezerwuj to okno' })).toBeDisabled()
  await userEvent.click(screen.getByRole('button', { name: 'Zaplanuj termin' }))
  expect(onPlan).toHaveBeenCalledOnce()
})

it('po błędzie dostępności blokuje rezerwację i pozwala ponowić pobranie', async () => {
  const retryAvailability = vi.fn()
  render(<BestWindowCard {...defaults} data={data} bookingAvailability="error" retryAvailability={retryAvailability} />)
  expect(screen.getByRole('button', { name: 'Zarezerwuj to okno' })).toBeDisabled()
  await userEvent.click(screen.getByRole('button', { name: 'Spróbuj ponownie' }))
  expect(retryAvailability).toHaveBeenCalledOnce()
})
