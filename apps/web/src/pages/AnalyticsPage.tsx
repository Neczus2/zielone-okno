import { useCallback, useEffect, useState } from 'react'
import { DateTime } from 'luxon'
import { ApiError, getAnalytics } from '../api/client'
import { useRequest } from '../hooks/useRequest'
import { useLanguage } from '../i18n/language'

export function AnalyticsPage({ token, onLogin, onExpired }: {
  token?: string; onLogin: () => void; onExpired: (token: string) => void
}) {
  const { t, locale, errorText } = useLanguage()
  const [period, setPeriod] = useState<'30' | 'all'>('30')
  const number = new Intl.NumberFormat(locale, { maximumFractionDigits: 1 })
  const percent = new Intl.NumberFormat(locale, { style: 'percent', maximumFractionDigits: 1 })
  const load = useCallback((signal: AbortSignal) => getAnalytics(token!, period, signal), [token, period])
  const { data, error, loading, retry } = useRequest(token ? load : null)
  useEffect(() => {
    if (token && error instanceof ApiError && error.status === 401) onExpired(token)
  }, [error, token, onExpired])

  const date = (value: string) => DateTime.fromISO(value).setLocale(locale).toLocaleString(DateTime.DATE_MED)
  const share = (value: number) => percent.format(value / 100)

  return <main className="shell content-page">
    <h1>{t('analytics')}</h1>
    {!token && <div className="feedback"><p>{t('signInToAnalytics')}</p>
      <button onClick={onLogin}>{t('signIn')}</button></div>}
    {token && <div className="segmented">
      <button aria-pressed={period === '30'} onClick={() => setPeriod('30')}>{t('last30Days')}</button>
      <button aria-pressed={period === 'all'} onClick={() => setPeriod('all')}>{t('allTime')}</button>
    </div>}
    {loading && <p role="status">{t('analyticsLoading')}</p>}
    {error && <div className="feedback"><p role="alert" className="error-text">{errorText(error)}</p>
      <button onClick={retry}>{t('retry')}</button></div>}
    {data && <>
      <dl className="analytics-metrics analytics-panel">
        <div><dt>{t('completedCharges')}</dt><dd>{number.format(data.count)}</dd></div>
        <div><dt>{t('duration')}</dt><dd>{number.format(data.hours)} h</dd></div>
        <div><dt>{t('meanClean')}</dt><dd>{data.cleanPercentage === null ? t('noData') : share(data.cleanPercentage)}</dd></div>
      </dl>
      {data.charges.length > 0 && data.cleanPercentage !== null ? <section className="analytics-panel">
        <h2>{t('chargeHistory')}</h2>
        <p>{t('averageLine', { percentage: share(data.cleanPercentage) })}</p>
        <div className="charge-chart" aria-hidden="true">
          <div className="hourly-bars" style={{ gridTemplateColumns: `repeat(${data.charges.length}, minmax(12px, 1fr))` }}>
            {data.charges.map(({ startsAt, cleanPercentage }, index) => (
              <span key={index} title={date(startsAt) + ': ' + share(cleanPercentage)} style={{ height: `${cleanPercentage}%` }} />
            ))}
            <div className="charge-average" style={{ bottom: `${data.cleanPercentage}%` }} />
          </div>
        </div>
        <details><summary>{t('chargeValues')}</summary><ul className="hourly-values">
          {data.charges.map(({ startsAt, cleanPercentage }, index) => (
            <li key={index}>{date(startsAt)} · {share(cleanPercentage)}</li>
          ))}
        </ul></details>
      </section> : <p>{t(data.count ? 'noData' : 'mineEmpty')}</p>}
    </>}
  </main>
}
