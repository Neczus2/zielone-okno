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
  vi.spyOn(track, 'getBoundingClientRect').mockReturnValue(new DOMRect(0, 100, 75, 12 * 25))
  fireEvent.click(track, { clientY: 100 + 25 * 8 })
  const dialog = screen.getByRole('dialog')
  expect(within(dialog).getByLabelText('Czas ładowania')).toHaveValue('3')
  expect(within(track).getByText('Wybrany przedział rezerwacji')).toBeInTheDocument()
  await userEvent.click(within(dialog).getByRole('button', { name: 'Zamknij panel' }))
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
  fireEvent.click(screen.getByRole('button', { name: /1 grudnia 2026/ }))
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
  expect(dialog.getByLabelText('Czas ładowania')).toHaveValue('3')
})

it('domyślnie pokazuje dzień rekomendacji i zachowuje ręcznie wybraną datę', async () => {
  vi.stubGlobal('fetch', vi.fn(async (url: URL) => {
    if (url.pathname === '/api/chargers/availability' || url.pathname === '/api/chargers') return Response.json({ chargers })
    if (url.pathname === '/api/forecast') return Response.json({ slots: [] })
    return Response.json(bestWindow)
  }))
  renderCalendar()
  expect(await screen.findByRole('button', { name: /2 grudnia 2026/, pressed: true })).toBeInTheDocument()
  await userEvent.click(screen.getByRole('button', { name: /3 grudnia 2026/ }))
  await userEvent.click(screen.getByRole('radio', { name: '2 h' }))
  expect(await screen.findByText('11:00')).toBeInTheDocument()
  expect(screen.getByRole('button', { name: /3 grudnia 2026/, pressed: true })).toBeInTheDocument()
})

it('przenosi fokus na pole rekomendacji także na szerokim ekranie', async () => {
  vi.stubGlobal('matchMedia', () => ({ matches: false }))
  vi.stubGlobal('fetch', vi.fn(async (url: URL) => {
    if (url.pathname === '/api/chargers/availability') return Response.json({ chargers })
    if (url.pathname === '/api/chargers') return Response.json({
      chargers: chargers.map((bay) => ({ ...bay, available: bay.id === 'B' })),
    })
    if (url.pathname === '/api/forecast') return Response.json({ slots: [] })
    return Response.json(bestWindow)
  }))
  renderCalendar()
  const user = userEvent.setup()
  await user.click(await screen.findByRole('button', { name: /3 grudnia 2026/ }))
  await user.click(await screen.findByRole('button', { name: 'Pokaż w kalendarzu' }))

  expect(screen.getByRole('button', { name: /2 grudnia 2026/, pressed: true })).toBeInTheDocument()
  const track = await screen.findByRole('group', { name: 'Stanowisko B' })
  const time = await within(track).findByText('11:00–14:00')
  expect(time.closest('.window-outline')).toHaveFocus()
})

it('otwiera dzień zapisanej rezerwacji i ustawia fokus na jej bloku po pobraniu dostępności', async () => {
  const reservation = { id: 'saved', chargerId: 'B', chargerName: 'B',
    startsAt: '2026-11-30T20:30:00Z', endsAt: '2026-11-30T21:30:00Z', cleanPercentage: null }
  let finishAvailability: (response: Response) => void = () => {}
  const availability = new Promise<Response>((resolve) => { finishAvailability = resolve })
  vi.stubGlobal('fetch', vi.fn(async (url: URL) => {
    if (url.pathname === '/api/chargers/availability') {
      return url.searchParams.get('from') === '2026-11-29T23:00:00.000Z' ? availability : Response.json({ chargers })
    }
    if (url.pathname === '/api/chargers') return Response.json({ chargers })
    if (url.pathname === '/api/forecast') return Response.json({ slots: [] })
    if (url.pathname === '/api/reservations') return Response.json({ reservations: [reservation] })
    return Response.json(bestWindow)
  }))
  localStorage.setItem('zielone-okno-session', JSON.stringify({ token: 'test', user: { id: 'tester', username: 'kierowca' } }))
  render(<App />)
  localStorage.removeItem('zielone-okno-session')
  const user = userEvent.setup()
  await user.click(within(screen.getByRole('navigation')).getByRole('button', { name: 'Moje rezerwacje' }))
  await user.click(await screen.findByRole('button', { name: 'Pokaż w kalendarzu' }))

  expect(await screen.findByRole('button', { name: /30 listopada 2026/, pressed: true })).toBeInTheDocument()
  await act(() => finishAvailability(Response.json({ chargers: chargers.map((bay) => bay.id === 'B'
    ? { ...bay, reservations: [{ startsAt: reservation.startsAt, endsAt: reservation.endsAt, isOwn: true }] }
    : bay) })))
  const track = await screen.findByRole('group', { name: 'Stanowisko B' })
  const time = within(track).getByText('21:30–22:30')
  expect(time.closest('.reservation')).toHaveFocus()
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
  expect(dialog.getByLabelText('Czas ładowania')).toHaveValue('2')
  expect(dialog.getByRole('option', { name: /^3 h · Stanowisko zajęte/ })).toBeDisabled()
  expect(within(screen.getByRole('group', { name: 'Stanowisko B' }))
    .getByText('Wybrany przedział rezerwacji')).toBeInTheDocument()
  await user.keyboard('{Escape}')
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
  const track = await screen.findByRole('group', { name: 'Stanowisko C' })
  vi.spyOn(track, 'getBoundingClientRect').mockReturnValue(new DOMRect(0, 100, 160, 12 * 26))
  fireEvent.click(track, { clientY: 100 + 26 * 9 })
  let dialog = within(screen.getByRole('dialog'))
  await user.selectOptions(dialog.getByLabelText('Czas ładowania'), '2')
  await user.click(dialog.getByRole('button', { name: 'Zaloguj się i kontynuuj' }))
  const username = screen.getByLabelText('Nazwa użytkownika')
  expect(username).toHaveFocus()
  await user.type(username, 'kierowca')
  await user.type(screen.getByLabelText(/^Hasło$/), 'haslo-testowe')
  await user.click(screen.getAllByRole('button', { name: 'Zaloguj się' }).at(-1)!)
  dialog = within(await screen.findByRole('dialog'))
  expect(dialog.getByRole('button', { name: 'Stanowisko C' })).toHaveAttribute('aria-pressed', 'true')
  expect(dialog.getByRole('option', { name: '13:30' })).toHaveProperty('selected', true)
  expect(dialog.getByLabelText('Czas ładowania')).toHaveValue('2')
  expect(save).not.toHaveBeenCalled()
  const submit = dialog.getByRole('button', { name: 'Zarezerwuj' })
  await waitFor(() => expect(submit).toBeEnabled())
  await user.click(submit)
  expect(save).toHaveBeenCalledExactlyOnceWith({ chargerId: 'C', startsAt: '2026-12-01T12:30:00Z', hours: 2 })
  await waitFor(() => expect(screen.getByText(/Zarezerwowano stanowisko C/)).toHaveFocus())
  localStorage.removeItem('zielone-okno-session')
})

it('oznacza zajęte okno i otwiera formularz z wolnym terminem w dniu rekomendacji', async () => {
  const occupied = { startsAt: bestWindow.start, endsAt: bestWindow.end, isOwn: false }
  vi.stubGlobal('matchMedia', () => ({ matches: false }))
  vi.stubGlobal('fetch', vi.fn(async (url: URL) => {
    if (url.pathname === '/api/forecast') return Response.json({ slots: [] })
    if (url.pathname === '/api/chargers/availability') return Response.json({
      chargers: chargers.map((bay) => ({ ...bay, reservations: [occupied] })),
    })
    if (url.pathname === '/api/chargers') {
      return Response.json({ chargers: chargers.map((bay) => ({ ...bay, available: false })) })
    }
    return Response.json({ ...bestWindow, hours: Number(url.searchParams.get('hours')) })
  }))
  const { container } = renderCalendar()
  const user = userEvent.setup()
  await user.click(await screen.findByRole('button', { name: 'Pokaż w kalendarzu' }))
  expect(await screen.findByText(/Najczystsze okno · wszystkie stanowiska/)).toBeInTheDocument()
  expect(container.querySelector('.time-scale .window-time-marker')).toBeInTheDocument()
  expect(container.querySelector('.calendar-scroll')).toHaveFocus()
  expect(screen.queryByRole('button', { name: 'Szukaj w wybranym zakresie' })).not.toBeInTheDocument()
  await user.click(screen.getByRole('button', { name: /1 grudnia 2026/ }))
  const opener = screen.getByRole('button', { name: 'Wybierz inny termin' })
  await user.click(opener)
  const dialog = within(screen.getByRole('dialog'))
  expect(dialog.getByLabelText('Data')).toHaveValue('2026-12-02')
  expect(await dialog.findByRole('button', { name: 'Stanowisko A' })).toHaveAttribute('aria-pressed', 'true')
  expect(dialog.getByRole('option', { name: '08:00' })).toHaveProperty('selected', true)
  expect(dialog.getByLabelText('Czas ładowania')).toHaveValue('3')
  await user.click(dialog.getByRole('button', { name: 'Zamknij panel' }))
  await waitFor(() => expect(opener).toHaveFocus())
})

it('po zmianie daty sprawdza nowy dzień, aktualizuje wybór i zapisuje właściwy termin', async () => {
  let finishAvailability: (response: Response) => void = () => {}
  const tomorrow = new Promise<Response>((resolve) => { finishAvailability = resolve })
  const save = vi.fn()
  vi.stubGlobal('fetch', vi.fn(async (url: URL, init: RequestInit) => {
    if (url.pathname === '/api/chargers/availability') {
      return url.searchParams.get('from') === '2026-12-01T23:00:00.000Z' ? tomorrow : Response.json({ chargers })
    }
    if (url.pathname === '/api/forecast') return Response.json({ slots: [] })
    if (url.pathname === '/api/reservations') {
      save(JSON.parse(String(init.body)))
      return Response.json({ reservation: {} }, { status: 201 })
    }
    return Response.json({}, { status: 422 })
  }))
  const user = userEvent.setup()
  renderCalendar()
  await screen.findByRole('group', { name: 'Stanowisko A' })
  await user.click(screen.getByRole('button', { name: 'Nowa rezerwacja' }))
  const dialog = within(screen.getByRole('dialog'))
  const date = dialog.getByLabelText('Data')
  const submit = dialog.getByRole('button', { name: 'Zarezerwuj' })
  expect(date).toHaveAttribute('min', '2026-12-01')
  fireEvent.change(date, { target: { value: '2026-11-30' } })
  expect(date).toHaveValue('2026-12-01')
  fireEvent.change(date, { target: { value: '2026-12-02' } })
  expect(screen.getByRole('button', { name: /2 grudnia 2026/, pressed: true })).toBeInTheDocument()
  expect(submit).toBeDisabled()
  expect(screen.queryByText('Wybrany przedział rezerwacji')).not.toBeInTheDocument()

  await act(() => finishAvailability(Response.json({
    chargers: chargers.map((bay) => ({ ...bay, reservations: bay.id === 'A' || bay.id === 'B' ? [{
      startsAt: bay.id === 'A' ? '2026-12-01T23:00:00Z' : '2026-12-02T07:00:00Z',
      endsAt: bay.id === 'A' ? '2026-12-02T23:00:00Z' : '2026-12-02T08:30:00Z', isOwn: false,
    }] : [] })),
  })))
  expect(dialog.getByRole('button', { name: 'Stanowisko C' })).toHaveAttribute('aria-pressed', 'true')
  expect(dialog.getByRole('option', { name: '08:00' })).toHaveProperty('selected', true)
  await user.click(dialog.getByRole('button', { name: 'Stanowisko B' }))
  expect(dialog.getByRole('option', { name: '09:30' })).toHaveProperty('selected', true)
  await user.selectOptions(dialog.getByLabelText('Początek ładowania'), dialog.getByRole('option', { name: '10:30' }))
  expect(within(screen.getByRole('group', { name: 'Stanowisko B' })).getByText('Wybrany przedział rezerwacji')).toBeInTheDocument()
  await user.click(submit)
  expect(save).toHaveBeenCalledExactlyOnceWith({ chargerId: 'B', startsAt: '2026-12-02T09:30:00Z', hours: 3 })
  await waitFor(() => expect(screen.getByText(/Zarezerwowano stanowisko B/)).toHaveFocus())
})
