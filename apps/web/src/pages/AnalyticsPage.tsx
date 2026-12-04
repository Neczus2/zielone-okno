import { useCallback, useEffect, useState } from 'react'
import { DateTime } from 'luxon'
import { ApiError, getAnalytics } from '../api/client'
import type { AnalyticsPeriod } from '../api/types'
import { useRequest } from '../hooks/useRequest'
import { useLanguage, type TextKey } from '../i18n/language'

const periods = [
  ['7', 'last7Days'], ['14', 'last14Days'], ['30', 'last30Days'], ['all', 'allTime'],
] as const satisfies readonly [AnalyticsPeriod, TextKey][]

const outcomes = [
  { id: 'match', label: 'inRecommendedWindow', value: true },
  { id: 'outside', label: 'outsideRecommendedWindow', value: false },
  { id: 'unknown', label: 'unknownRecommendation', value: null },
] as const

function outcome(value: boolean | null | undefined) {
  return outcomes[value === true ? 0 : value === false ? 1 : 2]
}

export function AnalyticsPage({ token, onLogin, onExpired }: {
  token?: string; onLogin: () => void; onExpired: (token: string) => void
}) {
  const { t, locale, language, errorText } = useLanguage()
  const [period, setPeriod] = useState<AnalyticsPeriod>('30')
  const number = new Intl.NumberFormat(locale, { maximumFractionDigits: 1 })
  const percent = new Intl.NumberFormat(locale, { style: 'percent', maximumFractionDigits: 1 })
  const load = useCallback((signal: AbortSignal) => getAnalytics(token!, period, signal), [token, period])
  const { data, error, loading, retry } = useRequest(token ? load : null)
  const charges = [...(data?.charges ?? [])].sort((a, b) => Date.parse(b.startsAt) - Date.parse(a.startsAt))
  const counts = { match: 0, outside: 0, unknown: 0 }
  for (const charge of charges) counts[outcome(charge.inRecommendedWindow).id]++

  useEffect(() => {
    if (token && error instanceof ApiError && error.status === 401) onExpired(token)
  }, [error, token, onExpired])

  function downloadCsv() {
    const delimiter = language === 'pl' ? ';' : ','
    const rows = [
      [t('bookingStart'), t('chargingHours'), t('meanClean'), t('reservationStatus'), t('comparisonBaseline')],
      ...charges.map((charge) => [
        DateTime.fromISO(charge.startsAt).toFormat('yyyy-MM-dd HH:mm ZZ'),
        String(charge.hours).replace('.', language === 'pl' ? ',' : '.'),
        charge.cleanPercentage === null ? '' : percent.format(charge.cleanPercentage / 100),
        t(outcome(charge.inRecommendedWindow).label),
        charge.comparisonCleanPercentage == null ? '' : percent.format(charge.comparisonCleanPercentage / 100),
      ]),
    ]
    const csv = rows.map((row) => row.map((field) => '"' + field.replaceAll('"', '""') + '"').join(delimiter)).join('\r\n')
    const url = URL.createObjectURL(new Blob(['\ufeff', csv, '\r\n'], { type: 'text/csv;charset=utf-8' }))
    const link = document.createElement('a')
    link.href = url
    link.download = t('analyticsCsvFilename', { period })
    link.click()
    setTimeout(() => URL.revokeObjectURL(url), 0)
  }

  return <section className="reservation-content">
    <h2>{t('analytics')}</h2>
    {!token && <div className="feedback"><p>{t('signInToAnalytics')}</p>
      <button type="button" onClick={onLogin}>{t('signIn')}</button></div>}
    {token && <div className="analytics-periods" role="group" aria-label={t('analyticsPeriod')}>
      {periods.map(([value, label]) => <button key={value} type="button" aria-pressed={period === value}
        onClick={() => setPeriod(value)}>{t(label)}</button>)}
    </div>}
    {loading && <p role="status">{t('analyticsLoading')}</p>}
    {error && <div className="feedback"><p role="alert" className="error-text">{errorText(error)}</p>
      <button type="button" onClick={retry}>{t('retry')}</button></div>}
    {data && charges.length === 0 && <p className="analytics-panel">{t('noAnalyticsReservations')}</p>}
    {data && charges.length > 0 && <>
      <dl className="analytics-metrics">
        <div><dt>{t('completedReservations')}</dt><dd>{number.format(data.count)}</dd></div>
        <div><dt>{t('bookedHours')}</dt><dd>{number.format(data.hours)} h</dd></div>
        <div><dt>{t('meanClean')}</dt><dd>{data.cleanPercentage === null ? '—' : percent.format(data.cleanPercentage / 100)}</dd></div>
      </dl>
      <p className="muted">{t('savedForecastCoverage', { measured: data.measuredCount, total: data.count })}</p>
      <section className="analytics-panel" aria-labelledby="recommendation-title">
        <h3 id="recommendation-title">{t('recommendationSummary')}</h3>
        <div className="recommendation-strip" aria-hidden="true">
          {outcomes.filter(({ id }) => counts[id] > 0).map(({ id }) => (
            <span className={id} key={id} style={{ flexGrow: counts[id] }} />
          ))}
        </div>
        <ul className="recommendation-legend">
          {outcomes.map(({ id, label }) => <li key={id}>
            <i className={id} aria-hidden="true" /><span>{t(label)}</span><strong>{number.format(counts[id])}</strong>
          </li>)}
        </ul>
        <p className="muted">{t('recommendationBasis')}</p>
      </section>
      <section aria-labelledby="charging-history-title">
        <div className="charging-history-heading">
          <h3 id="charging-history-title">{t('chargingHistory')}</h3>
          <button type="button" onClick={downloadCsv}>{t('downloadAnalyticsCsv')}</button>
        </div>
        <ol className="charging-history">
          {charges.map((charge, index) => {
            const start = DateTime.fromISO(charge.startsAt).setLocale(locale)
            const end = start.plus({ hours: charge.hours })
            const currentOutcome = outcome(charge.inRecommendedWindow)
            const current = charge.cleanPercentage
            const baseline = charge.comparisonCleanPercentage
            const difference = current == null || baseline == null ? null : current - baseline
            return <li key={charge.startsAt + '/' + index}>
              <div><strong><time dateTime={charge.startsAt}>{start.toFormat('d MMMM yyyy')}</time></strong>
                <p className="muted">{start.toFormat('HH:mm')}–{end.toFormat(start.hasSame(end, 'day') ? 'HH:mm' : 'd MMM, HH:mm')}
                  {' · '}{number.format(charge.hours)} h</p></div>
              <p className="history-forecast">{current === null ? <span className="muted">{t('noForecast')}</span>
                : <><strong>{percent.format(current / 100)}</strong><span className="muted">{t('cleanEnergy')}</span></>}</p>
              <p className="history-recommendation"><i className={currentOutcome.id} aria-hidden="true" />{t(currentOutcome.label)}</p>
              {difference !== null && baseline != null && current != null && <p className="history-comparison">
                <span className="muted">{t('comparisonSelected')}</span>
                <strong>{percent.format(baseline / 100)} → {percent.format(current / 100)}</strong>
                <span>{difference > 0 ? '+' : ''}{number.format(difference)} {t('percentagePoints')}</span>
              </p>}
            </li>
          })}
        </ol>
      </section>
    </>}
  </section>
}
