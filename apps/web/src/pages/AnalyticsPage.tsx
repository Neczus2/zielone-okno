import { useCallback, useEffect, useState } from 'react'
import { ApiError, getAnalytics } from '../api/client'
import type { AnalyticsPeriod } from '../api/types'
import { ChargingHoursChart } from '../components/ChargingHoursChart'
import { useRequest } from '../hooks/useRequest'
import { useLanguage, type TextKey } from '../i18n/language'

const periods: Record<AnalyticsPeriod, TextKey> = {
  '3': 'last3Days', '7': 'last7Days', '14': 'last14Days', '30': 'last30Days', all: 'allTime',
}

export function AnalyticsPage({ token, onLogin, onExpired }: {
  token?: string; onLogin: () => void; onExpired: (token: string) => void
}) {
  const { t, locale, errorText } = useLanguage()
  const [period, setPeriod] = useState<AnalyticsPeriod>('30')
  const number = new Intl.NumberFormat(locale, { maximumFractionDigits: 1 })
  const percent = new Intl.NumberFormat(locale, { style: 'percent', maximumFractionDigits: 1 })
  const load = useCallback((signal: AbortSignal) => getAnalytics(token!, period, signal), [token, period])
  const { data, error, loading, retry } = useRequest(token ? load : null)
  useEffect(() => {
    if (token && error instanceof ApiError && error.status === 401) onExpired(token)
  }, [error, token, onExpired])

  return <main className="shell content-page">
    <h1>{t('analytics')}</h1>
    {!token && <div className="feedback"><p>{t('signInToAnalytics')}</p>
      <button onClick={onLogin}>{t('signIn')}</button></div>}
    {token && <label className="analytics-period">{t('analyticsPeriod')}
      <select value={period} onChange={(event) => setPeriod(event.target.value as AnalyticsPeriod)}>
        {Object.entries(periods).map(([value, label]) => <option key={value} value={value}>{t(label)}</option>)}
      </select>
    </label>}
    {loading && <p role="status">{t('analyticsLoading')}</p>}
    {error && <div className="feedback"><p role="alert" className="error-text">{errorText(error)}</p>
      <button onClick={retry}>{t('retry')}</button></div>}
    {data && <>
      <dl className="analytics-metrics analytics-panel">
        <div><dt>{t('completedCharges')}</dt><dd>{number.format(data.count)}</dd></div>
        <div><dt>{t('chargingHours')}</dt><dd>{number.format(data.hours)} h</dd></div>
        <div><dt>{t('meanClean')}</dt><dd>{data.cleanPercentage === null ? t('noData') : percent.format(data.cleanPercentage / 100)}</dd></div>
        <div><dt>{t('cleanChargeCount')}</dt><dd>{data.measuredCount === 0 ? t('noData') : t('cleanChargeRatio', {
          clean: number.format(data.cleanCount), measured: number.format(data.measuredCount),
        })}</dd></div>
      </dl>
      <ChargingHoursChart period={period} charges={data.charges} />
    </>}
  </main>
}
