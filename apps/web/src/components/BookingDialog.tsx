import { useEffect, useRef, useState, type FormEvent } from 'react'
import { DateTime } from 'luxon'
import { ApiError, createReservation } from '../api/client'
import type { Booking } from '../api/types'

type Props = {
  booking: Booking
  token: string
  onClose: () => void
  onSuccess: (message: string) => void
  onConflict: () => void
  onExpired: (token: string) => void
}

export function BookingDialog({ booking, token, onClose, onSuccess, onConflict, onExpired }: Props) {
  const dialog = useRef<HTMLDialogElement>(null)
  const initialStart = DateTime.fromISO(booking.startsAt).setLocale('pl')
  const [minute, setMinute] = useState(initialStart.minute)
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState('')
  const start = initialStart.set({ minute })
  const end = start.plus({ hours: booking.hours })
  const isPast = start.toMillis() < Date.now()
  const endLabel = end.toFormat(start.hasSame(end, 'day') ? 'HH:mm' : 'ccc, d MMM, HH:mm')

  useEffect(() => {
    const element = dialog.current
    element?.showModal()
    return () => element?.close()
  }, [])

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (submitting) return
    const startsAt = start.toUTC().toISO({ suppressMilliseconds: true })
    if (!startsAt || start.toMillis() < Date.now()) {
      setError('Początek rezerwacji nie może być w przeszłości.')
      return
    }

    setSubmitting(true)
    setError('')
    try {
      await createReservation(token, { chargerId: booking.chargerId, startsAt, hours: booking.hours })
      onSuccess(`Zarezerwowano stanowisko ${booking.chargerName}: ${start.toFormat('ccc, d MMM, HH:mm')}-${endLabel}.`)
    } catch (error) {
      if (error instanceof ApiError && error.status === 401) {
        onExpired(token)
      } else if (error instanceof ApiError && error.status === 409) {
        setError('Ten termin jest już zajęty. Wybierz inny.')
        onConflict()
      } else {
        setError(error instanceof Error ? error.message : 'Nie udało się zarezerwować terminu.')
      }
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <dialog ref={dialog} className="booking-dialog" aria-labelledby="booking-title"
      onCancel={(event) => {
        event.preventDefault()
        if (!submitting) onClose()
      }}>
      <form className="account-form" onSubmit={submit}>
        <h2 id="booking-title">Potwierdź rezerwację</h2>
        <p><strong>Stanowisko {booking.chargerName}</strong> · {start.toFormat('cccc, d MMMM yyyy')}</p>
        <label>Początek ładowania
          <select value={minute} disabled={submitting} onChange={(event) => setMinute(Number(event.target.value))}>
            {[0, 30].map((value) => (
              <option key={value} value={value}
                disabled={initialStart.set({ minute: value }).toMillis() < Date.now()}>
                {initialStart.set({ minute: value }).toFormat('HH:mm')}
              </option>
            ))}
          </select>
        </label>
        <p>Koniec {endLabel} · {booking.hours} h</p>
        <p className="muted">Czas lokalny ({start.zoneName})</p>
        {error && <p className="error-text" role="alert">{error}</p>}
        <div className="action-group">
          <button type="button" onClick={onClose} disabled={submitting}>Anuluj</button>
          <button className="primary-button" disabled={submitting || isPast}>
            {submitting ? 'Rezerwowanie…' : 'Zarezerwuj'}
          </button>
        </div>
      </form>
    </dialog>
  )
}
