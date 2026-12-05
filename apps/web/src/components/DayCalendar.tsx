import { useLanguage } from '../i18n/language'
import { useEffect, useRef, useState, type RefObject } from 'react'
import { DateTime } from 'luxon'
import type { Charger, ForecastSlot, Reservation } from '../api/types'
import { getBookingStart } from '../calendar/bookingSlots'
import { clipSegment, formatSlotTime, getDaySlots, getSegment } from '../calendar/segments'
import { PurityStrip, purityBands } from './PurityStrip'

export type CalendarJump = { kind?: 'window' | 'reservation' }

type Props = {
  scroller: RefObject<HTMLDivElement | null>
  jump?: CalendarJump
  windowLoading?: boolean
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
  loading: boolean
  error?: Error
  retry: () => void
  onBook: (start: string, chargerId: string) => void
  onNewBooking: (opener: HTMLElement) => void
}

export function DayCalendar(props: Props) {
  const { t, errorText } = useLanguage()
  const { day, now, window, chargers, reservations, dayOffset, onDayChange } = props
  const rows = getDaySlots(day)
  const windowChargerId = window?.chargerId ?? chargers.find(({ available }) => available === true)?.id
  const firstOffset = Math.floor(dayOffset / 7) * 7
  const firstDay = now.startOf('day').plus({ days: firstOffset })
  const cleanestDay = props.cleanestStart && DateTime.fromISO(props.cleanestStart)
  const { scroller, selection, jump, windowLoading, loading } = props
  const jumpTarget = useRef<HTMLElement | null>(null)
  const lastJump = useRef<CalendarJump>(undefined)
  function setJumpTarget(element: HTMLElement | null) {
    jumpTarget.current = element
  }
  const selectedSegment = selection ? getSegment(selection.start, selection.end, day) : null
  const busySegment = props.busyWindow ? getSegment(props.busyWindow.start, props.busyWindow.end, day) : null
  const bestSegment = window ? getSegment(window.start, window.end, day) : null
  const dayKey = day.toISODate()
  const [expandedDay, setExpandedDay] = useState<{ day: string | null; jump?: CalendarJump }>()
  const fullDay = expandedDay?.day === dayKey && expandedDay.jump === jump
  const windowSegment = bestSegment ?? busySegment
  const target = jump?.kind === 'window' ? windowSegment ?? selectedSegment : selectedSegment ?? windowSegment
  const elapsedRows = now.diff(day, 'minutes').minutes / 30
  const anchor = target?.startRow ?? elapsedRows
  const rowCount = fullDay ? rows.length : Math.min(rows.length, Math.max(12, Math.ceil((target?.rowCount ?? 0) / 2) * 2 + 4))
  const firstRow = fullDay ? 0 : Math.min(rows.length - rowCount, Math.max(0, Math.floor((anchor - 4) / 2) * 2))
  const visibleRows = rows.slice(firstRow, firstRow + rowCount)
  const clip = (segment: ReturnType<typeof getSegment>) => clipSegment(segment, firstRow, rowCount)
  const position = (segment: NonNullable<ReturnType<typeof getSegment>>) => ({
    top: `calc(${segment.startRow / rowCount * 100}% + 2px)`,
    height: `calc(${segment.rowCount / rowCount * 100}% - 4px)`,
  })
  const segmentTimes = ({ startRow, rowCount }: NonNullable<ReturnType<typeof getSegment>>) => {
    const start = day.plus({ minutes: (startRow + firstRow) * 30 })
    const end = start.plus({ minutes: rowCount * 30 })
    return [formatSlotTime(start), end.hasSame(day, 'day') ? formatSlotTime(end) : '24:00']
  }
  const busyMarker = clip(busySegment)
  const pastRows = Math.max(0, Math.min(rowCount, elapsedRows - firstRow))
  const visibleStart = visibleRows[0]
  const visibleEnd = visibleRows.at(-1)?.plus({ minutes: 30 })
  const visibleRange = visibleStart && visibleEnd
    ? `${formatSlotTime(visibleStart)}–${visibleEnd.hasSame(day, 'day') ? formatSlotTime(visibleEnd) : '24:00'}` : undefined
  const zone = now.zoneName === 'Europe/Warsaw' ? t('warsaw') : now.zoneName
  const offset = (visibleStart ?? day).toFormat('Z')
  const hasForecast = props.forecast.some(({ start, end }) =>
    Date.parse(start) < day.plus({ days: 1 }).toMillis() && Date.parse(end) > day.toMillis())
  const missingForecast = !hasForecast && !props.forecastLoading && !props.forecastError

  useEffect(() => {
    if (!jump?.kind || jump === lastJump.current || loading || (jump.kind === 'window' && windowLoading)) return
    const grid = scroller.current
    const marker = jumpTarget.current
    if (!grid) return

    lastJump.current = jump
    const focusTarget = marker?.closest('[aria-hidden="true"]') ? grid : marker ?? grid
    focusTarget.focus({ preventScroll: true })
    const scrollTarget = marker ?? grid
    const reducedMotion = globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches
    scrollTarget.scrollIntoView?.({ block: 'center', inline: 'nearest', behavior: reducedMotion ? 'instant' : 'smooth' })
  }, [jump, loading, scroller, windowLoading])

  return (
    <section className="calendar" aria-labelledby="calendar-title">
      <div className="calendar-toolbar">
        <h2 id="calendar-title">{t('calendarAll')}</h2>
        <button type="button" onClick={(event) => props.onNewBooking(event.currentTarget)}>{t('bookingTitle')}</button>
      </div>
      <div className="day-navigation">
        <div className="day-arrow">
          <button type="button" aria-label={t('previousDay')} disabled={dayOffset === 0}
            onClick={() => onDayChange(dayOffset - 1)}>
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" aria-hidden="true"><path d="m15 6-6 6 6 6" /></svg>
          </button>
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
          <button type="button" aria-label={t('nextDay')} onClick={() => onDayChange(dayOffset + 1)}>
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" aria-hidden="true"><path d="m9 6 6 6-6 6" /></svg>
          </button>
        </div>
      </div>
      <div className="calendar-summary">
        <p><strong>{day.toLocaleString({ weekday: 'long', day: 'numeric', month: 'long' })}</strong></p>
        <small>{[zone, `UTC${offset}`, visibleRange].filter(Boolean).join(' · ')}</small>
      </div>
      {busySegment && <p className="calendar-window-note">{t('cleanestAllBusy')}</p>}
      <div className="calendar-grid-tools">
        <details className={`purity-legend${hasForecast ? ' has-forecast' : ''}`}>
          <summary>{t(missingForecast ? 'noForecastForDay' : 'forecastEveryHalfHour')}</summary>
          <ul className="legend" aria-label={t('purity')}>
            <li><strong>{t('purity')}</strong></li>
            {purityBands.map((band, index) => <li key={band}><span className={`purity-${index}`} />{t(band)}</li>)}
            <li><span className="purity-missing" />{t('noForecast')}</li>
          </ul>
        </details>
        <button type="button" aria-expanded={fullDay} aria-controls="calendar-hours"
          onClick={() => setExpandedDay(fullDay ? undefined : { day: dayKey, jump })}>
          {t(fullDay ? 'compactCalendar' : 'fullCalendar')}
        </button>
      </div>
      <div className="forecast-status">{props.forecastLoading ? <p role="status">{t('forecastLoading')}</p> : props.forecastError ? (
        <div className="feedback" role="status">
          <p>{t('forecastError')}</p>
          <button type="button" onClick={props.retryForecast}>{t('retry')}</button>
        </div>
      ) : null}</div>
      <div id="calendar-hours" className="calendar-frame">
        <div className="calendar-scroll" ref={scroller} tabIndex={0} aria-label={t('calendarHours')}>
          <div className="calendar-grid calendar-days">
            <div className="time-heading"><span className="sr-only">{t('hour')}</span></div>
            {chargers.map(({ id, name }) => (
              <div key={id}><strong>{name}</strong></div>
            ))}
          </div>
          <div className="calendar-grid">
            <div className="time-scale" aria-hidden="true">
              {visibleRows.filter((_, row) => row % 2 === 0).map((start) => (
                <div key={start.toMillis()}>
                  {formatSlotTime(start)}
                </div>
              ))}
              {busyMarker && <span ref={jump?.kind === 'window' ? setJumpTarget : undefined}
                className="window-outline window-time-marker" style={position(busyMarker)} />}
            </div>
            <PurityStrip key={dayKey} day={day} slots={props.forecast} firstRow={firstRow} totalRows={rowCount} />
            {chargers.map(({ id, name }) => {
              const busy = reservations?.[id]
              const best = windowChargerId === id && clip(bestSegment)
              const bestTimes = best && segmentTimes(best)
              const selected = selection?.chargerId === id && clip(selectedSegment)
              const overlap = window && busy?.some((reservation) =>
                Date.parse(reservation.startsAt) < Date.parse(window.end)
                  && Date.parse(reservation.endsAt) > Date.parse(window.start))
              return (
                <div className="day-track" key={id} role="group" aria-label={t('charger', { name })}
                  onClick={(event) => {
                    if (!busy) return
                    const { top, height } = event.currentTarget.getBoundingClientRect()
                    const row = Math.floor((event.clientY - top) / height * rowCount)
                    const start = visibleRows[row]
                    const iso = start && getBookingStart(start).toUTC().toISO({ suppressMilliseconds: true })
                    if (iso) props.onBook(iso, id)
                  }}>
                  {pastRows > 0 && (
                    <div className="past-time" style={{ height: `${pastRows / rowCount * 100}%` }} />
                  )}
                  <div className="day-lines" aria-hidden="true">
                    {visibleRows.map((start) => <div key={start.toMillis()} />)}
                  </div>
                  {busy?.map((reservation) => {
                    const segment = clip(getSegment(reservation.startsAt, reservation.endsAt, day))
                    if (!segment) return null
                    const [startLabel, endLabel] = segmentTimes(segment)
                    const isJumpTarget = jump?.kind === 'reservation' && selection?.chargerId === id && reservation.isOwn
                      && Date.parse(reservation.startsAt) === Date.parse(selection.start)
                      && Date.parse(reservation.endsAt) === Date.parse(selection.end)
                    return (
                      <div className={`reservation ${reservation.isOwn ? 'own' : ''}`}
                        key={`${reservation.startsAt}/${reservation.endsAt}`}
                        ref={isJumpTarget ? setJumpTarget : undefined}
                        tabIndex={isJumpTarget ? -1 : undefined}
                        style={position(segment)}>
                        <span className="sr-only">{t(reservation.isOwn ? 'ownBooking' : 'busy')} {startLabel} {t('to')} {endLabel}</span>
                        <span aria-hidden="true" className="block-status">{t(reservation.isOwn ? 'ownBooking' : 'busy')}</span>
                        {reservation.isOwn && <span aria-hidden="true" className="block-status-short">{t('ownBookingShort')}</span>}
                        {isJumpTarget && <span aria-hidden="true" className="block-time">{startLabel}–{endLabel}</span>}
                      </div>
                    )
                  })}
                  {best && bestTimes && (
                    <div className="window-outline" style={position(best)}
                      ref={jump?.kind === 'window' && !busyMarker ? setJumpTarget : undefined}
                      tabIndex={jump?.kind === 'window' ? -1 : undefined}>
                      <span className={overlap ? 'sr-only' : 'block-status'}>{t(window?.chargerId ? 'bestFree' : 'cleanestWindow')}</span>
                      {!overlap && <>
                        <span aria-hidden="true" className="block-status-short">{t('windowShort')}</span>
                        <span className="block-time">{bestTimes.join('–')}</span>
                      </>}
                    </div>
                  )}
                  {selected && (
                    <div className="window-outline booking-selection" style={position(selected)}>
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
