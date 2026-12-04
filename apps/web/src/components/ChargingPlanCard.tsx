import { useLanguage } from '../i18n/language'
import { useCallback, useEffect, useRef, useState } from 'react'
import { DateTime } from 'luxon'
import { getChargers, getChargingPlan } from '../api/client'
import type { Booking, ChargingPlan } from '../api/types'
import { useRequest } from '../hooks/useRequest'
import { DurationPicker } from './DurationPicker'

const times = Array.from({ length: 48 }, (_, index) =>
  `${String(Math.floor(index / 2)).padStart(2, '0')}:${index % 2 ? '30' : '00'}`)

export function ChargingPlanCard({ today, hours, onHoursChange, revision, onBook, onPlan }: {
  today: DateTime; hours: number; revision: number; onBook: (booking: Booking, opener: HTMLElement) => void
  onHoursChange: (hours: number) => void
  onPlan: (plan: ChargingPlan['plan'], navigate: boolean) => void
}) {
  const { t, locale, errorText } = useLanguage()
  const [offset, setOffset] = useState(0)
  const [fromTime, setFromTime] = useState('')
  const [toTime, setToTime] = useState('')
  const [bayChoice, setBayChoice] = useState<{ start: string; end: string; id: string }>()
  const day = today.plus({ days: offset })
  const at = (date: DateTime, time: string) => {
    const [hour, minute] = time.split(':').map(Number)
    const result = date.set({ hour, minute })
    return result.hour === hour && result.minute === minute ? result : null
  }
  const nextDay = day.plus({ days: 1 })
  const overnight = !!fromTime && !!toTime && toTime < fromTime
  const from = (fromTime ? at(day, fromTime) : day)?.toUTC().toISO()
  const to = (toTime ? at(overnight ? nextDay : day, toTime) : nextDay)?.toUTC().toISO()
  const load = useCallback((signal: AbortSignal) => {
    void revision
    return getChargingPlan(hours, { from: from!, to: to! }, signal)
  }, [from, to, hours, revision])
  const valid = !!from && !!to && from < to
  const tooShort = valid && Date.parse(to) - Math.max(Date.parse(from), Date.now()) < hours * 3600000
  const { data, error, loading, refreshing, retry } = useRequest(valid && !tooShort ? load : null)
  const plan = data?.plan ?? null
  const planStart = plan?.start
  const planEnd = plan?.end
  const loadBays = useCallback((signal: AbortSignal) => (
    getChargers(signal, { from: planStart!, to: planEnd! })
  ), [planStart, planEnd])
  const availability = useRequest(planStart && planEnd ? loadBays : null)
  const free = availability.error ? [] : availability.data?.chargers.filter(({ available }) => available === true) ?? []
  const preferredId = bayChoice && bayChoice.start === planStart && bayChoice.end === planEnd ? bayChoice.id : plan?.chargerId
  const bay = free.find(({ id }) => id === preferredId) ?? free[0]
  const checking = availability.loading || availability.refreshing
  const past = !!planStart && Date.parse(planStart) < Date.now()
  const unavailable = checking || !!availability.error || !bay || past
  const criteria = `${offset}/${fromTime}/${toTime}/${hours}`
  const lastNavigation = useRef({ criteria: '', revision })
  useEffect(() => {
    if (lastNavigation.current.revision !== revision) lastNavigation.current = { criteria, revision }
    const activePlan = plan && (bay ? { ...plan, chargerId: bay.id, chargerName: bay.name } : checking ? plan : null)
    const navigate = !!activePlan && lastNavigation.current.criteria !== criteria
    if (navigate) lastNavigation.current = { criteria, revision }
    onPlan(activePlan, navigate)
  }, [criteria, revision, onPlan, plan, bay, checking])
  const time = (iso: string) => DateTime.fromISO(iso).setLocale(locale).toFormat('ccc, d MMM, HH:mm')

  return (
    <section className="best-window plan-card">
      <h2>{t('planSlot')}</h2>
      <div className="plan-fields">
        <label>{t('day')} <select value={offset} onChange={(event) => setOffset(Number(event.target.value))}>
          {Array.from({ length: 7 }, (_, index) => (
            <option key={index} value={index}>{today.plus({ days: index }).toFormat('ccc, d MMM')}</option>
          ))}
        </select></label>
        <label>{t('fromTime')} <select aria-label={t('fromTime')} value={fromTime} onChange={(event) => setFromTime(event.target.value)}>
          <option value="">{t('dayStart')}</option>
          {times.map((time) => <option key={time}>{time}</option>)}
        </select></label>
        <label>{t('toTime')} <select aria-label={t('toTime')} value={toTime} onChange={(event) => setToTime(event.target.value)}>
          <option value="">{t('dayEnd')}</option>
          {times.map((time) => <option key={time}>{time}</option>)}
        </select></label>
      </div>
      <DurationPicker hours={hours} onChange={onHoursChange} />
      {overnight && <p>{t('endsNextDay')}</p>}
      {!valid && <p role="alert">{t('invalidTimeRange')}</p>}
      {tooShort && <p role="status">{t('planRangeTooShort')}</p>}
      {loading && <div role="status">
        <p>{t('planLoading')}</p>
        <div className="loading-skeleton" aria-hidden="true"><span /><span /></div>
      </div>}
      {error && <div className="feedback"><p role="alert">{errorText(error)}</p><button onClick={retry}>{t('retry')}</button></div>}
      {data?.reason === 'NO_FORECAST' && <p role="status">{t('planNoForecast')}</p>}
      {data?.reason === 'NO_FREE_WINDOW' && <p role="status">{t('planNoFree')}</p>}
      {plan && <div>
        <p><strong>{time(plan.start)} – {time(plan.end)}</strong></p>
        <p>{new Intl.NumberFormat(locale, { style: 'percent', maximumFractionDigits: 1 }).format(plan.cleanPercentage / 100)} {t('cleanEnergy')}</p>
        {bay && <label className="plan-bay">{t('bookingBay')}
          <select value={bay.id} disabled={checking || refreshing} aria-describedby={checking || refreshing ? 'plan-availability' : undefined}
            onChange={(event) => setBayChoice({ start: plan.start, end: plan.end, id: event.target.value })}>
            {free.map(({ id, name }) => <option value={id} key={id}>{name}</option>)}
          </select>
        </label>}
        {(unavailable || refreshing) && <p id="plan-availability" role="status">
          {t(checking || refreshing ? 'availabilityLoading' : availability.error ? 'bookingAvailabilityError'
            : past ? 'bookingPast' : 'noBayInWindow')}
        </p>}
        {availability.error && <button type="button" onClick={availability.retry}>{t('retry')}</button>}
        <button className="book-window" type="button" disabled={unavailable || refreshing}
          aria-describedby={unavailable || refreshing ? 'plan-availability' : undefined} onClick={(event) => {
            if (bay) onBook({ chargerId: bay.id, chargerName: bay.name, startsAt: plan.start, hours }, event.currentTarget)
          }}>{t('book')}</button>
      </div>}
      {data?.forecastUntil && to && Date.parse(data.forecastUntil) < Date.parse(to) && (
        <p className="forecast-note">{t('forecastUntil', { time: time(data.forecastUntil) })}</p>
      )}
    </section>
  )
}
