import { useLanguage } from '../i18n/language'
import { useState } from 'react'
import { DateTime } from 'luxon'
import type { ForecastSlot } from '../api/types'
import { getSegment } from '../calendar/segments'

export const purityBands = ['<40%', '40–49%', '50–59%', '60–69%', '70%+']

export function PurityStrip({ day, slots }: { day: DateTime; slots: ForecastSlot[] }) {
  const { t, locale } = useLanguage()
  const [detail, setDetail] = useState('')
  const percent = new Intl.NumberFormat(locale, { style: 'percent', maximumFractionDigits: 1 })

  return (
    <div className="purity-strip" role="group" aria-label={t('purityForecast')}>
      {slots.map(({ start, end, cleanPercentage }) => {
        const segment = getSegment(start, end, day)
        if (!segment) return null
        const band = Math.max(0, Math.min(4, Math.floor(cleanPercentage / 10) - 3))
        const label = `${DateTime.fromISO(start).toFormat('HH:mm')} · ${percent.format(cleanPercentage / 100)}`
        return <button type="button" className={`purity-${band}`} key={start} aria-label={label}
          style={{ top: `${segment.startRow / 48 * 100}%`, height: `${segment.rowCount / 48 * 100}%` }}
          onMouseEnter={() => setDetail(label)} onMouseLeave={() => setDetail('')}
          onFocus={() => setDetail(label)} onBlur={() => setDetail('')} onClick={() => setDetail(label)}>
          {detail === label && <span className="purity-tooltip" aria-hidden="true">{label}</span>}
        </button>
      })}
    </div>
  )
}
