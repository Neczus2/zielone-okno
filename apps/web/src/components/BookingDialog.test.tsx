import { act, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { DateTime } from 'luxon'
import { useState } from 'react'
import { expect, it, vi } from 'vitest'
import { getDaySlots } from '../calendar/segments'
import { BookingDialog } from './BookingDialog'

const booking = { chargerId: 'stacja-a', chargerName: 'A', startsAt: '2026-12-02T11:00:00+01:00', hours: 2 }
const day = DateTime.fromISO('2026-12-02')
const starts = getDaySlots(day)
const bay = { id: 'stacja-a', name: 'A', location: 'London', reservations: [] }

function open(overrides: Partial<React.ComponentProps<typeof BookingDialog>> = {}) {
  const callbacks = { onClose: vi.fn(), onSuccess: vi.fn(), onConflict: vi.fn(), onExpired: vi.fn(), onLogin: vi.fn(), onDateChange: vi.fn() }
  function Panel() {
    const [selection, setSelection] = useState(overrides.booking ?? booking)
    return <BookingDialog day={day} starts={starts} chargers={[bay]} forecast={[]} token="token-testowy"
      availabilityLoading={false} retryAvailability={vi.fn()} {...callbacks} {...overrides}
      booking={selection} preferredHours={selection.hours} onChange={(next) => setSelection(next)} />
  }
  render(<Panel />)
  return callbacks
}

it('otwiera panel w układzie strony, a po zwężeniu ekranu przełącza go na modal bez utraty wyboru', async () => {
  const narrow = Object.assign(new EventTarget(), { matches: false })
  vi.stubGlobal('matchMedia', () => narrow)
  const inline = vi.spyOn(HTMLDialogElement.prototype, 'show')
  const modal = vi.spyOn(HTMLDialogElement.prototype, 'showModal')
  try {
    open()
    expect(inline).toHaveBeenCalledOnce()
    expect(modal).not.toHaveBeenCalled()
    const duration = screen.getByLabelText('Czas ładowania')
    await userEvent.selectOptions(duration, '4')
    duration.focus()
    act(() => {
      narrow.matches = true
      narrow.dispatchEvent(new Event('change'))
    })
    expect(modal).toHaveBeenCalledOnce()
    expect(screen.getByLabelText('Czas ładowania')).toHaveValue('4')
    expect(duration).toHaveFocus()
  } finally {
    inline.mockRestore()
    modal.mockRestore()
  }
})

it.each([['00', '10:00'], ['30', '10:30']])('wysyła start :%s w UTC i zgłasza sukces', async (minute, utcTime) => {
  const fetcher = vi.fn(async (_url: URL, init: RequestInit) => {
    expect(init.method).toBe('POST')
    expect(JSON.parse(String(init.body))).toEqual({
      chargerId: booking.chargerId, startsAt: `2026-12-02T${utcTime}:00Z`, hours: 2,
    })
    return Response.json({ reservation: {} }, { status: 201 })
  })
  vi.stubGlobal('fetch', fetcher)
  const { onSuccess } = open()
  if (minute === '30') {
    await userEvent.selectOptions(screen.getByLabelText('Początek ładowania'), screen.getByRole('option', { name: '11:30' }))
  }
  await userEvent.click(screen.getByRole('button', { name: 'Zarezerwuj' }))
  expect(fetcher).toHaveBeenCalledOnce()
  expect(onSuccess).toHaveBeenCalledWith(
    { ...booking, startsAt: `2026-12-02T${utcTime}:00Z` }, `2026-12-02T12:${minute}:00Z`,
  )
})

it('po 409 zachowuje wybór i pozwala zmienić samą długość', async () => {
  const fetcher = vi.fn()
    .mockResolvedValueOnce(Response.json({}, { status: 409 }))
    .mockResolvedValueOnce(Response.json({ reservation: {} }, { status: 201 }))
  vi.stubGlobal('fetch', fetcher)
  const { onSuccess, onConflict } = open()
  const submit = screen.getByRole('button', { name: 'Zarezerwuj' })
  await userEvent.click(submit)
  expect(await screen.findByRole('alert')).toHaveTextContent('Ten termin jest już zajęty.')
  expect(onConflict).toHaveBeenCalledOnce()
  expect(screen.getByRole('dialog')).toHaveAttribute('open')
  expect(screen.getByRole('button', { name: 'Stanowisko A' })).toHaveAttribute('aria-pressed', 'true')
  expect(screen.getByRole('option', { name: '11:00' })).toHaveProperty('selected', true)
  const duration = screen.getByLabelText('Czas ładowania')
  expect(duration).toHaveValue('2')
  expect(screen.getByRole('option', { name: /^2 h · Ten termin jest już zajęty/ })).toBeDisabled()
  expect(submit).toBeDisabled()

  await userEvent.selectOptions(duration, '1')
  expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  await userEvent.click(submit)
  expect(onSuccess).toHaveBeenCalledWith(
    { ...booking, startsAt: '2026-12-02T10:00:00Z', hours: 1 }, '2026-12-02T11:00:00Z',
  )
})

it('zgłasza wygaśnięcie sesji z użytym tokenem', async () => {
  vi.stubGlobal('fetch', vi.fn(async () => Response.json({}, { status: 401 })))
  const { onExpired } = open()
  await userEvent.click(screen.getByRole('button', { name: 'Zarezerwuj' }))
  expect(onExpired).toHaveBeenCalledExactlyOnceWith('token-testowy')
})

it('wyjaśnia wyłączone stanowisko, start i długość', () => {
  vi.setSystemTime(new Date('2026-12-02T10:00:00Z'))
  open({ chargers: [
    { ...bay, reservations: [{ startsAt: '2026-12-02T12:00Z', endsAt: '2026-12-02T13:00Z', isOwn: false }] },
    { id: 'b', name: 'B', location: 'London', reservations: [
      { startsAt: '2026-12-01T23:00Z', endsAt: '2026-12-03T02:00Z', isOwn: false },
    ] },
  ] })
  expect(screen.getByRole('button', { name: 'Stanowisko B' })).toBeDisabled()
  expect(screen.getByRole('button', { name: 'Stanowisko B' })).toHaveAccessibleDescription(/Brak wolnej godziny/)
  expect(screen.getByRole('option', { name: '11:30' })).toBeEnabled()
  expect(screen.getByRole('option', { name: '10:30 · Minęła' })).toBeDisabled()
  expect(screen.getByRole('option', { name: '12:30 · Brak 1 h' })).toBeDisabled()
  expect(screen.getByRole('option', { name: '2 h' })).toBeEnabled()
  expect(screen.getByRole('option', { name: /^3 h · Stanowisko zajęte/ })).toBeDisabled()
})

it('blokuje kolejne wysłanie podczas zapisu', async () => {
  let finish: (value: Response) => void = () => {}
  const fetcher = vi.fn(() => new Promise<Response>((resolve) => { finish = resolve }))
  vi.stubGlobal('fetch', fetcher)
  const { onSuccess } = open()
  const button = screen.getByRole('button', { name: 'Zarezerwuj' })
  await userEvent.click(button)
  expect(button).toBeDisabled()
  await userEvent.click(button)
  expect(fetcher).toHaveBeenCalledOnce()
  await act(() => finish(Response.json({ reservation: {} }, { status: 201 })))
  await waitFor(() => expect(onSuccess).toHaveBeenCalledOnce())
})

it('blokuje wysłanie terminu z przeszłości', async () => {
  const fetcher = vi.fn()
  vi.stubGlobal('fetch', fetcher)
  open({ booking: { ...booking, startsAt: '2026-11-30T11:00:00+01:00' } })
  const button = screen.getByRole('button', { name: 'Zarezerwuj' })
  expect(button).toBeDisabled()
  expect(button).toHaveAccessibleDescription(/w przeszłości/)
  await userEvent.click(button)
  expect(fetcher).not.toHaveBeenCalled()
})

it('pokazuje średnią i koniec przez północ tylko z kompletną prognozą dla wybranej długości', async () => {
  const first = DateTime.fromISO('2026-12-02T23:30:00+01:00')
  const forecast = [60, 80].map((cleanPercentage, index) => ({
    start: first.plus({ minutes: index * 30 }).toUTC().toISO()!,
    end: first.plus({ minutes: (index + 1) * 30 }).toUTC().toISO()!,
    cleanPercentage,
  }))
  open({ booking: { ...booking, startsAt: first.toISO()!, hours: 1 }, forecast })
  expect(screen.getByText(/Koniec.*00:30/)).toBeInTheDocument()
  expect(screen.getByText(/70\s?% czystej energii/)).toBeInTheDocument()
  await userEvent.selectOptions(screen.getByLabelText('Czas ładowania'), '2')
  expect(screen.getByText('Brak pełnej prognozy.')).toBeInTheDocument()
  expect(screen.getByRole('button', { name: 'Zarezerwuj' })).toBeEnabled()
})

it('rezerwuje czystszą alternatywę i nie podpowiada powrotu do gorszego terminu', async () => {
  const first = DateTime.fromISO(booking.startsAt)
  const forecast = Array.from({ length: 8 }, (_, index) => ({
    start: first.plus({ minutes: index * 30 }).toUTC().toISO()!,
    end: first.plus({ minutes: (index + 1) * 30 }).toUTC().toISO()!,
    cleanPercentage: index < 4 ? 39.3 : 40.1,
  }))
  const fetcher = vi.fn(async (url: URL, init: RequestInit) => {
    if (init.method === 'POST') return Response.json({ reservation: {} }, { status: 201 })
    const later = url.searchParams.get('excludeStart') === '2026-12-02T10:00:00Z'
    return Response.json({ plan: { chargerId: bay.id, chargerName: bay.name,
      start: forecast[later ? 4 : 0].start, end: forecast[later ? 7 : 3].end,
      cleanPercentage: later ? 40.1 : 39.3,
    }, reason: null, forecastUntil: forecast[7].end })
  })
  vi.stubGlobal('fetch', fetcher)
  const { onSuccess } = open({ forecast })
  const user = userEvent.setup()
  const compare = screen.getByRole('button', { name: 'Znajdź czystszy termin' })
  await user.click(compare)
  expect(await screen.findByText('+0,8 pkt proc.')).toBeInTheDocument()
  expect(screen.getByText('2 gru 2026, 11:00–13:00')).toBeInTheDocument()
  expect(screen.getByText('2 gru 2026, 13:00–15:00')).toBeInTheDocument()
  await user.click(screen.getByRole('button', { name: 'Zarezerwuj alternatywny termin' }))
  expect(compare).toHaveAttribute('aria-expanded', 'false')
  await waitFor(() => expect(onSuccess).toHaveBeenCalledWith({
    ...booking, startsAt: '2026-12-02T12:00:00Z', comparisonStartsAt: '2026-12-02T10:00:00Z',
  }, '2026-12-02T14:00:00Z'))
  const submitted = fetcher.mock.calls.find(([, init]) => init.method === 'POST')
  expect(JSON.parse(String(submitted?.[1].body))).toEqual({
    chargerId: bay.id, startsAt: '2026-12-02T12:00:00Z', hours: 2, comparisonStartsAt: '2026-12-02T10:00:00Z',
  })

  await user.click(compare)
  expect(await screen.findByText('Brak czystszego wolnego terminu w tym dniu.')).toBeInTheDocument()
  expect(screen.queryByRole('button', { name: 'Zarezerwuj alternatywny termin' })).not.toBeInTheDocument()
  expect(screen.getByRole('option', { name: '13:00' })).toHaveProperty('selected', true)
  expect(fetcher).toHaveBeenCalledTimes(3)
})

it.each([true, false])('pokazuje datę końca przez północ i zapisuje właściwy wybór (sesja: %s)', async (signedIn) => {
  const startsAt = '2026-12-02T22:00:00Z'
  const alternativeStart = '2026-12-02T02:30:00Z'
  const forecast = Array.from({ length: 4 }, (_, index) => {
    const time = DateTime.fromISO(startsAt).toUTC().plus({ minutes: index * 30 })
    return { start: time.toISO()!, end: time.plus({ minutes: 30 }).toISO()!, cleanPercentage: 45 }
  })
  const fetcher = vi.fn(async (_url: URL, init: RequestInit) => init.method === 'POST'
    ? Response.json({ reservation: {} }, { status: 201 })
    : Response.json({ plan: { chargerId: bay.id, chargerName: bay.name,
      start: alternativeStart, end: '2026-12-02T04:30:00Z', cleanPercentage: 51.1,
    }, reason: null, forecastUntil: '2026-12-02T23:00:00Z' }))
  vi.stubGlobal('fetch', fetcher)
  const { onLogin, onSuccess } = open({ booking: { ...booking, startsAt }, forecast, token: signedIn ? 'test' : undefined })
  const user = userEvent.setup()
  await user.click(screen.getByRole('button', { name: 'Znajdź czystszy termin' }))
  expect(await screen.findByText('2 gru 2026, 23:00–3 gru 2026, 01:00')).toBeInTheDocument()
  expect(screen.getByText('2 gru 2026, 03:30–05:30')).toBeInTheDocument()
  expect(screen.queryByRole('button', { name: 'Zarezerwuj' })).not.toBeInTheDocument()

  if (signedIn) {
    await user.click(screen.getByRole('button', { name: 'Zarezerwuj swój termin' }))
    expect(onSuccess).toHaveBeenCalledWith({ ...booking, startsAt }, '2026-12-03T00:00:00Z')
    const submitted = fetcher.mock.calls.find(([, init]) => init.method === 'POST')
    expect(JSON.parse(String(submitted?.[1].body))).toEqual({ chargerId: bay.id, startsAt, hours: 2 })
  } else {
    await user.click(screen.getByRole('button', { name: 'Zarezerwuj alternatywny termin' }))
    expect(onLogin).toHaveBeenCalledExactlyOnceWith({ ...booking, startsAt: alternativeStart, comparisonStartsAt: startsAt })
    expect(fetcher).toHaveBeenCalledOnce()
  }
})

it('traktuje udziały wyświetlane z tą samą wartością jako remis', async () => {
  const first = DateTime.fromISO(booking.startsAt)
  const forecast = Array.from({ length: 4 }, (_, index) => ({
    start: first.plus({ minutes: index * 30 }).toUTC().toISO()!,
    end: first.plus({ minutes: (index + 1) * 30 }).toUTC().toISO()!,
    cleanPercentage: 39.3,
  }))
  vi.stubGlobal('fetch', vi.fn(async () => Response.json({ plan: { chargerId: bay.id, chargerName: bay.name,
    start: '2026-12-02T12:00:00Z', end: '2026-12-02T14:00:00Z', cleanPercentage: 39.34,
  }, reason: null, forecastUntil: '2026-12-02T14:00:00Z' })))
  open({ forecast })
  await userEvent.click(screen.getByRole('button', { name: 'Znajdź czystszy termin' }))
  expect(await screen.findByText('Brak czystszego wolnego terminu w tym dniu.')).toBeInTheDocument()
  expect(screen.queryByRole('button', { name: 'Zarezerwuj alternatywny termin' })).not.toBeInTheDocument()
})
