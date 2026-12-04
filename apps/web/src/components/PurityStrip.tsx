import { useLanguage } from '../i18n/language'
import { useState } from 'react'
import { DateTime } from 'luxon'
import type { ForecastSlot } from '../api/types'
import { clipSegment, formatSlotTime, getSegment } from '../calendar/segments'

export const purityBands = ['energyLow', 'energyMedium', 'energyHigh'] as const

export function purityBandIndex(cleanPercentage: number) {
  return cleanPercentage >= 75 ? 2 : cleanPercentage >= 60 ? 1 : 0
}

export function PurityStrip({ day, slots, firstRow, totalRows }: {
  day: DateTime; slots: ForecastSlot[]; firstRow: number; totalRows: number
}) {
  const { t, locale } = useLanguage()
  const [detail, setDetail] = useState('')
  const [active, setActive] = useState(0)
  const percent = new Intl.NumberFormat(locale, { style: 'percent', maximumFractionDigits: 1 })
  const segments = slots.flatMap((slot) => {
    const segment = clipSegment(getSegment(slot.start, slot.end, day), firstRow, totalRows)
    return segment ? [{ ...slot, ...segment }] : []
  })

  return (
    <div className="purity-strip" role="group" aria-label={t('purityForecast')}>
      {segments.map(({ start, startRow, rowCount, cleanPercentage }, index) => {
        const band = purityBandIndex(cleanPercentage)
        const time = DateTime.fromISO(start, { zone: day.zone })
        const label = `${formatSlotTime(time)} · ${percent.format(cleanPercentage / 100)}`
        return <button type="button" className={`purity-${band}`} key={start} aria-label={label}
          tabIndex={index === Math.min(active, segments.length - 1) ? 0 : -1}
          style={{ top: `${startRow / totalRows * 100}%`, height: `${rowCount / totalRows * 100}%` }}
          onMouseEnter={() => setDetail(label)} onMouseLeave={() => setDetail('')}
          onFocus={() => { setActive(index); setDetail(label) }}
          onBlur={() => setDetail('')} onClick={() => { setActive(index); setDetail(label) }}
          onKeyDown={(event) => {
            if (event.key !== 'ArrowUp' && event.key !== 'ArrowDown') return
            event.preventDefault()
            const next = index + (event.key === 'ArrowDown' ? 1 : -1)
            event.currentTarget.parentElement?.querySelectorAll('button')[next]?.focus()
          }}>
          {detail === label && <span className="purity-tooltip" aria-hidden="true">{label}</span>}
        </button>
      })}
    </div>
  )
}
