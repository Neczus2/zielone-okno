import { useCallback, useEffect } from 'react'
import { DateTime } from 'luxon'
import { ApiError, getAnalytics } from '../api/client'
import { useRequest } from '../hooks/useRequest'
import { useLanguage } from '../i18n/language'

function HoursChart({ values }: { values: { label: string; hours: number; count?: number }[] }) {
  const { t, locale } = useLanguage()
  const number = new Intl.NumberFormat(locale, { maximumFractionDigits: 1 })
  const max = Math.max(1, ...values.map(({ hours }) => hours))
  return <ul className="analytics-chart">
    {values.map(({ label, hours, count }) => <li key={label}>
      <span>{label}{count !== undefined && ` (${number.format(count)} ${t('shortBookings')})`}</span>
      <span className="analytics-bar" aria-hidden="true"><span style={{ width: `${hours / max * 100}%` }} /></span>
      <strong>{number.format(hours)} h</strong>
    </li>)}
  </ul>
}

export function AnalyticsPage({ token, onLogin, onExpired }: {
  token?: string; onLogin: () => void; onExpired: (token: string) => void
}) {
  const { t, locale, errorText } = useLanguage()
  const number = new Intl.NumberFormat(locale, { maximumFractionDigits: 1 })
  const percent = new Intl.NumberFormat(locale, { style: 'percent', maximumFractionDigits: 1 })
  const load = useCallback((signal: AbortSignal) => getAnalytics(token!, signal), [token])
  const { data, error, loading, retry } = useRequest(token ? load : null)
  useEffect(() => {
    if (token && error instanceof ApiError && error.status === 401) onExpired(token)
  }, [error, token, onExpired])

  const date = (value: string, zone: string) => DateTime.fromISO(value, { zone, locale }).toFormat('d MMM yyyy')
  const maxHourly = Math.max(1, ...(data?.station.hourly.map(({ hours }) => hours) ?? []))

  return <main className="shell content-page">
    <h1>{t('analytics')}</h1>
    {!token && <div className="feedback"><p>{t('signInToAnalytics')}</p>
      <button onClick={onLogin}>{t('signIn')}</button></div>}
    {loading && <p role="status">{t('analyticsLoading')}</p>}
    {error && <div className="feedback"><p role="alert" className="error-text">{errorText(error)}</p>
      <button onClick={retry}>{t('retry')}</button></div>}
    {data && <>
      <p className="muted">{date(data.period.from, data.period.zone)} – {date(data.period.to, data.period.zone)} · {data.period.zone}</p>
      <section className="analytics-panel">
        <h2>{t('mine')}</h2>
        {!data.mine.count && <p>{t('mineEmpty')}</p>}
        <dl className="analytics-metrics">
          <div><dt>{t('reservations')}</dt><dd>{number.format(data.mine.count)}</dd></div>
          <div><dt>{t('hoursReserved')}</dt><dd>{number.format(data.mine.hours)} h</dd></div>
          <div><dt>{t('meanClean')}</dt><dd>{data.mine.cleanPercentage === null
            ? t('noData') : percent.format(data.mine.cleanPercentage / 100)}</dd></div>
        </dl>
        <p className="muted">{t('snapshotNote', { count: number.format(data.mine.cleanCount) })}</p>
      </section>
      {data.station.chargers.some(({ count }) => count > 0) ? <div className="analytics-charts">
        <section className="analytics-panel"><h2>{t('chargerHours')}</h2>
          <HoursChart values={data.station.chargers.map(({ chargerName, ...item }) => ({ ...item, label: chargerName }))} />
        </section>
        <section className="analytics-panel"><h2>{t('londonHourly')}</h2>
          <div className="hourly-bars" aria-hidden="true">
            {data.station.hourly.map(({ hour, hours }) => (
              <span key={hour} style={{ height: `${hours / maxHourly * 100}%` }} />
            ))}
          </div>
          <div className="hourly-axis" aria-hidden="true"><span>00:00</span><span>06:00</span><span>12:00</span><span>18:00</span><span>23:00</span></div>
          <details>
            <summary>{t('hourlyValues')}</summary>
            <ul className="hourly-values">
              {data.station.hourly.map(({ hour, hours }) => (
                <li key={hour}>{String(hour).padStart(2, '0')}:00 · {number.format(hours)} h</li>
              ))}
            </ul>
          </details>
        </section>
      </div> : <p>{t('stationEmpty')}</p>}
    </>}
  </main>
}
