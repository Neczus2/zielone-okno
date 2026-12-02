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
  const [confirmId, setConfirmId] = useState<string>()
  const [submitting, setSubmitting] = useState(false)
  const [notice, setNotice] = useState('')
  const [error, setError] = useState('')
  const load = useCallback((signal: AbortSignal) => getReservations(token!, signal), [token])
  const reservations = useRequest(token ? load : null)
  const now = Date.now()
  const list = reservations.data?.reservations ?? []
  const upcoming = list.filter((reservation) => Date.parse(reservation.endsAt) > now)

  function downloadCalendar() {
    const active = upcoming.filter((reservation) => Date.parse(reservation.endsAt) > Date.now())
    if (!active.length) return
    const file = new Blob([buildIcs(active, new Date())], { type: 'text/calendar;charset=utf-8' })
    const url = URL.createObjectURL(file)
    const link = document.createElement('a')
    link.href = url
    link.download = 'zielone-okno-rezerwacje.ics'
    link.click()
    setTimeout(() => URL.revokeObjectURL(url), 0)
  }

  useEffect(() => {
    if (token && reservations.error instanceof ApiError && reservations.error.status === 401) onExpired(token)
  }, [reservations.error, token, onExpired])

  async function cancel(id: string) {
    if (!token || submitting) return
    setSubmitting(true)
    setNotice('')
    setError('')
    try {
      await deleteReservation(token, id)
      setNotice('Rezerwację anulowano.')
      setConfirmId(undefined)
      reservations.retry()
    } catch (error) {
      if (error instanceof ApiError && error.status === 401) {
        onExpired(token)
      } else if (error instanceof ApiError && error.status === 404) {
        setNotice('Tej rezerwacji już nie ma.')
        setConfirmId(undefined)
        reservations.retry()
      } else {
        setError(error instanceof Error ? error.message : 'Nie udało się anulować rezerwacji.')
      }
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <main className="shell content-page">
      <h1>Moje rezerwacje</h1>
      {!token && (
        <div className="feedback">
          <p>Zaloguj się, aby zobaczyć swoje rezerwacje.</p>
          <button type="button" onClick={onLogin}>Zaloguj się</button>
        </div>
      )}
      {notice && <p className="status-note" role="status">{notice}</p>}
      {error && <p className="error-text" role="alert">{error}</p>}
      {reservations.loading && <p role="status">Pobieranie rezerwacji…</p>}
      {reservations.error && (
        <div className="feedback">
          <p className="error-text" role="alert">{reservations.error.message}</p>
          <button type="button" onClick={reservations.retry}>Spróbuj ponownie</button>
        </div>
      )}
      {reservations.data && list.length === 0 && (
        <div className="feedback">
          <p>Nie masz jeszcze rezerwacji.</p>
          <button type="button" onClick={onCalendar}>Przejdź do kalendarza</button>
        </div>
      )}
      {list.length > 0 && <p className="muted">Czas lokalny ({DateTime.local().zoneName})</p>}
      {upcoming.length > 0 && (
        <div><button type="button" onClick={downloadCalendar}>Pobierz kalendarz (.ics)</button></div>
      )}
      {[false, true].map((ended) => {
        const group = ended ? list.filter((reservation) => Date.parse(reservation.endsAt) <= now) : upcoming
        if (!group.length) return null
        return (
          <section className="reservation-group" key={String(ended)}>
            <h2>{ended ? 'Zakończone' : 'Trwające i nadchodzące'}</h2>
            <ul className="reservation-list">
              {group.map(({ id, chargerName, startsAt, endsAt }) => {
                const start = DateTime.fromISO(startsAt).setLocale('pl')
                const end = DateTime.fromISO(endsAt).setLocale('pl')
                return (
                  <li key={id} className="reservation-item">
                    <div>
                      <strong>Stanowisko {chargerName}</strong>
                      <p><time dateTime={startsAt}>{start.toFormat('ccc, d MMM yyyy, HH:mm')}</time>
                        {' – '}<time dateTime={endsAt}>{end.toFormat(start.hasSame(end, 'day') ? 'HH:mm' : 'ccc, d MMM yyyy, HH:mm')}</time></p>
                    </div>
                    {!ended && (confirmId === id ? (
                      <div className="action-group">
                        <span>Na pewno anulować?</span>
                        <button type="button" disabled={submitting} onClick={() => cancel(id)}>Tak, anuluj</button>
                        <button type="button" disabled={submitting} onClick={() => setConfirmId(undefined)}>Zostaw</button>
                      </div>
                    ) : (
                      <button type="button" disabled={submitting} onClick={() => {
                        setError('')
                        setConfirmId(id)
                      }}>Anuluj rezerwację</button>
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
