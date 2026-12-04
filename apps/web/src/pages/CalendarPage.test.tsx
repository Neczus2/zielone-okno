import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useState } from 'react'
import { expect, it, vi } from 'vitest'
import type { Booking } from '../api/types'
import { CalendarPage } from './CalendarPage'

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
