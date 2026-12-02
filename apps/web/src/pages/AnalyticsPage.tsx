import { useCallback, useEffect } from 'react'
import { DateTime } from 'luxon'
import { ApiError, getAnalytics } from '../api/client'
import { useRequest } from '../hooks/useRequest'

const number = new Intl.NumberFormat('pl', { maximumFractionDigits: 1 })
const percent = new Intl.NumberFormat('pl', { style: 'percent', maximumFractionDigits: 1 })

function HoursChart({ values }: { values: { label: string; hours: number; count?: number }[] }) {
  const max = Math.max(1, ...values.map(({ hours }) => hours))
  return <ul className="analytics-chart">
    {values.map(({ label, hours, count }) => <li key={label}>
      <span>{label}{count !== undefined && ` (${number.format(count)} rez.)`}</span>
      <span className="analytics-bar" aria-hidden="true"><span style={{ width: `${hours / max * 100}%` }} /></span>
      <strong>{number.format(hours)} h</strong>
    </li>)}
  </ul>
}

export function AnalyticsPage({ token, onLogin, onExpired }: {
  token?: string; onLogin: () => void; onExpired: (token: string) => void
}) {
  const load = useCallback((signal: AbortSignal) => getAnalytics(token!, signal), [token])
  const { data, error, loading, retry } = useRequest(token ? load : null)
  useEffect(() => {
    if (token && error instanceof ApiError && error.status === 401) onExpired(token)
  }, [error, token, onExpired])

  const date = (value: string, zone: string) => DateTime.fromISO(value, { zone, locale: 'pl' }).toFormat('d MMM yyyy')

  return <main className="shell content-page">
    <h1>Analityka</h1>
    {!token && <div className="feedback"><p>Zaloguj się, aby zobaczyć analitykę.</p>
      <button onClick={onLogin}>Zaloguj się</button></div>}
    {loading && <p role="status">Pobieranie statystyk…</p>}
    {error && <div className="feedback"><p role="alert" className="error-text">{error.message}</p>
      <button onClick={retry}>Spróbuj ponownie</button></div>}
    {data && <>
      <p className="muted">{date(data.period.from, data.period.zone)} – {date(data.period.to, data.period.zone)} · {data.period.zone}</p>
      <section className="analytics-panel">
        <h2>Moje</h2>
        {!data.mine.count && <p>Brak własnych rezerwacji w tym okresie.</p>}
        <dl className="analytics-metrics">
          <div><dt>Rezerwacje</dt><dd>{number.format(data.mine.count)}</dd></div>
          <div><dt>Zarezerwowane godziny</dt><dd>{number.format(data.mine.hours)} h</dd></div>
          <div><dt>Średni udział czystej energii</dt><dd>{data.mine.cleanPercentage === null
            ? 'Brak danych' : percent.format(data.mine.cleanPercentage / 100)}</dd></div>
        </dl>
        <p className="muted">Udział czystej energii pochodzi z prognozy w chwili rezerwacji. Liczba rezerwacji z prognozą: {number.format(data.mine.cleanCount)}.</p>
      </section>
      {data.station.chargers.some(({ count }) => count > 0) ? <div className="analytics-charts">
        <section className="analytics-panel"><h2>Godziny na stanowisko</h2>
          <HoursChart values={data.station.chargers.map(({ chargerName, ...item }) => ({ ...item, label: chargerName }))} />
        </section>
        <section className="analytics-panel"><h2>Godziny doby w Londynie</h2>
          <HoursChart values={data.station.hourly.map(({ hour, hours }) => ({ label: `${String(hour).padStart(2, '0')}:00`, hours }))} />
        </section>
      </div> : <p>Brak rezerwacji stacji w tym okresie.</p>}
    </>}
  </main>
}
