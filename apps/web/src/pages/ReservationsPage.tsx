import { useLanguage, type TextKey } from '../i18n/language'
import { useCallback, useEffect, useState } from 'react'
import { DateTime } from 'luxon'
import { ApiError, deleteReservation, getReservations } from '../api/client'
import { buildIcs } from '../calendar/ics'
import { useRequest } from '../hooks/useRequest'

type Props = {
  token?: string
  onLogin: () => void
  onCalendar: () => void
  onExpired: (token: string) => void
}

export function ReservationsPage({ token, onLogin, onCalendar, onExpired }: Props) {
  const { t, language, locale, errorText } = useLanguage()
  const [confirmId, setConfirmId] = useState<string>()
  const [submitting, setSubmitting] = useState(false)
  const [notice, setNotice] = useState<TextKey>()
  const [error, setError] = useState<Error | TextKey>()
  const load = useCallback((signal: AbortSignal) => getReservations(token!, signal), [token])
  const reservations = useRequest(token ? load : null)
  const now = Date.now()
  const list = reservations.data?.reservations ?? []
  const upcoming = list.filter((reservation) => Date.parse(reservation.endsAt) > now)

  function downloadCalendar() {
    const active = upcoming.filter((reservation) => Date.parse(reservation.endsAt) > Date.now())
    if (!active.length) return
    const file = new Blob([buildIcs(active, new Date(), language)], { type: 'text/calendar;charset=utf-8' })
    const url = URL.createObjectURL(file)
    const link = document.createElement('a')
    link.href = url
    link.download = t('icsFilename')
    link.click()
    setTimeout(() => URL.revokeObjectURL(url), 0)
  }

  useEffect(() => {
    if (token && reservations.error instanceof ApiError && reservations.error.status === 401) onExpired(token)
  }, [reservations.error, token, onExpired])

  async function cancel(id: string) {
    if (!token || submitting) return
    setSubmitting(true)
    setNotice(undefined)
    setError(undefined)
    try {
      await deleteReservation(token, id)
      setNotice('bookingCancelled')
      setConfirmId(undefined)
      reservations.retry()
    } catch (error) {
      if (error instanceof ApiError && error.status === 401) {
        onExpired(token)
      } else if (error instanceof ApiError && error.status === 404) {
        setNotice('bookingGone')
        setConfirmId(undefined)
        reservations.retry()
      } else {
        setError(error instanceof Error ? error : 'cancelError')
      }
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <main className="shell content-page">
      <h1>{t('myReservations')}</h1>
      {!token && (
        <div className="feedback">
          <p>{t('signInToSeeBookings')}</p>
          <button type="button" onClick={onLogin}>{t('signIn')}</button>
        </div>
      )}
      {notice && <p className="status-note" role="status">{t(notice)}</p>}
      {error && <p className="error-text" role="alert">{typeof error === 'string' ? t(error) : errorText(error, 'cancelError')}</p>}
      {reservations.loading && <p role="status">{t('bookingsLoading')}</p>}
      {reservations.error && (
        <div className="feedback">
          <p className="error-text" role="alert">{errorText(reservations.error)}</p>
          <button type="button" onClick={reservations.retry}>{t('retry')}</button>
        </div>
      )}
      {reservations.data && list.length === 0 && (
        <div className="feedback">
          <p>{t('bookingsEmpty')}</p>
          <button type="button" onClick={onCalendar}>{t('goToCalendar')}</button>
        </div>
      )}
      {list.length > 0 && <p className="muted">{t('localTime', { zone: DateTime.local().zoneName ?? '' })}</p>}
      {upcoming.length > 0 && (
        <div><button type="button" onClick={downloadCalendar}>{t('downloadIcs')}</button></div>
      )}
      {[false, true].map((ended) => {
        const group = ended ? list.filter((reservation) => Date.parse(reservation.endsAt) <= now) : upcoming
        if (!group.length) return null
        return (
          <section className="reservation-group" key={String(ended)}>
            <h2>{ended ? t('completed') : t('upcoming')}</h2>
            <ul className="reservation-list">
              {group.map(({ id, chargerName, startsAt, endsAt }) => {
                const start = DateTime.fromISO(startsAt).setLocale(locale)
                const end = DateTime.fromISO(endsAt).setLocale(locale)
                return (
                  <li key={id} className="reservation-item">
                    <div>
                      <strong>{t('charger', { name: chargerName })}</strong>
                      <p><time dateTime={startsAt}>{start.toFormat('ccc, d MMM yyyy, HH:mm')}</time>
                        {' – '}<time dateTime={endsAt}>{end.toFormat(start.hasSame(end, 'day') ? 'HH:mm' : 'ccc, d MMM yyyy, HH:mm')}</time></p>
                    </div>
                    {!ended && (confirmId === id ? (
                      <div className="action-group">
                        <span>{t('cancelConfirm')}</span>
                        <button type="button" disabled={submitting} onClick={() => cancel(id)}>{t('cancelYes')}</button>
                        <button type="button" disabled={submitting} onClick={() => setConfirmId(undefined)}>{t('keepBooking')}</button>
                      </div>
                    ) : (
                      <button type="button" disabled={submitting} onClick={() => {
                        setError(undefined)
                        setConfirmId(id)
                      }}>{t('cancelBooking')}</button>
                    ))}
                  </li>
                )
              })}
            </ul>
          </section>
        )
      })}
    </main>
  )
}
