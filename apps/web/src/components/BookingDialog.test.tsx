import { act, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { expect, it, vi } from 'vitest'
import { BookingDialog } from './BookingDialog'

const booking = { chargerId: 'stacja-a', chargerName: 'A', startsAt: '2026-12-02T11:00:00+01:00', hours: 2 }

function open(startsAt = booking.startsAt, reservations = [] as import('../api/types').Reservation[]) {
  const callbacks = { onClose: vi.fn(), onSuccess: vi.fn(), onConflict: vi.fn(), onChooseAnother: vi.fn(), onExpired: vi.fn() }
  render(<BookingDialog booking={{ ...booking, startsAt }} token="token-testowy" reservations={reservations} {...callbacks} />)
  return callbacks
}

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
  if (minute === '30') await userEvent.selectOptions(screen.getByLabelText('Początek ładowania'), '30')
  await userEvent.click(screen.getByRole('button', { name: 'Zarezerwuj' }))
  expect(fetcher).toHaveBeenCalledOnce()
  expect(onSuccess).toHaveBeenCalledWith(`2026-12-02T${utcTime}:00Z`, `2026-12-02T12:${minute}:00Z`)
})

it('przy konflikcie odświeża dostępność i zostawia dialog otwarty', async () => {
  vi.stubGlobal('fetch', vi.fn(async () => Response.json({}, { status: 409 })))
  const { onConflict, onChooseAnother } = open()
  await userEvent.click(screen.getByRole('button', { name: 'Zarezerwuj' }))
  expect(await screen.findByRole('alert')).toHaveTextContent('Ten termin jest już zajęty. Wybierz inny.')
  expect(onConflict).toHaveBeenCalledOnce()
  expect(screen.getByRole('dialog')).toHaveAttribute('open')
  await userEvent.click(screen.getByRole('button', { name: 'Wybierz inny termin' }))
  expect(onChooseAnother).toHaveBeenCalledWith('2026-12-02T10:00:00.000Z')
})

it('po 409 blokuje odrzuconą minutę i pozwala zarezerwować drugą', async () => {
  const fetcher = vi.fn()
    .mockResolvedValueOnce(Response.json({}, { status: 409 }))
    .mockResolvedValueOnce(Response.json({ reservation: {} }, { status: 201 }))
  vi.stubGlobal('fetch', fetcher)
  const { onSuccess } = open()
  const submit = screen.getByRole('button', { name: 'Zarezerwuj' })
  await userEvent.click(submit)
  expect(await screen.findByRole('alert')).toBeInTheDocument()
  expect(submit).toBeDisabled()
  expect(screen.getByRole('option', { name: '11:00' })).toBeDisabled()
  await userEvent.click(submit)
  expect(fetcher).toHaveBeenCalledOnce()

  await userEvent.selectOptions(screen.getByLabelText('Początek ładowania'), '30')
  expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  await userEvent.click(submit)
  expect(onSuccess).toHaveBeenCalledWith('2026-12-02T10:30:00Z', '2026-12-02T12:30:00Z')
})

it('zgłasza wygaśnięcie sesji z użytym tokenem', async () => {
  vi.stubGlobal('fetch', vi.fn(async () => Response.json({}, { status: 401 })))
  const { onExpired } = open()
  await userEvent.click(screen.getByRole('button', { name: 'Zarezerwuj' }))
  expect(onExpired).toHaveBeenCalledExactlyOnceWith('token-testowy')
})

it('wyłącza start, gdy koniec przedziału wchodzi na inną rezerwację', () => {
  open(booking.startsAt, [{ startsAt: '2026-12-02T12:00:00Z', endsAt: '2026-12-02T13:00:00Z', isOwn: false }])
  expect(screen.getByRole('option', { name: '11:00' })).toBeEnabled()
  expect(screen.getByRole('option', { name: '11:30' })).toBeDisabled()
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
  open('2026-11-30T11:00:00+01:00')
  const button = screen.getByRole('button', { name: 'Zarezerwuj' })
  expect(button).toBeDisabled()
  await userEvent.click(button)
  expect(fetcher).not.toHaveBeenCalled()
})
