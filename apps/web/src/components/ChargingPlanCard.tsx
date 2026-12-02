import { useCallback, useEffect, useState } from 'react'
import { DateTime } from 'luxon'
import { getChargingPlan } from '../api/client'
import type { Booking } from '../api/types'
import { useRequest } from '../hooks/useRequest'

export function ChargingPlanCard({ today, hours, revision, onBook, onPlan }: {
  today: DateTime; hours: number; revision: number; onBook: (booking: Booking) => void
  onPlan?: (plan: import('../api/types').ChargingPlan['plan']) => void
}) {
  const [offset, setOffset] = useState(0)
  const [fromTime, setFromTime] = useState('')
  const [toTime, setToTime] = useState('')
  const day = today.plus({ days: offset })
  const at = (time: string) => {
    const [hour, minute] = time.split(':').map(Number)
    const result = day.set({ hour, minute })
    return result.hour === hour && result.minute === minute ? result : null
  }
  const from = (fromTime ? at(fromTime) : day)?.toUTC().toISO()
  const to = (toTime ? at(toTime) : day.plus({ days: 1 }))?.toUTC().toISO()
  const load = useCallback((signal: AbortSignal) => {
    void revision
    return getChargingPlan(hours, { from: from!, to: to! }, signal)
  }, [from, to, hours, revision])
  const valid = !!from && !!to && from < to
  const { data, error, loading, retry } = useRequest(valid ? load : null)
  const plan = data?.plan ?? null
  useEffect(() => { onPlan?.(plan) }, [onPlan, plan])
  const time = (iso: string) => DateTime.fromISO(iso).setLocale('pl').toFormat('ccc, d MMM, HH:mm')

  return (
    <section className="best-window plan-card">
      <h2>Zaplanuj termin</h2>
      <div className="plan-fields">
        <label>Dzień <select value={offset} onChange={(event) => setOffset(Number(event.target.value))}>
          {Array.from({ length: 7 }, (_, index) => (
            <option key={index} value={index}>{today.plus({ days: index }).toFormat('ccc, d MMM')}</option>
          ))}
        </select></label>
        <label>Od godziny <input type="time" value={fromTime} onChange={(event) => setFromTime(event.target.value)} /></label>
        <label>Gotowe do godziny <input type="time" value={toTime} onChange={(event) => setToTime(event.target.value)} /></label>
      </div>
      {!valid && <p role="alert">Podaj dostępne godziny, z końcem po początku.</p>}
      {loading && <p role="status">Szukamy wolnego terminu…</p>}
      {error && <div className="feedback"><p role="alert">{error.message}</p><button onClick={retry}>Spróbuj ponownie</button></div>}
      {data?.reason === 'NO_FORECAST' && <p role="status">Brak pełnej prognozy w tym zakresie. Nadal możesz zarezerwować termin w kalendarzu.</p>}
      {data?.reason === 'NO_FREE_WINDOW' && <p role="status">Brak wolnego okna w tym zakresie.</p>}
      {plan && <div>
        <p><strong>Stanowisko {plan.chargerName}</strong> · {time(plan.start)} – {time(plan.end)}</p>
        <p>{new Intl.NumberFormat('pl', { style: 'percent', maximumFractionDigits: 1 }).format(plan.cleanPercentage / 100)} czystej energii</p>
        <button className="book-window" type="button" onClick={() => onBook({
          chargerId: plan.chargerId, chargerName: plan.chargerName, startsAt: plan.start, hours,
        })}>Zarezerwuj</button>
      </div>}
      {data?.forecastUntil && to && Date.parse(data.forecastUntil) < Date.parse(to) && (
        <p className="forecast-note">Prognoza dostępna do {time(data.forecastUntil)}.</p>
      )}
    </section>
  )
}
