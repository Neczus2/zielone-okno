import { useLanguage } from '../i18n/language'
import { useEffect, useRef, useState, type RefObject } from 'react'
import { DateTime } from 'luxon'
import type { Charger, ForecastSlot, Reservation } from '../api/types'
import { getBookingStart } from '../calendar/bookingSlots'
import { formatSlotTime, getDaySlots, getSegment } from '../calendar/segments'
import { PurityStrip, purityBands } from './PurityStrip'

const rowHeight = 24

type Props = {
  section?: RefObject<HTMLElement | null>
  scroller: RefObject<HTMLDivElement | null>
  scrollRequest?: number
  day: DateTime
  now: DateTime
  dayOffset: number
  onDayChange: (day: number) => void
  cleanestStart?: string
  window?: { start: string; end: string; chargerId?: string }
  busyWindow?: { start: string; end: string }
  selection?: { start: string; end: string; chargerId: string }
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
  onBook: (start: string, chargerId: string) => void
  onNewBooking: (opener: HTMLElement) => void
}

export function DayCalendar(props: Props) {
  const { t, errorText } = useLanguage()
  const { day, now, window, windowLoading, chargers, reservations, dayOffset, onDayChange } = props
  const rows = getDaySlots(day)
  const windowChargerId = window?.chargerId ?? chargers.find(({ available }) => available === true)?.id
  const firstOffset = Math.floor(dayOffset / 7) * 7
  const firstDay = now.startOf('day').plus({ days: firstOffset })
  const cleanestDay = props.cleanestStart && DateTime.fromISO(props.cleanestStart)
  const { scroller, selection } = props
  const selectedSegment = selection && getSegment(selection.start, selection.end, day)
  const busySegment = props.busyWindow && getSegment(props.busyWindow.start, props.busyWindow.end, day)
  const windowRow = (window && getSegment(window.start, window.end, day)?.startRow) ?? busySegment?.startRow
  const selectedRow = selectedSegment?.startRow
  const dayKey = day.toISODate()
  const previousScroll = useRef<{ day: string | null; selected: boolean }>(undefined)
  const [expandedDay, setExpandedDay] = useState<{ day: string | null; scrollRequest?: number }>()
  const fullDay = expandedDay?.day === dayKey && expandedDay.scrollRequest === props.scrollRequest
  const currentRow = rows.findIndex((time) => time.toMillis() >= now.toMillis())

  useEffect(() => {
    const closingSelection = previousScroll.current?.selected && selectedRow === undefined
      && previousScroll.current.day === dayKey
    previousScroll.current = { day: dayKey, selected: selectedRow !== undefined }
    const scrollRow = selectedRow ?? windowRow ?? currentRow
    const container = scroller.current
    if (!container || fullDay || closingSelection || (windowLoading && selectedRow === undefined && windowRow === undefined)) return
    container.scrollTop = Math.max(0, scrollRow - 4) * rowHeight
  }, [scroller, dayKey, selectedRow, windowRow, fullDay, currentRow, windowLoading, props.scrollRequest])
  const hasForecast = props.forecast.some(({ start, end }) =>
    Date.parse(start) < day.plus({ days: 1 }).toMillis() && Date.parse(end) > day.toMillis())

  return (
    <section ref={props.section} className="calendar" aria-labelledby="calendar-title">
      <div className="calendar-toolbar">
        <div>
          <h2 id="calendar-title">{t('calendarAll')}</h2>
        </div>
        <button type="button" onClick={(event) => props.onNewBooking(event.currentTarget)}>{t('bookingTitle')}</button>
      </div>
      <div className="day-navigation">
        <div className="day-arrow">
          <button type="button" aria-label={t('previousDay')} disabled={dayOffset === 0}
            onClick={() => onDayChange(dayOffset - 1)}>‹</button>
        </div>
        <div className="day-picker" role="group" aria-label={t('calendarDay')}>
          {Array.from({ length: 7 }, (_, index) => {
            const date = firstDay.plus({ days: index })
            const hasWindow = cleanestDay && date.hasSame(cleanestDay, 'day')
            return (
              <button type="button" key={date.toISODate()} aria-pressed={dayOffset === firstOffset + index}
                aria-current={date.hasSame(now, 'day') ? 'date' : undefined}
                aria-label={date.toFormat('cccc, d MMMM yyyy')} aria-description={hasWindow ? t('cleanestWindow') : undefined}
                onClick={() => onDayChange(firstOffset + index)}>
                <span>{date.toFormat('ccc')}</span><strong>{date.day}</strong>
                {hasWindow && <span className="day-window-mark" aria-hidden="true" />}
              </button>
            )
          })}
        </div>
        <div className="day-arrow">
          <button type="button" aria-label={t('nextDay')} onClick={() => onDayChange(dayOffset + 1)}>›</button>
        </div>
      </div>
      <div className="calendar-summary">
        <div>
          <p><strong>{day.toFormat('cccc, d MMMM yyyy')}</strong></p>
          <p className="muted">{t('localTime', { zone: now.zoneName ?? '' })}</p>
        </div>
        <button type="button" aria-expanded={fullDay}
          onClick={() => setExpandedDay(fullDay ? undefined : { day: dayKey, scrollRequest: props.scrollRequest })}>
          {t(fullDay ? 'compactCalendar' : 'fullCalendar')}
        </button>
      </div>
      {busySegment && <p className="calendar-window-note">{t('cleanestAllBusy')}</p>}
      <details className="purity-legend">
        <summary>{t('purityForecast')}</summary>
        <ul className="legend" aria-label={t('purity')}>
          <li><strong>{t('purity')}</strong></li>
          {purityBands.map((band, index) => <li key={band}><span className={`purity-${index}`} />{band}</li>)}
          <li><span className="purity-missing" />{t('noForecast')}</li>
        </ul>
      </details>
      <div className="forecast-status">{props.forecastLoading ? <p role="status">{t('forecastLoading')}</p> : props.forecastError ? (
        <div className="feedback" role="status">
          <p>{t('forecastError')}</p>
          <button type="button" onClick={props.retryForecast}>{t('retry')}</button>
        </div>
      ) : !hasForecast && <p role="status">{t('noForecastForDay')}</p>}</div>
      <div className="calendar-frame">
        <div className={`calendar-scroll ${fullDay ? 'calendar-full-day' : ''}`} ref={scroller} tabIndex={0} aria-label={t('calendarHours')}>
          <div className="calendar-grid calendar-days">
            <div className="time-heading">{t('hour')}</div>
            {chargers.map(({ id, name }) => (
              <div key={id}><strong>{name}</strong></div>
            ))}
          </div>
          <div className="calendar-grid">
            <div className="time-scale" aria-hidden="true">
              {rows.filter((_, row) => row % 2 === 0).map((start, hour) => (
                <div key={start.toMillis()} style={{ height: Math.min(2, rows.length - hour * 2) * rowHeight }}>
                  {formatSlotTime(start)}
                </div>
              ))}
              {busySegment && <span className="window-outline window-time-marker"
                style={{ top: busySegment.startRow * rowHeight, height: busySegment.rowCount * rowHeight }} />}
            </div>
            <PurityStrip key={dayKey} day={day} slots={props.forecast} totalRows={rows.length} />
            {chargers.map(({ id, name }) => {
              const busy = reservations?.[id]
              const best = window && windowChargerId === id && getSegment(window.start, window.end, day)
              const selected = selection?.chargerId === id && selectedSegment
              const overlap = window && busy?.some((reservation) =>
                Date.parse(reservation.startsAt) < Date.parse(window.end)
                  && Date.parse(reservation.endsAt) > Date.parse(window.start))
              return (
                <div className="day-track" key={id} role="group" aria-label={t('charger', { name })}
                  onClick={(event) => {
                    if (!busy) return
                    const row = Math.floor((event.clientY - event.currentTarget.getBoundingClientRect().top) / rowHeight)
                    const start = rows[row]
                    const iso = start && getBookingStart(start).toUTC().toISO({ suppressMilliseconds: true })
                    if (iso) props.onBook(iso, id)
                  }}>
                  <div className="day-lines" aria-hidden="true">
                    {rows.map((start) => <div key={start.toMillis()} />)}
                  </div>
                  {day.hasSame(now, 'day') && (
                    <div className="past-time" style={{ height: now.diff(day, 'minutes').minutes / 30 * rowHeight }} />
                  )}
                  {busy?.map((reservation) => {
                    const segment = getSegment(reservation.startsAt, reservation.endsAt, day)
                    if (!segment) return null
                    const startLabel = formatSlotTime(day.plus({ minutes: segment.startRow * 30 }))
                    const endRow = segment.startRow + segment.rowCount
                    const endLabel = endRow === rows.length ? '24:00' : formatSlotTime(day.plus({ minutes: endRow * 30 }))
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
                  {selected && (
                    <div className="window-outline booking-selection"
                      style={{ top: selected.startRow * rowHeight, height: selected.rowCount * rowHeight }}>
                      <span className="sr-only">{t('bookingSelection')}</span>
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
