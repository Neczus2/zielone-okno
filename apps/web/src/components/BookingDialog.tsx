import { useLanguage, type TextKey } from '../i18n/language'
import { useEffect, useRef, useState, type FormEvent } from 'react'
import { DateTime } from 'luxon'
import { ApiError, createReservation } from '../api/client'
import { overlapsReservation } from '../calendar/bookingSlots'
import type { Booking, Reservation } from '../api/types'

type Props = {
  booking: Booking
  token: string
  onClose: () => void
  onSuccess: (startsAt: string, endsAt: string) => void
  onConflict: () => void
  onChooseAnother?: (startsAt: string) => void
  reservations?: Reservation[]
  availabilityLoading?: boolean
  onExpired: (token: string) => void
}

export function BookingDialog({ booking, token, onClose, onSuccess, onConflict, onChooseAnother, reservations, availabilityLoading, onExpired }: Props) {
  const { t, locale, errorText } = useLanguage()
  const dialog = useRef<HTMLDialogElement>(null)
  const initialStart = DateTime.fromISO(booking.startsAt).setLocale(locale)
  const [minute, setMinute] = useState(initialStart.minute)
  const [rejectedMinutes, setRejectedMinutes] = useState<number[]>([])
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState<Error | TextKey>()
  const start = initialStart.set({ minute })
  const end = start.plus({ hours: booking.hours })
  const blocked = (time: DateTime) => rejectedMinutes.includes(time.minute) || time.toMillis() < Date.now()
    || overlapsReservation(time, booking.hours, reservations ?? [])
  const endLabel = end.toFormat(start.hasSame(end, 'day') ? 'HH:mm' : 'ccc, d MMM, HH:mm')

  useEffect(() => {
    const element = dialog.current
    element?.showModal()
    return () => element?.close()
  }, [])

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (submitting || availabilityLoading) return
    const startsAt = start.toUTC().toISO({ suppressMilliseconds: true })
    const endsAt = end.toUTC().toISO({ suppressMilliseconds: true })
    if (!startsAt || !endsAt || start.toMillis() < Date.now()) {
      setError('bookingPast')
      return
    }

    if (blocked(start)) return

    setSubmitting(true)
    setError(undefined)
    try {
      await createReservation(token, { chargerId: booking.chargerId, startsAt, hours: booking.hours })
      onSuccess(startsAt, endsAt)
    } catch (error) {
      if (error instanceof ApiError && error.status === 401) {
        onExpired(token)
      } else if (error instanceof ApiError && error.status === 409) {
        setRejectedMinutes((previous) => [...previous, minute])
        setError('bookingConflict')
        onConflict()
      } else {
        setError(error instanceof Error ? error : 'bookingFailure')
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
        <h2 id="booking-title">{t('bookingTitle')}</h2>
        <p><strong>{t('charger', { name: booking.chargerName })}</strong> · {start.toFormat('cccc, d MMMM yyyy')}</p>
        <label>{t('bookingStart')}
          <select value={minute} disabled={submitting} onChange={(event) => {
            setMinute(Number(event.target.value))
            if (error === 'bookingConflict') setError(undefined)
          }}>
            {[0, 30].map((value) => (
              <option key={value} value={value}
                disabled={blocked(initialStart.set({ minute: value }))}>
                {initialStart.set({ minute: value }).toFormat('HH:mm')}
              </option>
            ))}
          </select>
        </label>
        <p>{t('bookingEnd', { time: endLabel })} · {booking.hours} h</p>
        <p className="muted">{t('localTime', { zone: start.zoneName ?? '' })}</p>
        {availabilityLoading && <p role="status">{t('availabilityLoading')}</p>}
        {error && <p className="error-text" role="alert">{typeof error === 'string' ? t(error) : errorText(error, 'bookingFailure')}</p>}
        <div className="action-group">
          <button type="button" onClick={onClose} disabled={submitting}>{t('cancel')}</button>
          {error === 'bookingConflict' && onChooseAnother && <button type="button"
            onClick={() => onChooseAnother(start.toJSDate().toISOString())}>{t('chooseAnotherSlot')}</button>}
          <button className="primary-button" disabled={submitting || availabilityLoading || blocked(start)}>
            {submitting ? t('bookPending') : t('book')}
          </button>
        </div>
      </form>
    </dialog>
  )
}
