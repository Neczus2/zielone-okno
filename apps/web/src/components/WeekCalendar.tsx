import { useLanguage } from '../i18n/language'
import { useEffect, useRef, useState, type RefObject } from 'react'
import type { DateTime } from 'luxon'
import type { Charger, ForecastSlot, Reservation } from '../api/types'
import { overlapsReservation } from '../calendar/bookingSlots'
import { getSegment } from '../calendar/segments'
import { PurityStrip, purityBands } from './PurityStrip'

const rowHeight = 24
const hours = Array.from({ length: 24 }, (_, hour) => String(hour).padStart(2, '0') + ':00')
const rows = Array.from({ length: 48 }, (_, index) => index)

type Props = {
  scrollRequest?: number
  hours: number
  manualDetails: RefObject<HTMLDetailsElement | null>
  manualTarget?: { startsAt: string; chargerId: string }
  days: DateTime[]
  now: DateTime
  mobileDay: number
  onDayChange: (day: number) => void
  weekOffset: number
  onWeekChange: (week: number) => void
  chargerName?: string
  chargerId?: string
  window?: { start: string; end: string; chargerId?: string }
  forecast: ForecastSlot[]
  forecastLoading?: boolean
  forecastError?: Error
  retryForecast?: () => void
  dayChargers?: Charger[]
  dayReservations?: Record<string, Reservation[]>
  windowLoading: boolean
  reservations?: Reservation[]
  loading: boolean
  error?: Error
  retry: () => void
  onBook: (start: string, chargerId?: string, opener?: HTMLElement) => void
}

export function WeekCalendar(props: Props) {
  const { t, errorText } = useLanguage()
  const { days, now, mobileDay, window, windowLoading, reservations } = props
  const dayMode = props.dayChargers !== undefined
  const windowChargerId = window?.chargerId ?? props.dayChargers?.find(({ available }) => available)?.id
  const columns = props.dayChargers
    ? props.dayChargers.map((charger) => ({ day: days[0], charger }))
    : days.map((day) => ({ day, charger: undefined }))
  const [manualBay, setManualBay] = useState<{ target: typeof props.manualTarget; id: string }>()
  const [manualDay, setManualDay] = useState<{ target: typeof props.manualTarget; date: string }>()
  const [manualStart, setManualStart] = useState('')
  const bay = props.dayChargers?.find(({ id }) => id === (manualBay && manualBay.target === props.manualTarget ? manualBay.id : props.manualTarget?.chargerId)) ?? props.dayChargers?.[0]
  const date = days.find((day) => day.toISODate() === (manualDay && manualDay.target === props.manualTarget ? manualDay.date : undefined)) ?? days[mobileDay]
  const busy = dayMode && bay ? props.dayReservations?.[bay.id] : reservations
  const options = rows.flatMap((index) => {
    const hour = Math.floor(index / 2)
    const start = date.set({ hour, minute: index % 2 * 30 })
    const iso = start.toISO()
    return iso && start.hour === hour && start.toMillis() >= now.toMillis()
      && busy && !overlapsReservation(start, props.hours, busy) ? [iso] : []
  })
  const chosenStart = options.includes(manualStart) ? manualStart : options[0]
  const scroller = useRef<HTMLDivElement>(null)
  const row = (day: DateTime) => window && getSegment(window.start, window.end, day)?.startRow
  const firstWindowRow = days.map(row).find((value) => value !== undefined)
  const mobileWindowRow = row(days[mobileDay])
  const firstDay = days[0].toISODate()
  const windowStart = window?.start

  useEffect(() => {
    const container = scroller.current
    if (!container || windowLoading) return
    const mobile = !dayMode && matchMedia('(max-width: 719px)').matches
    const startRow = mobile ? mobileWindowRow : firstWindowRow
    container.scrollTop = (startRow === undefined ? 14 : Math.max(0, startRow - 2)) * rowHeight
  }, [dayMode, firstDay, windowStart, firstWindowRow, mobileWindowRow, mobileDay, windowLoading, props.scrollRequest])

  const forecastEnd = now.startOf('day').plus({ days: 3 })
  const forecastDay = days[mobileDay]
  const hasForecast = props.forecast.some(({ start, end }) =>
    Date.parse(start) < forecastDay.plus({ days: 1 }).toMillis() && Date.parse(end) > forecastDay.toMillis())
  const lastDay = days[days.length - 1]

  return (
    <section className={`calendar ${dayMode ? 'calendar-day' : ''}`} aria-labelledby="calendar-title">
      <div className="calendar-toolbar">
        <div>
          <h2 id="calendar-title">{dayMode ? t('calendarAll') : props.chargerName
            ? t('calendarCharger', { name: props.chargerName }) : t('calendar')}</h2>
          <p className="muted">{t('localTime', { zone: now.zoneName ?? '' })}</p>
        </div>
        <div className="week-controls" aria-label={dayMode ? t('chooseDay') : t('chooseWeek')} role="group">
          <button type="button" aria-label={dayMode ? t('previousDay') : t('previousWeek')} disabled={props.weekOffset === 0}
            onClick={() => props.onWeekChange(props.weekOffset - 1)}>‹</button>
          <button type="button" onClick={() => props.onWeekChange(0)}>{t('today')}</button>
          <button type="button" aria-label={dayMode ? t('nextDay') : t('nextWeek')}
            onClick={() => props.onWeekChange(props.weekOffset + 1)}>›</button>
        </div>
      </div>
      <div className="calendar-summary">
        <p>{dayMode ? days[0].toFormat('cccc, d MMMM yyyy') : `${days[0].toFormat('d LLL')} – ${lastDay.toFormat('d LLL yyyy')}`}</p>
        <ul className="legend" aria-label={t('legend')}>
          <li><span className="key-free" />{t('free')}</li>
          <li><span className="key-busy" />{t('busy')}</li>
          <li><span className="key-own" />{t('ownBooking')}</li>
          <li><span className="key-window" />{t(window?.chargerId ? 'bestFree' : 'cleanestWindow')}</li>
        </ul>
      </div>
      <ul className="legend purity-legend" aria-label={t('purity')}>
        <li><strong>{t('purity')}</strong></li>
        {purityBands.map((band, index) => <li key={band}><span className={`purity-${index}`} />{band}</li>)}
        <li><span className="purity-missing" />{t('noForecast')}</li>
      </ul>
      <div className="forecast-status">{props.forecastLoading ? <p role="status">{t('forecastLoading')}</p> : props.forecastError ? (
        <div className="feedback" role="status">
          <p>{t('forecastError')}</p>
          <button type="button" onClick={props.retryForecast}>{t('retry')}</button>
        </div>
      ) : !hasForecast && <p role="status">{t('noForecastForDay')}</p>}</div>
      {!dayMode && <div className="day-picker" role="group" aria-label={t('calendarDay')}>
        {days.map((day, index) => (
          <button type="button" key={day.toISODate()} aria-pressed={mobileDay === index}
            aria-label={day.toFormat('cccc, d MMMM')} onClick={() => props.onDayChange(index)}>
            <span>{day.toFormat('ccc')}</span><strong>{day.day}</strong>
          </button>
        ))}
      </div>}
      <details className="manual-booking" ref={props.manualDetails}>
        <summary>{t('manualBooking')}</summary>
        <form className="action-group" onSubmit={(event) => {
          event.preventDefault()
          if (chosenStart && !props.loading && !props.error) props.onBook(chosenStart, bay?.id, event.nativeEvent instanceof SubmitEvent && event.nativeEvent.submitter instanceof HTMLElement
            ? event.nativeEvent.submitter : undefined)
        }}>
          {dayMode ? <label>{t('chargers')}
            <select value={bay?.id ?? ''} onChange={(event) => setManualBay({ target: props.manualTarget, id: event.target.value })}>
              {props.dayChargers?.map(({ id, name }) => <option key={id} value={id}>{name}</option>)}
            </select>
          </label> : <label>{t('chooseDay')}
            <select value={date.toISODate() ?? ''} onChange={(event) => setManualDay({ target: props.manualTarget, date: event.target.value })}>
              {days.map((day) => <option key={day.toISODate()} value={day.toISODate() ?? ''}>{day.toFormat('ccc, d MMM')}</option>)}
            </select>
          </label>}
          <label>{t('bookingStart')}
            <select value={chosenStart ?? ''} disabled={!chosenStart || props.loading || !!props.error}
              onChange={(event) => setManualStart(event.target.value)}>
              {!chosenStart && <option value="">{t('noManualStarts')}</option>}
              {options.map((iso) => <option key={iso} value={iso}>{iso.slice(11, 16)}</option>)}
            </select>
          </label>
          <button type="submit" disabled={!chosenStart || props.loading || !!props.error}>{t('chooseSlot')}</button>
        </form>
      </details>
      <div className="calendar-frame">
        <div className="calendar-scroll" ref={scroller} tabIndex={0} aria-label={t('calendarHours')}>
          <div className="calendar-grid calendar-days">
            <div className="time-heading">{t('hour')}</div>
            {columns.map(({ day, charger }, index) => (
              <div className={dayMode || index === mobileDay ? 'mobile-visible' : 'desktop-day'} key={charger?.id ?? day.toISODate()}>
                <strong>{charger?.name ?? day.toFormat('ccc, d LLL')}</strong>
                {!dayMode && day >= forecastEnd && <small>{t('noForecast')}</small>}
              </div>
            ))}
          </div>
          <div className="calendar-grid">
            <div className="time-scale" aria-hidden="true">
              {hours.map((hour) => <div key={hour}>{hour}</div>)}
            </div>
            {dayMode && <PurityStrip key={firstDay} day={days[0]} slots={props.forecast} />}
            {columns.map(({ day, charger }, index) => {
              const busy = charger ? props.dayReservations?.[charger.id] : reservations
              const hasWindow = window && (dayMode ? windowChargerId === charger?.id
                : !window.chargerId || window.chargerId === props.chargerId)
              const best = hasWindow && getSegment(window.start, window.end, day)
              const overlap = window && busy?.some((reservation) =>
                Date.parse(reservation.startsAt) < Date.parse(window.end)
                  && Date.parse(reservation.endsAt) > Date.parse(window.start))
              return (
                <div className={`day-track ${dayMode || index === mobileDay ? 'mobile-visible' : 'desktop-day'}`}
                  key={charger?.id ?? day.toISODate()} role="group" aria-label={charger ? t('charger', { name: charger.name }) : day.toFormat('cccc, d MMMM')}
                  onClick={(event) => {
                    if (!busy || !(event.target instanceof Element) || event.target.closest('.reservation, .purity-strip')) return
                    const row = Math.floor((event.clientY - event.currentTarget.getBoundingClientRect().top) / rowHeight)
                    if (row < 0 || row >= rows.length) return
                    const start = day.set({ hour: Math.floor(row / 2), minute: row % 2 * 30 })
                    if (start.hour !== Math.floor(row / 2) || start.toMillis() < Date.now()) return
                    const iso = start.toISO()
                    if (iso) props.onBook(iso, charger?.id)
                  }}>
                  <div className="day-lines" aria-hidden="true">
                    {rows.map((index) => <div key={index} />)}
                  </div>
                  {day.hasSame(now, 'day') && (
                    <div className="past-time" style={{ height: (now.hour * 2 + now.minute / 30) * rowHeight }} />
                  )}
                  {busy?.map((reservation) => {
                    const segment = getSegment(reservation.startsAt, reservation.endsAt, day)
                    if (!segment) return null
                    const startLabel = day.set({ hour: Math.floor(segment.startRow / 2),
                      minute: segment.startRow % 2 * 30 }).toFormat('HH:mm')
                    const endRow = segment.startRow + segment.rowCount
                    const endLabel = endRow === 48 ? '24:00' : day.set({ hour: Math.floor(endRow / 2),
                      minute: endRow % 2 * 30 }).toFormat('HH:mm')
                    return (
                      <div className={`reservation ${reservation.isOwn ? 'own' : ''}`}
                        key={`${reservation.startsAt}/${reservation.endsAt}`}
                        style={{ top: segment.startRow * rowHeight, height: segment.rowCount * rowHeight }}>
                        <span className="sr-only">{t(reservation.isOwn ? 'ownBooking' : 'busy')} {startLabel} {t('to')} {endLabel}</span>
                        <span aria-hidden="true" className="block-status">{t(reservation.isOwn ? 'ownBooking' : 'busy')}</span>
                        {reservation.isOwn && <span aria-hidden="true" className="block-status-short">{t('ownBookingShort')}</span>}
                        {dayMode && <span aria-hidden="true" className="block-time">
                          <span>{startLabel}</span><span className="block-dash">–</span><span>{endLabel}</span>
                        </span>}
                      </div>
                    )
                  })}
                  {best && (
                    <div className="window-outline"
                      style={{ top: best.startRow * rowHeight, height: best.rowCount * rowHeight }}>
                      <span className={overlap ? 'sr-only' : undefined}>{window.chargerId ? t('bestFree') : t('cleanestWindow')}</span>
                    </div>
                  )}
                  {!dayMode && <PurityStrip day={day} slots={props.forecast} />}
                </div>
              )
            })}
          </div>
        </div>
        {(props.loading || props.error || (dayMode ? !props.dayReservations : !reservations)) && (
          <div className="calendar-overlay">
            <div className="feedback" role="status">
              {props.loading && <div className="loading-skeleton" aria-hidden="true"><span /><span /><span /></div>}
              <p>{props.loading ? t('availabilityLoading') : props.error ? errorText(props.error) : t('availabilityMissing')}</p>
              {props.error && <button type="button" onClick={props.retry}>{t('retry')}</button>}
            </div>
          </div>
        )}
      </div>
    </section>
  )
}
