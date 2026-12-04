import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { expect, it, vi } from 'vitest'
import { ReservationsPage } from './ReservationsPage'

it('łączy filtr stanowiska i prognozy z grupowaniem oraz pokazuje szczegóły w kalendarzu', async () => {
  const reservations = [
    { id: 'a', chargerId: 'A', chargerName: 'A', startsAt: '2026-12-02T08:30:00Z', endsAt: '2026-12-02T09:30:00Z', cleanPercentage: 76 },
    { id: 'b', chargerId: 'B', chargerName: 'B', startsAt: '2026-12-02T11:00:00Z', endsAt: '2026-12-02T12:00:00Z', cleanPercentage: null },
    { id: 'c', chargerId: 'A', chargerName: 'A', startsAt: '2026-11-30T08:00:00Z', endsAt: '2026-11-30T09:00:00Z', cleanPercentage: null },
  ]
  vi.stubGlobal('fetch', vi.fn(async () => Response.json({ reservations })))
  const user = userEvent.setup()
  const onCalendar = vi.fn()
  render(<ReservationsPage token="test" onLogin={vi.fn()} onCalendar={onCalendar} onExpired={vi.fn()} />)
  await user.selectOptions(await screen.findByLabelText('Grupuj według'), 'hour')
  expect(screen.getAllByRole('heading', { name: '09:00–09:59' })).toHaveLength(2)
  await user.click(screen.getByText('Filtry'))
  await user.selectOptions(screen.getByLabelText('Status'), 'upcoming')
  await user.selectOptions(screen.getByLabelText('Stanowisko', { exact: true }), 'A')
  expect(screen.getByText('Liczba widocznych rezerwacji: 1')).toBeInTheDocument()
  await user.click(within(screen.getByRole('listitem')).getByRole('button', { name: 'Pokaż w kalendarzu' }))
  expect(onCalendar).toHaveBeenCalledWith(reservations[0])
  await user.selectOptions(screen.getByLabelText('Udział czystej energii'), 'missing')
  expect(screen.getByText('Nie ma rezerwacji pasujących do tych filtrów.')).toBeInTheDocument()
  await user.click(screen.getByRole('button', { name: 'Wyczyść filtry' }))
  expect(screen.getByText('Liczba widocznych rezerwacji: 3')).toBeInTheDocument()
})
