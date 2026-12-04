import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useState } from 'react'
import { expect, it, vi } from 'vitest'
import App from '../App'
import type { BookingDraft } from '../calendar/bookingSlots'
import { CalendarPage } from './CalendarPage'

const bestWindow = {
  hours: 3, start: '2026-12-02T10:00:00Z', end: '2026-12-02T13:00:00Z',
  cleanPercentage: 81, availableSlots: 96, expectedSlots: 96,
}
const chargers = ['A', 'B', 'C', 'D'].map((name) => ({ id: name, name, location: 'London', reservations: [] }))

function renderCalendar() {
  function SignedInCalendar() {
    const [booking, setBooking] = useState<BookingDraft | null>(null)
    return <CalendarPage token="test" booking={booking} onBookingChange={setBooking} onLoginToBook={vi.fn()} onExpired={vi.fn()} />
  }
  return render(<SignedInCalendar />)
}

it('otwiera panel z siatki, zaznacza przedział i przywraca fokus po anulowaniu', async () => {
  vi.stubGlobal('fetch', vi.fn(async (url: URL) => {
    if (url.pathname === '/api/chargers/availability') return Response.json({ chargers })
    if (url.pathname === '/api/forecast') return Response.json({ slots: [] })
    return Response.json({}, { status: 422 })
  }))
  const { container } = renderCalendar()
  const track = await screen.findByRole('group', { name: 'Stanowisko A' })
  fireEvent.click(track, { clientY: 24 * 8 })
  const dialog = screen.getByRole('dialog')
  expect(within(dialog).getByRole('radio', { name: '3 h' })).toBeChecked()
  expect(within(track).getByText('Wybrany przedział rezerwacji')).toBeInTheDocument()
  await userEvent.click(within(dialog).getByRole('button', { name: 'Anuluj' }))
  await waitFor(() => expect(container.querySelector('.calendar-scroll')).toHaveFocus())
  expect(screen.queryByText('Wybrany przedział rezerwacji')).not.toBeInTheDocument()
})

it.each([200, 500])('czeka na dostępność dnia rezerwacji i obsługuje odpowiedź %s', async (status) => {
  let finishAvailability: (response: Response) => void = () => {}
  const tomorrow = new Promise<Response>((resolve) => { finishAvailability = resolve })
  let tomorrowRequests = 0
  vi.stubGlobal('fetch', vi.fn(async (url: URL) => {
    if (url.pathname === '/api/chargers/availability') {
      return url.searchParams.get('from') === '2026-12-01T23:00:00.000Z' && ++tomorrowRequests === 1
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
  if (status === 500) {
    expect(submit).toBeDisabled()
    expect(dialog.getByRole('alert')).toHaveTextContent('Nie udało się sprawdzić dostępności stanowisk.')
    await userEvent.click(dialog.getByRole('button', { name: 'Spróbuj ponownie' }))
  }
  await waitFor(() => expect(submit).toBeEnabled())
  expect(dialog.getByRole('option', { name: '11:00' })).toBeEnabled()
  expect(dialog.getByRole('radio', { name: '3 h' })).toBeChecked()
})

it('otwiera panel z klawiatury i zmienia stanowisko, start i domyślną długość', async () => {
  const withBusySlot = chargers.map((charger) => charger.name !== 'B' ? charger : {
    ...charger, reservations: [{ startsAt: '2026-12-01T15:30Z', endsAt: '2026-12-01T17:00Z', isOwn: false }],
  })
  vi.stubGlobal('fetch', vi.fn(async (url: URL) => {
    if (url.pathname === '/api/chargers/availability') return Response.json({ chargers: withBusySlot })
    if (url.pathname === '/api/forecast') return Response.json({ slots: [] })
    return Response.json({}, { status: 422 })
  }))
  const user = userEvent.setup()
  renderCalendar()
  await screen.findByRole('group', { name: 'Stanowisko B' })
  const opener = screen.getByRole('button', { name: 'Nowa rezerwacja' })
  opener.focus()
  await user.keyboard('{Enter}')

  const dialog = within(screen.getByRole('dialog'))
  await user.click(dialog.getByRole('button', { name: 'Stanowisko B' }))
  await user.selectOptions(dialog.getByLabelText('Początek ładowania'), dialog.getByRole('option', { name: '14:30' }))
  expect(dialog.getByRole('option', { name: '14:30' })).toHaveProperty('selected', true)
  expect(dialog.getByRole('radio', { name: '2 h' })).toBeChecked()
  expect(dialog.getByRole('radio', { name: '3 h' })).toBeDisabled()
  expect(within(screen.getByRole('group', { name: 'Stanowisko B' }))
    .getByText('Wybrany przedział rezerwacji')).toBeInTheDocument()
  await user.click(dialog.getByRole('button', { name: 'Anuluj' }))
  await waitFor(() => expect(opener).toHaveFocus())
})

it('po zalogowaniu gościa wznawia wybór i po zapisie przenosi fokus na komunikat', async () => {
  const save = vi.fn()
  vi.stubGlobal('fetch', vi.fn(async (url: URL, init: RequestInit) => {
    if (url.pathname === '/api/chargers/availability') return Response.json({ chargers })
    if (url.pathname === '/api/forecast') return Response.json({ slots: [] })
    if (url.pathname === '/api/auth/login') {
      return Response.json({ token: 'test', user: { id: 'guest', username: 'kierowca' } })
    }
    if (url.pathname === '/api/reservations') {
      save(JSON.parse(String(init.body)))
      return Response.json({ reservation: {} }, { status: 201 })
    }
    return Response.json({}, { status: 422 })
  }))
  const user = userEvent.setup()
  render(<App />)
  fireEvent.click(await screen.findByRole('group', { name: 'Stanowisko C' }), { clientY: 24 * 9 })
  let dialog = within(screen.getByRole('dialog'))
  await user.click(dialog.getByText('2 h'))
  await user.click(dialog.getByRole('button', { name: 'Zaloguj się i kontynuuj' }))
  const username = screen.getByLabelText('Nazwa użytkownika')
  expect(username).toHaveFocus()
  await user.type(username, 'kierowca')
  await user.type(screen.getByLabelText(/^Hasło$/), 'haslo-testowe')
  await user.click(screen.getAllByRole('button', { name: 'Zaloguj się' }).at(-1)!)
  dialog = within(await screen.findByRole('dialog'))
  expect(dialog.getByRole('button', { name: 'Stanowisko C' })).toHaveAttribute('aria-pressed', 'true')
  expect(dialog.getByRole('option', { name: '13:30' })).toHaveProperty('selected', true)
  expect(dialog.getByRole('radio', { name: '2 h' })).toBeChecked()
  expect(save).not.toHaveBeenCalled()
  const submit = dialog.getByRole('button', { name: 'Zarezerwuj' })
  await waitFor(() => expect(submit).toBeEnabled())
  await user.click(submit)
  expect(save).toHaveBeenCalledExactlyOnceWith({ chargerId: 'C', startsAt: '2026-12-01T12:30:00Z', hours: 2 })
  await waitFor(() => expect(screen.getByText(/Zarezerwowano stanowisko C/)).toHaveFocus())
  localStorage.removeItem('zielone-okno-session')
})

it('oznacza zajęte najczystsze okno i przenosi do panelu stanowisko wybrane z wyniku planowania', async () => {
  const plan = { ...bestWindow, start: '2026-12-01T16:00:00Z', end: '2026-12-01T19:00:00Z', chargerId: 'A', chargerName: 'A' }
  const planHours = vi.fn()
  vi.stubGlobal('matchMedia', () => ({ matches: false }))
  vi.stubGlobal('fetch', vi.fn(async (url: URL) => {
    if (url.pathname === '/api/forecast') return Response.json({ slots: [] })
    if (url.pathname === '/api/chargers/availability') return Response.json({ chargers })
    if (url.pathname === '/api/chargers') {
      const isPlan = url.searchParams.get('from') === plan.start
      return Response.json({ chargers: chargers.map((bay) => ({ ...bay, available: isPlan && ['A', 'C'].includes(bay.id) })) })
    }
    if (url.pathname === '/api/charging-plan') {
      planHours(url.searchParams.get('hours'))
      return Response.json({ plan, reason: null, forecastUntil: null })
    }
    return Response.json({ ...bestWindow, hours: Number(url.searchParams.get('hours')) })
  }))
  const { container } = renderCalendar()
  const user = userEvent.setup()
  await user.click(await screen.findByRole('button', { name: 'Pokaż w kalendarzu' }))
  expect(await screen.findByText(/Najczystsze okno · wszystkie stanowiska/)).toBeInTheDocument()
  expect(container.querySelector('.time-scale .window-time-marker')).toBeInTheDocument()
  await user.click(screen.getByText('5 h'))
  await user.click(screen.getByRole('button', { name: 'Szukaj w wybranym zakresie', expanded: false }))
  const bays = await screen.findByRole('combobox', { name: 'Stanowisko' })
  expect(within(bays).getAllByRole('option').map((option) => option.textContent)).toEqual(['A', 'C'])
  expect(planHours).toHaveBeenLastCalledWith('3')
  await user.selectOptions(bays, 'C')
  await user.click(screen.getByRole('button', { name: 'Zarezerwuj' }))
  const dialog = within(screen.getByRole('dialog'))
  expect(dialog.getByRole('button', { name: 'Stanowisko C' })).toHaveAttribute('aria-pressed', 'true')
  expect(dialog.getByRole('option', { name: '17:00' })).toHaveProperty('selected', true)
  expect(dialog.getByRole('radio', { name: '3 h' })).toBeChecked()
})
