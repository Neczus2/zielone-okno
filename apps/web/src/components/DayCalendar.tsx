import { useLanguage } from '../i18n/language'
import { useEffect, useState, type RefObject } from 'react'
import { DateTime } from 'luxon'
import type { Charger, ForecastSlot, Reservation } from '../api/types'
import { overlapsReservation } from '../calendar/bookingSlots'
import { getSegment } from '../calendar/segments'
import { PurityStrip, purityBands } from './PurityStrip'

const rowHeight = 24
const hours = Array.from({ length: 24 }, (_, hour) => String(hour).padStart(2, '0') + ':00')
const rows = Array.from({ length: 48 }, (_, index) => index)

type Props = {
  section?: RefObject<HTMLElement | null>
  scroller: RefObject<HTMLDivElement | null>
  scrollRequest?: number
  hours: number
  manualDetails: RefObject<HTMLDetailsElement | null>
  manualTarget?: { startsAt: string; chargerId: string }
  day: DateTime
  now: DateTime
  dayOffset: number
  onDayChange: (day: number) => void
  cleanestStart?: string
  window?: { start: string; end: string; chargerId?: string }
  forecast: ForecastSlot[]
  forecastLoading?: boolean
  forecastError?: Error
  retryForecast?: () => void
  chargers: Charger[]
  reservations?: Record<string, Reservation[]>
  windowLoading: boolean
  loading: boolean
  error?: Error
  retry: () => void
  onBook: (start: string, chargerId: string, opener?: HTMLElement) => void
}

export function DayCalendar(props: Props) {
  const { t, errorText } = useLanguage()
  const { day, now, window, windowLoading, chargers, reservations, dayOffset, onDayChange } = props
  const windowChargerId = window?.chargerId ?? chargers.find(({ available }) => available === true)?.id
  const firstOffset = dayOffset - dayOffset % 7
  const firstDay = now.startOf('day').plus({ days: firstOffset })
  const cleanestDay = props.cleanestStart && DateTime.fromISO(props.cleanestStart)
  const [manualBay, setManualBay] = useState<{ target: typeof props.manualTarget; id: string }>()
  const [manualStart, setManualStart] = useState('')
  const bay = chargers.find(({ id }) => id === (manualBay && manualBay.target === props.manualTarget ? manualBay.id : props.manualTarget?.chargerId)) ?? chargers[0]
  const busy = bay && reservations?.[bay.id]
  const options = rows.flatMap((index) => {
    const hour = Math.floor(index / 2)
    const start = day.set({ hour, minute: index % 2 * 30 })
    const iso = start.toISO()
    return iso && start.hour === hour && start.toMillis() >= now.toMillis()
      && busy && !overlapsReservation(start, props.hours, busy) ? [iso] : []
  })
  const chosenStart = options.includes(manualStart) ? manualStart : options[0]
  const { scroller } = props
  const windowRow = window && getSegment(window.start, window.end, day)?.startRow
  const dayKey = day.toISODate()

  useEffect(() => {
    const container = scroller.current
    if (!container || windowLoading) return
    container.scrollTop = (windowRow === undefined ? 14 : Math.max(0, windowRow - 2)) * rowHeight
  }, [scroller, dayKey, windowRow, windowLoading, props.scrollRequest])
  const hasForecast = props.forecast.some(({ start, end }) =>
    Date.parse(start) < day.plus({ days: 1 }).toMillis() && Date.parse(end) > day.toMillis())

  return (
    <section ref={props.section} className="calendar" aria-labelledby="calendar-title">
      <div className="calendar-toolbar">
        <div>
          <h2 id="calendar-title">{t('calendarAll')}</h2>
          <p className="muted">{t('localTime', { zone: now.zoneName ?? '' })}</p>
        </div>
        <div className="day-controls" aria-label={t('chooseDay')} role="group">
          <button type="button" aria-label={t('previousDay')} disabled={dayOffset === 0}
            onClick={() => onDayChange(dayOffset - 1)}>‹</button>
          <button type="button" onClick={() => onDayChange(0)}>{t('today')}</button>
          <button type="button" aria-label={t('nextDay')}
            onClick={() => onDayChange(dayOffset + 1)}>›</button>
        </div>
      </div>
      <div className="day-picker" role="group" aria-label={t('calendarDay')}>
        {Array.from({ length: 7 }, (_, index) => {
          const date = firstDay.plus({ days: index })
          const hasWindow = cleanestDay && date.hasSame(cleanestDay, 'day')
          return (
            <button type="button" key={date.toISODate()} aria-pressed={dayOffset === firstOffset + index}
              aria-label={date.toFormat('cccc, d MMMM yyyy')} aria-description={hasWindow ? t('cleanestWindow') : undefined}
              onClick={() => onDayChange(firstOffset + index)}>
              <span>{date.toFormat('ccc')}</span><strong>{date.day}</strong>
              {hasWindow && <span className="day-window-mark" aria-hidden="true" />}
            </button>
          )
        })}
      </div>
      <div className="calendar-summary">
        <p>{day.toFormat('cccc, d MMMM yyyy')}</p>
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
      <details className="manual-booking" ref={props.manualDetails}>
        <summary>{t('manualBooking')}</summary>
        <form className="action-group" onSubmit={(event) => {
          event.preventDefault()
          if (bay && chosenStart && !props.loading && !props.error) props.onBook(chosenStart, bay.id, event.nativeEvent instanceof SubmitEvent && event.nativeEvent.submitter instanceof HTMLElement
            ? event.nativeEvent.submitter : undefined)
        }}>
          <label>{t('chargers')}
            <select value={bay?.id ?? ''} onChange={(event) => setManualBay({ target: props.manualTarget, id: event.target.value })}>
              {chargers.map(({ id, name }) => <option key={id} value={id}>{name}</option>)}
            </select>
          </label>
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
            {chargers.map(({ id, name }) => (
              <div key={id}><strong>{name}</strong></div>
            ))}
          </div>
          <div className="calendar-grid">
            <div className="time-scale" aria-hidden="true">
              {hours.map((hour) => <div key={hour}>{hour}</div>)}
            </div>
            <PurityStrip key={dayKey} day={day} slots={props.forecast} />
            {chargers.map(({ id, name }) => {
              const busy = reservations?.[id]
              const best = window && windowChargerId === id && getSegment(window.start, window.end, day)
              const overlap = window && busy?.some((reservation) =>
                Date.parse(reservation.startsAt) < Date.parse(window.end)
                  && Date.parse(reservation.endsAt) > Date.parse(window.start))
              return (
                <div className="day-track" key={id} role="group" aria-label={t('charger', { name })}
                  onClick={(event) => {
                    if (!busy || !(event.target instanceof Element) || event.target.closest('.reservation, .purity-strip')) return
                    const row = Math.floor((event.clientY - event.currentTarget.getBoundingClientRect().top) / rowHeight)
                    if (row < 0 || row >= rows.length) return
                    const start = day.set({ hour: Math.floor(row / 2), minute: row % 2 * 30 })
                    if (start.hour !== Math.floor(row / 2) || start.toMillis() < Date.now()) return
                    const iso = start.toISO()
                    if (iso) props.onBook(iso, id)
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
                        <span aria-hidden="true" className="block-time">
                          <span>{startLabel}</span><span className="block-dash">–</span><span>{endLabel}</span>
                        </span>
                      </div>
                    )
                  })}
                  {best && (
                    <div className="window-outline"
                      style={{ top: best.startRow * rowHeight, height: best.rowCount * rowHeight }}>
                      <span className={overlap ? 'sr-only' : undefined}>{window.chargerId ? t('bestFree') : t('cleanestWindow')}</span>
                    </div>
                  )}
                </div>
              )
            })}
          </div>
        </div>
        {(props.loading || props.error || !reservations) && (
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
