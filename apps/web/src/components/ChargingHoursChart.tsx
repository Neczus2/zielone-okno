import { useLayoutEffect, useRef } from 'react'
import { DateTime } from 'luxon'
import type { Analytics, AnalyticsPeriod } from '../api/types'
import { useLanguage } from '../i18n/language'

function groupCharges(charges: Analytics['charges'], period: AnalyticsPeriod, now: DateTime) {
  const weekly = period === 'all'
  const unit = weekly ? 'week' : 'day'
  if (weekly && charges.length === 0) return []

  // Rolling periods can begin partway through a local day.
  const first = weekly ? DateTime.fromISO(charges[0].startsAt) : now.minus({ hours: Number(period) * 24 })
  const totals = new Map<number, { date: DateTime; clean: number; other: number; missing: number }>()
  for (let date = first.startOf(unit); date <= now; date = date.plus(weekly ? { weeks: 1 } : { days: 1 })) {
    totals.set(date.toMillis(), { date, clean: 0, other: 0, missing: 0 })
  }
  for (const { startsAt, hours, cleanPercentage } of charges) {
    const total = totals.get(DateTime.fromISO(startsAt).startOf(unit).toMillis())
    if (!total) continue
    if (cleanPercentage === null) {
      total.missing += hours
    } else {
      const clean = hours * cleanPercentage / 100
      total.clean += clean
      total.other += hours - clean
    }
  }
  return Array.from(totals.values())
}

export function ChargingHoursChart({ period, charges }: { period: AnalyticsPeriod; charges: Analytics['charges'] }) {
  const { t, locale } = useLanguage()
  const scroller = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    const element = scroller.current
    if (element) element.scrollLeft = element.scrollWidth - element.clientWidth
  }, [period, charges])

  const number = new Intl.NumberFormat(locale, { maximumFractionDigits: 1 })
  const percent = new Intl.NumberFormat(locale, { style: 'percent', maximumFractionDigits: 1 })
  const bars = groupCharges(charges, period, DateTime.local())
  const maximum = bars.reduce((max, bar) => Math.max(max, bar.clean + bar.other + bar.missing), 0)
  const step = Math.max(1, Math.ceil(maximum / 4))
  const height = (hours: number) => `${hours / (step * 4) * 100}%`

  return <section className="analytics-panel" aria-labelledby="charging-hours-title">
    <h2 id="charging-hours-title">{t('chargingHours')}</h2>
    {charges.length === 0 && <p>{t('mineEmpty')}</p>}
    {bars.length > 0 && <>
      <div className="charging-hours-chart">
        <div className="charge-axis" aria-hidden="true">
          {[4, 3, 2, 1, 0].map((tick) => <span key={tick} style={{ bottom: `${tick * 25}%` }}>{number.format(tick * step)} h</span>)}
        </div>
        <div className="charge-chart-scroll" ref={scroller} role="region" tabIndex={0} aria-labelledby="charging-hours-title">
          <div className="charge-bars" aria-hidden="true">
            {bars.map(({ date, clean, other, missing }) => {
              const formatted = date.setLocale(locale)
              const start = formatted.toLocaleString(DateTime.DATE_MED)
              const label = period === 'all' ? t('chartWeekStart', { date: start }) : start
              return <div key={date.toMillis()} className="charge-column" title={`${label} · ${number.format(clean + other + missing)} h`}>
                <div className="charge-stack">
                  <span className="charge-missing" style={{ height: height(missing) }} />
                  <span className="charge-other" style={{ height: height(other) }} />
                  <span className="charge-clean" style={{ height: height(clean) }} />
                </div>
                <span className="charge-date">{formatted.toLocaleString({ month: 'short', day: 'numeric' })}</span>
              </div>
            })}
          </div>
        </div>
      </div>
      <ul className="legend" aria-label={t('legend')}>
        <li><span className="charge-clean" />{t('chartCleanEnergy')}</li>
        <li><span className="charge-other" />{t('chartOtherEnergy')}</li>
        <li><span className="charge-missing" />{t('noForecast')}</li>
      </ul>
    </>}
    {charges.length > 0 && <details>
      <summary>{t('chargeValues')}</summary>
      <table className="charge-table">
        <thead><tr>
          <th scope="col">{t('chargeDate')}</th>
          <th scope="col">{t('chargingHours')}</th>
          <th scope="col">{t('chargeCleanShare')}</th>
        </tr></thead>
        <tbody>
          {charges.toReversed().map(({ startsAt, hours, cleanPercentage }, index) => <tr key={`${startsAt}/${index}`}>
            <td><time dateTime={startsAt}>{DateTime.fromISO(startsAt).setLocale(locale).toLocaleString(DateTime.DATETIME_SHORT)}</time></td>
            <td>{number.format(hours)} h</td>
            <td>{cleanPercentage === null ? t('noForecast') : percent.format(cleanPercentage / 100)}</td>
          </tr>)}
        </tbody>
      </table>
    </details>}
  </section>
}
