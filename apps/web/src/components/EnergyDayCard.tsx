import { DateTime } from 'luxon'
import type { EnergyDay } from '../api/types'

const fuels = new Map([
  ['biomass', { name: 'Biomasa', color: '#356d51' }],
  ['nuclear', { name: 'Atom', color: '#14503c' }],
  ['hydro', { name: 'Woda', color: '#53916f' }],
  ['wind', { name: 'Wiatr', color: '#6aa282' }],
  ['solar', { name: 'Słońce', color: '#93bc9e' }],
  ['gas', { name: 'Gaz', color: '#65716d' }],
  ['coal', { name: 'Węgiel', color: '#434c49' }],
  ['imports', { name: 'Import', color: '#a0aaa6' }],
  ['other', { name: 'Inne', color: '#c4ceca' }],
])

const percent = new Intl.NumberFormat('pl', { style: 'percent', maximumFractionDigits: 1 })

export function EnergyDayCard({ day, label, best }: { day: EnergyDay; label: string; best: boolean }) {
  const date = DateTime.fromISO(day.date, { zone: 'Europe/London', locale: 'pl' })
  const sources = day.sources.map((source) => ({
    ...source, ...fuels.get(source.fuel),
  })).sort((a, b) => b.percentage - a.percentage)

  return (
    <article className={`energy-day ${best ? 'cleanest-day' : ''}`}>
      <div className="energy-heading">
        <div><h2>{label}</h2><p className="muted"><time dateTime={day.date}>{date.toFormat('cccc, d MMMM')}</time></p></div>
        {best && <span className="cleanest-badge">Najczystszy dzień</span>}
      </div>
      {day.cleanPercentage === null ? <p>Brak danych</p> : (
        <>
          <p><strong className="energy-percentage">{percent.format(day.cleanPercentage / 100)}</strong> czystej energii</p>
          <div className="energy-bar" aria-hidden="true">
            {sources.filter(({ percentage }) => percentage > 0).map(({ fuel, percentage, color }) => (
              <span key={fuel} style={{ flexGrow: percentage, backgroundColor: color ?? 'var(--busy)' }} />
            ))}
          </div>
          <ul className="energy-sources">
            {sources.map(({ fuel, name, color, percentage }) => (
              <li key={fuel}>
                <span><i aria-hidden="true" style={{ backgroundColor: color ?? 'var(--busy)' }} />{name ?? fuel}</span>
                <strong>{percent.format(percentage / 100)}</strong>
              </li>
            ))}
          </ul>
        </>
      )}
      {day.cleanPercentage !== null && day.availableSlots < day.expectedSlots && (
        <p className="muted">Prognoza niepełna: dostępne {day.availableSlots} z {day.expectedSlots} przedziałów</p>
      )}
    </article>
  )
}
