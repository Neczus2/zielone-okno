import { DateTime } from 'luxon'
import type { EnergyDay } from '../api/types'
import { useLanguage, type TextKey } from '../i18n/language'

const cleanFuels = new Set(['wind', 'solar', 'nuclear', 'hydro', 'biomass'])
const fuels = new Set<TextKey>(['biomass', 'nuclear', 'hydro', 'wind', 'solar', 'gas', 'coal', 'imports', 'other'])

export function EnergyDayCard({ day, label, best }: { day: EnergyDay; label: string; best: boolean }) {
  const { t, locale } = useLanguage()
  const percent = new Intl.NumberFormat(locale, { style: 'percent', maximumFractionDigits: 1 })
  const date = DateTime.fromISO(day.date, { zone: 'Europe/London', locale })
  const sources = day.sources.map((source) => {
    const key = source.fuel as TextKey
    return fuels.has(key)
      ? { ...source, name: t(key), color: `var(--fuel-${key})` }
      : { ...source, name: source.fuel, color: 'var(--busy)' }
  }).sort((a, b) => b.percentage - a.percentage)
  const other = sources.filter(({ fuel }) => !cleanFuels.has(fuel))
  const chartSources = sources.filter(({ fuel }) => cleanFuels.has(fuel))
  if (other.length) chartSources.push({
    fuel: 'other', name: t('other'), color: 'var(--fuel-other)',
    percentage: other.reduce((sum, source) => sum + source.percentage, 0),
  })

  return (
    <article className={`energy-day ${best ? 'cleanest-day' : ''}`}>
      <div className="energy-heading">
        <div><h2>{label}</h2><p className="muted"><time dateTime={day.date}>{date.toFormat('d MMMM')}</time></p></div>
        {best && <span className="cleanest-badge">{t('cleanestDay')}</span>}
      </div>
      {day.cleanPercentage === null ? <p>{t('noData')}</p> : (
        <>
          <div className="energy-score"><strong className="energy-percentage">{percent.format(day.cleanPercentage / 100)}</strong>
            <p className="muted">{t('cleanEnergy')}</p></div>
          <div className="energy-bar" aria-hidden="true">
            {chartSources.filter(({ percentage }) => percentage > 0).map(({ fuel, percentage, color }) => (
              <span key={fuel} style={{ flexGrow: percentage, backgroundColor: color }} />
            ))}
          </div>
          <ul className="energy-sources">
            {chartSources.map(({ fuel, name, color, percentage }) => (
              <li key={fuel}>
                <span><i aria-hidden="true" style={{ backgroundColor: color }} />{name}</span>
                <strong>{percent.format(percentage / 100)}</strong>
              </li>
            ))}
          </ul>
          {!!other.length && other.some(({ fuel }) => fuel !== 'other') && <details className="energy-other">
            <summary>{t('otherSources')}</summary>
            <ul className="energy-sources">
              {other.map(({ fuel, name, percentage }) => (
                <li key={fuel}><span>{name}</span><strong>{percent.format(percentage / 100)}</strong></li>
              ))}
            </ul>
          </details>}
        </>
      )}
      {day.cleanPercentage !== null && day.availableSlots < day.expectedSlots && (
        <p className="muted">{t('partialForecast', {
          available: day.availableSlots.toLocaleString(locale), expected: day.expectedSlots.toLocaleString(locale),
        })}</p>
      )}
    </article>
  )
}
