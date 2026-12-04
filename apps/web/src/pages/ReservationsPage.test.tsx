import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { expect, it, vi } from 'vitest'
import { ReservationsPage } from './ReservationsPage'

const chargers = ['A', 'B', 'C', 'D'].map((name) => ({ id: name, name, location: 'London' }))

it('łączy filtr stanowiska i prognozy z grupowaniem oraz pokazuje szczegóły w kalendarzu', async () => {
  const reservations = [
    { id: 'a', chargerId: 'A', chargerName: 'A', startsAt: '2026-12-02T08:30:00Z', endsAt: '2026-12-02T09:30:00Z', cleanPercentage: 76 },
    { id: 'b', chargerId: 'B', chargerName: 'B', startsAt: '2026-12-02T11:00:00Z', endsAt: '2026-12-02T12:00:00Z', cleanPercentage: null },
    { id: 'c', chargerId: 'A', chargerName: 'A', startsAt: '2026-11-30T08:00:00Z', endsAt: '2026-11-30T09:00:00Z', cleanPercentage: null },
  ]
  vi.stubGlobal('fetch', vi.fn(async (url: URL) => (
    Response.json(url.pathname === '/api/chargers' ? { chargers } : { reservations })
  )))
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
  expect(screen.getByText('Brak rezerwacji pasujących do filtrów.')).toBeInTheDocument()
  await user.selectOptions(screen.getByLabelText('Stanowisko', { exact: true }), 'D')
  expect(screen.getByText('Nie masz jeszcze rezerwacji na tym stanowisku.')).toBeInTheDocument()
  await user.click(screen.getByRole('button', { name: 'Wyczyść filtry' }))
  expect(screen.getByText('Liczba widocznych rezerwacji: 3')).toBeInTheDocument()
})

it('pobiera wszystkie stanowiska i pozwala użyć filtra przy pustej historii', async () => {
  vi.stubGlobal('fetch', vi.fn(async (url: URL) => (
    Response.json(url.pathname === '/api/chargers' ? { chargers } : { reservations: [] })
  )))
  const user = userEvent.setup()
  render(<ReservationsPage token="test" onLogin={vi.fn()} onCalendar={vi.fn()} onExpired={vi.fn()} />)
  expect(await screen.findByRole('button', { name: 'Przejdź do kalendarza' })).toBeInTheDocument()
  await user.click(screen.getByText('Filtry'))
  const filter = screen.getByLabelText('Stanowisko', { exact: true })
  expect(within(filter).getAllByRole('option').map((option) => option.getAttribute('value'))).toEqual(['', 'A', 'B', 'C', 'D'])
  await user.selectOptions(filter, 'C')
  expect(screen.getByText('Nie masz jeszcze rezerwacji na tym stanowisku.')).toBeInTheDocument()
})

it('przenosi fokus przy otwarciu, odrzuceniu i potwierdzeniu anulowania rezerwacji', async () => {
  const reservation = { id: 'a', chargerId: 'A', chargerName: 'A', startsAt: '2026-12-02T08:30:00Z', endsAt: '2026-12-02T09:30:00Z' }
  let reservations = [reservation]
  vi.stubGlobal('fetch', vi.fn(async (url: URL, init: RequestInit) => {
    if (init.method === 'DELETE') {
      reservations = []
      return new Response(null, { status: 204 })
    }
    return Response.json(url.pathname === '/api/chargers' ? { chargers } : { reservations })
  }))
  const user = userEvent.setup()
  render(<ReservationsPage token="test" onLogin={vi.fn()} onCalendar={vi.fn()} onExpired={vi.fn()} />)
  const opener = await screen.findByRole('button', { name: 'Anuluj rezerwację' })
  await user.click(opener)
  expect(screen.getByRole('button', { name: 'Zostaw' })).toHaveFocus()
  await user.keyboard('{Enter}')
  await waitFor(() => expect(opener).toHaveFocus())
  await user.keyboard('{Enter}{Tab}{Enter}')
  expect(await screen.findByText('Rezerwację anulowano.')).toHaveFocus()
  expect(screen.queryByRole('button', { name: 'Anuluj rezerwację' })).not.toBeInTheDocument()
})
