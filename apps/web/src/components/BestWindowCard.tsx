import { DateTime } from 'luxon'
import { ApiError } from '../api/client'
import type { ChargingWindow } from '../api/types'

type Props = {
  data?: ChargingWindow; error?: Error; loading: boolean; retry: () => void
  onBook: (start: string) => void; canBook: boolean
}

export function BestWindowCard({ data, error, loading, retry, onBook, canBook }: Props) {
  const start = data && DateTime.fromISO(data.start).setLocale('pl')
  const end = data && DateTime.fromISO(data.end).setLocale('pl')

  return (
    <section className="best-window" aria-labelledby="best-window-title">
      <h2 id="best-window-title">Najczystsze okno</h2>
      {loading && <p role="status">Wyznaczanie okna ładowania…</p>}
      {error instanceof ApiError && error.status === 422 ? (
        <p role="status">Brak pełnego okna dla wybranego czasu ładowania.</p>
      ) : error && (
        <div role="status" className="feedback">
          <p>{error.message}</p>
          <button type="button" onClick={retry}>Spróbuj ponownie</button>
        </div>
      )}
      {data && start && end && (
        <>
          <div className="window-details">
            <div>
              <p className="window-hours">
                <time dateTime={data.start}>{start.toFormat('HH:mm')}</time>
                <span aria-hidden="true"> – </span>
                <span className="sr-only"> do </span>
                <time dateTime={data.end}>{end.toFormat('HH:mm')}</time>
              </p>
              <p>{start.toFormat('ccc, d MMMM')}{!start.hasSame(end, 'day') && ` – ${end.toFormat('ccc, d MMMM')}`}</p>
            </div>
            <div>
              <p className="window-percentage">{new Intl.NumberFormat('pl', {
                style: 'percent', maximumFractionDigits: 1,
              }).format(data.cleanPercentage / 100)}</p>
              <p>czystej energii</p>
            </div>
          </div>
          {data.availableSlots < data.expectedSlots && (
            <p className="forecast-note">Prognoza niepełna: dostępne {data.availableSlots} z {data.expectedSlots} przedziałów</p>
          )}
          <button className="book-window" type="button" disabled={!canBook || start.toMillis() < Date.now()}
            onClick={() => onBook(data.start)}>Zarezerwuj to okno</button>
        </>
      )}
    </section>
  )
}
