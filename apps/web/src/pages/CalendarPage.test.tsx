import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useState } from 'react'
import { expect, it, vi } from 'vitest'
import type { Booking } from '../api/types'
import { CalendarPage } from './CalendarPage'

const bestWindow = {
  hours: 3, start: '2026-12-02T10:00:00Z', end: '2026-12-02T13:00:00Z',
  cleanPercentage: 81, availableSlots: 96, expectedSlots: 96,
}
const chargers = ['A', 'B', 'C', 'D'].map((name) => ({ id: name, name, location: 'London', reservations: [] }))

function renderCalendar() {
  function SignedInCalendar() {
    const [booking, setBooking] = useState<Booking | null>(null)
    return <CalendarPage token="test" booking={booking} onBook={setBooking} onCloseBooking={() => setBooking(null)}
      onExpired={vi.fn()} />
  }
  return render(<SignedInCalendar />)
}

it('po anulowaniu kliknięcia w siatkę zwraca fokus bez rozwijania formularza', async () => {
  vi.stubGlobal('fetch', vi.fn(async (url: URL) => {
    if (url.pathname === '/api/chargers/availability') return Response.json({ chargers })
    if (url.pathname === '/api/forecast') return Response.json({ slots: [] })
    return Response.json({}, { status: 422 })
  }))
  const { container } = renderCalendar()
  const track = await screen.findByRole('group', { name: 'Stanowisko A' })
  fireEvent.click(track, { clientY: 24 * 26 })
  const dialog = screen.getByRole('dialog')
  await userEvent.click(within(dialog).getByRole('button', { name: 'Anuluj' }))
  await waitFor(() => expect(container.querySelector('.calendar-scroll')).toHaveFocus())
  expect(container.querySelector('.manual-booking')).not.toHaveAttribute('open')
})

it.each([200, 500])('czeka na dostępność dnia rezerwacji i obsługuje odpowiedź %s', async (status) => {
  let finishAvailability: (response: Response) => void = () => {}
  const tomorrow = new Promise<Response>((resolve) => { finishAvailability = resolve })
  vi.stubGlobal('fetch', vi.fn(async (url: URL) => {
    if (url.pathname === '/api/chargers/availability') {
      return url.searchParams.get('from') === '2026-12-01T23:00:00.000Z'
        ? tomorrow : Response.json({ chargers })
    }
    if (url.pathname === '/api/chargers') return Response.json({ chargers: [{ ...chargers[0], available: true }] })
    if (url.pathname === '/api/forecast') return Response.json({ slots: [] })
    return Response.json(bestWindow)
  }))
  renderCalendar()
  await screen.findByRole('group', { name: 'Stanowisko A' })
  await userEvent.click(await screen.findByRole('button', { name: 'Zarezerwuj to okno' }))
  const dialog = within(screen.getByRole('dialog'))
  const submit = dialog.getByRole('button', { name: 'Zarezerwuj' })
  expect(submit).toBeDisabled()
  expect(screen.getByRole('button', { name: /2 grudnia 2026/, pressed: true })).toBeInTheDocument()

  await act(() => finishAvailability(Response.json({
    chargers: [{ ...chargers[0], reservations: [{
      startsAt: bestWindow.end, endsAt: '2026-12-02T14:00:00Z', isOwn: false,
    }] }],
  }, { status })))
  expect(submit).toBeEnabled()
  expect(dialog.getByRole('option', { name: '11:00' })).toBeEnabled()
  const later = dialog.getByRole('option', { name: '11:30' })
  if (status === 200) expect(later).toBeDisabled()
  else expect(later).toBeEnabled()
})

it('otwiera dialog z godziną i stanowiskiem wybranymi w formularzu ręcznym', async () => {
  vi.stubGlobal('fetch', vi.fn(async (url: URL) => {
    if (url.pathname === '/api/chargers/availability') return Response.json({ chargers })
    if (url.pathname === '/api/forecast') return Response.json({ slots: [] })
    return Response.json({}, { status: 422 })
  }))
  const user = userEvent.setup()
  renderCalendar()
  await screen.findByRole('group', { name: 'Stanowisko B' })
  await user.click(screen.getByText('Wybierz termin ręcznie'))
  await user.selectOptions(screen.getByLabelText('Stanowiska ładowania'), 'B')
  await user.selectOptions(screen.getByLabelText('Początek ładowania'),
    screen.getByRole('option', { name: '14:30' }))
  await user.tab()
  expect(screen.getByRole('button', { name: 'Wybierz termin' })).toHaveFocus()
  await user.keyboard('{Enter}')

  const dialog = within(screen.getByRole('dialog'))
  expect(dialog.getByText('Stanowisko B')).toBeInTheDocument()
  expect(dialog.getByLabelText('Początek ładowania')).toHaveValue('30')
  expect(dialog.getByRole('option', { name: '14:30' })).toHaveProperty('selected', true)
})
