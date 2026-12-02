import { useEffect, useRef } from 'react'
import type { DateTime } from 'luxon'
import type { ChargingWindow, Reservation } from '../api/types'
import { getSegment } from '../calendar/segments'

const rowHeight = 24
const hours = Array.from({ length: 24 }, (_, hour) => String(hour).padStart(2, '0') + ':00')
const rows = Array.from({ length: 48 }, (_, index) => index)

type Props = {
  days: DateTime[]
  now: DateTime
  mobileDay: number
  onDayChange: (day: number) => void
  weekOffset: number
  onWeekChange: (week: number) => void
  chargerName?: string
  window?: ChargingWindow
  windowLoading: boolean
  reservations?: Reservation[]
  loading: boolean
  error?: Error
  retry: () => void
  onBook: (start: string) => void
}

export function WeekCalendar(props: Props) {
  const { days, now, mobileDay, window, windowLoading, reservations } = props
  const scroller = useRef<HTMLDivElement>(null)
  const row = (day: DateTime) => window && getSegment(window.start, window.end, day)?.startRow
  const firstWindowRow = days.map(row).find((value) => value !== undefined)
  const mobileWindowRow = row(days[mobileDay])
  const firstDay = days[0].toISODate()
  const windowStart = window?.start
  const windowOverlapsReservation = window && reservations?.some((reservation) => (
    Date.parse(reservation.startsAt) < Date.parse(window.end)
    && Date.parse(reservation.endsAt) > Date.parse(window.start)
  ))

  useEffect(() => {
    const container = scroller.current
    if (!container || windowLoading) return
    const mobile = matchMedia('(max-width: 719px)').matches
    const startRow = mobile ? mobileWindowRow : firstWindowRow
    container.scrollTop = (startRow === undefined ? 14 : Math.max(0, startRow - 2)) * rowHeight
  }, [firstDay, windowStart, firstWindowRow, mobileWindowRow, mobileDay, windowLoading])

  const forecastEnd = now.startOf('day').plus({ days: 3 })
  const lastDay = days[days.length - 1]

  return (
    <section className="calendar" aria-labelledby="calendar-title">
      <div className="calendar-toolbar">
        <div>
          <h2 id="calendar-title">Kalendarz{props.chargerName && ` · stanowisko ${props.chargerName}`}</h2>
          <p className="muted">Czas lokalny ({now.zoneName})</p>
        </div>
        <div className="week-controls" aria-label="Wybór tygodnia" role="group">
          <button type="button" aria-label="Poprzednie siedem dni" disabled={props.weekOffset === 0}
            onClick={() => props.onWeekChange(props.weekOffset - 1)}>‹</button>
          <button type="button" onClick={() => props.onWeekChange(0)}>Dziś</button>
          <button type="button" aria-label="Następne siedem dni"
            onClick={() => props.onWeekChange(props.weekOffset + 1)}>›</button>
        </div>
      </div>
      <div className="calendar-summary">
        <p>{days[0].toFormat('d LLL')} – {lastDay.toFormat('d LLL yyyy')}</p>
        <ul className="legend" aria-label="Legenda">
          <li><span className="key-free" />Wolne</li>
          <li><span className="key-busy" />Zajęte</li>
          <li><span className="key-own" />Twoja rezerwacja</li>
          <li><span className="key-window" />Najczystsze okno</li>
        </ul>
      </div>
      <div className="day-picker" role="group" aria-label="Dzień kalendarza">
        {days.map((day, index) => (
          <button type="button" key={day.toISODate()} aria-pressed={mobileDay === index}
            aria-label={day.toFormat('cccc, d MMMM')} onClick={() => props.onDayChange(index)}>
            <span>{day.toFormat('ccc')}</span><strong>{day.day}</strong>
          </button>
        ))}
      </div>
      <div className="calendar-frame">
        <div className="calendar-scroll" ref={scroller} tabIndex={0} aria-label="Godziny w kalendarzu">
          <div className="calendar-grid calendar-days">
            <div className="time-heading">Godz.</div>
            {days.map((day, index) => (
              <div className={index === mobileDay ? 'mobile-visible' : 'desktop-day'} key={day.toISODate()}>
                <strong>{day.toFormat('ccc, d LLL')}</strong>
                {day >= forecastEnd && <small>brak prognozy</small>}
              </div>
            ))}
          </div>
          <div className="calendar-grid">
            <div className="time-scale" aria-hidden="true">
              {hours.map((hour) => <div key={hour}>{hour}</div>)}
            </div>
            {days.map((day, index) => {
              const best = window && getSegment(window.start, window.end, day)
              return (
                <div className={`day-track ${index === mobileDay ? 'mobile-visible' : 'desktop-day'}`}
                  key={day.toISODate()} role="group" aria-label={day.toFormat('cccc, d MMMM')}
                  onClick={(event) => {
                    if (!reservations || !(event.target instanceof Element) || event.target.closest('.reservation')) return
                    const row = Math.floor((event.clientY - event.currentTarget.getBoundingClientRect().top) / rowHeight)
                    if (row < 0 || row >= rows.length) return
                    const start = day.set({ hour: Math.floor(row / 2), minute: row % 2 * 30 })
                    if (start.hour !== Math.floor(row / 2) || start.toMillis() < Date.now()) return
                    const iso = start.toISO()
                    if (iso) props.onBook(iso)
                  }}>
                  <div className="day-lines" aria-hidden="true">
                    {rows.map((index) => <div key={index} />)}
                  </div>
                  {day.hasSame(now, 'day') && (
                    <div className="past-time" style={{ height: (now.hour * 2 + now.minute / 30) * rowHeight }} />
                  )}
                  {reservations?.map((reservation) => {
                    const segment = getSegment(reservation.startsAt, reservation.endsAt, day)
                    return segment && (
                      <div className={`reservation ${reservation.isOwn ? 'own' : ''}`}
                        key={`${reservation.startsAt}/${reservation.endsAt}`}
                        style={{ top: segment.startRow * rowHeight, height: segment.rowCount * rowHeight }}>
                        {reservation.isOwn ? 'Twoja rezerwacja' : 'Zajęte'}
                      </div>
                    )
                  })}
                  {best && (
                    <div className="window-outline"
                      style={{ top: best.startRow * rowHeight, height: best.rowCount * rowHeight }}>
                      <span className={windowOverlapsReservation ? 'sr-only' : undefined}>Najczystsze okno</span>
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
              <p>{props.loading ? 'Sprawdzanie dostępności…' : props.error?.message ?? 'Nie można sprawdzić dostępności bez listy stanowisk.'}</p>
              {props.error && <button type="button" onClick={props.retry}>Spróbuj ponownie</button>}
            </div>
          </div>
        )}
      </div>
    </section>
  )
}
