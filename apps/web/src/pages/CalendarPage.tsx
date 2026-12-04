import { useLanguage } from '../i18n/language'
import { useCallback, useEffect, useRef, useState } from 'react'
import { DateTime } from 'luxon'
import { ApiError, getChargers, getChargingWindow, getForecast, getStationAvailability } from '../api/client'
import type { Booking, SavedReservation } from '../api/types'
import { defaultBookingHours, firstFreeStart, getBookingStart, overlapsReservation, type BookingDraft } from '../calendar/bookingSlots'
import { getDaySlots } from '../calendar/segments'
import { BestWindowCard } from '../components/BestWindowCard'
import { BookingDialog } from '../components/BookingDialog'
import { DayCalendar } from '../components/DayCalendar'
import { useRequest } from '../hooks/useRequest'

type Props = {
  token?: string
  booking: BookingDraft | null
  highlightedReservation?: SavedReservation
  onBookingChange: (booking: BookingDraft | null) => void
  onLoginToBook: (booking: Booking) => void
  onExpired: (token: string) => void
}

function getDayOffset(startsAt: string, today: DateTime) {
  return Math.round(DateTime.fromISO(startsAt).startOf('day').diff(today.startOf('day'), 'days').days)
}

export function CalendarPage({ token, booking, highlightedReservation, onBookingChange, onLoginToBook, onExpired }: Props) {
  const { t, locale } = useLanguage()
  const [windowHours, setWindowHours] = useState(3)
  const [success, setSuccess] = useState<{ name: string; start: string; end: string }>()
  const [scrollRequest, setScrollRequest] = useState(0)
  const [selectedDayOffset, setSelectedDayOffset] = useState(() => {
    const start = booking?.startsAt ?? highlightedReservation?.startsAt
    return start ? getDayOffset(start, DateTime.local()) : undefined
  })
  const calendarSection = useRef<HTMLElement>(null)
  const calendarScroller = useRef<HTMLDivElement>(null)
  const successStatus = useRef<HTMLParagraphElement>(null)
  const bookingOpener = useRef<HTMLElement>(undefined)
  const loadWindow = useCallback((signal: AbortSignal) => getChargingWindow(windowHours, signal), [windowHours])
  const bestWindow = useRequest(loadWindow)
  const start = bestWindow.data?.start
  const end = bestWindow.data?.end
  const now = DateTime.local().setLocale(locale)
  const dayOffset = selectedDayOffset ?? (start ? Math.max(0, getDayOffset(start, now)) : 0)
  const day = now.startOf('day').plus({ days: dayOffset })
  const from = day.toJSDate().toISOString()
  const to = day.plus({ days: 1, hours: 6 }).toJSDate().toISOString()

  const loadAvailability = useCallback((signal: AbortSignal) => getStationAvailability({ from, to }, signal, token), [from, to, token])
  const availability = useRequest(loadAvailability)
  const forecast = useRequest(getForecast)

  const loadWindowChargers = useCallback((signal: AbortSignal) => (
    getChargers(signal, { from: start!, to: end! })
  ), [start, end])
  const windowChargers = useRequest(start && end ? loadWindowChargers : null)

  const chargers = availability.data?.chargers.map((charger) => ({
    ...charger,
    available: windowChargers.data?.chargers.find(({ id }) => id === charger.id)?.available,
  })) ?? []
  const quickBookingCharger = windowChargers.data?.chargers.find(({ available }) => available === true)
  const bookingAvailability = windowChargers.loading || windowChargers.refreshing ? 'loading'
    : windowChargers.error ? 'error' : quickBookingCharger ? 'free' : 'busy'
  const allBaysBusy = bookingAvailability === 'busy' && windowChargers.data?.chargers.length
    && windowChargers.data.chargers.every(({ available }) => available === false)
  const reservations = availability.data && Object.fromEntries(availability.data.chargers.map(({ id, reservations }) => [id, reservations]))
  const starts = booking ? getDaySlots(day).map(getBookingStart) : []
  const preferredStart = day.hasSame(now, 'day') ? now : day.set({ hour: 8 })
  const preferredBay = chargers.find(({ id }) => id === booking?.chargerId)
  const upcomingStarts = starts.filter((time) => time >= now)
  const orderedStarts = [...upcomingStarts.filter((time) => time >= preferredStart),
    ...upcomingStarts.filter((time) => time < preferredStart)]
  const preferredBayStart = !booking?.startsAt && preferredBay
    ? firstFreeStart(orderedStarts, now.toMillis(), preferredBay.reservations) : undefined
  const bookingStart = booking?.startsAt ? DateTime.fromISO(booking.startsAt)
    : preferredBayStart ?? orderedStarts.find((time) => chargers.some(({ reservations }) => !overlapsReservation(time, 1, reservations)))
  const bay = booking?.startsAt || preferredBayStart || !bookingStart ? preferredBay
    : chargers.find(({ reservations }) => !overlapsReservation(bookingStart, 1, reservations))
  const bookingHours = booking?.hours ?? (bookingStart && bay && bookingStart >= now
    ? defaultBookingHours(bookingStart, bay.reservations) : undefined)
  const selectedBooking = booking && {
    chargerId: bay?.id ?? booking.chargerId,
    chargerName: bay?.name ?? booking.chargerName,
    startsAt: bookingStart?.toUTC().toISO({ suppressMilliseconds: true }) ?? undefined,
    hours: bookingHours,
    comparisonStartsAt: booking.comparisonStartsAt,
  }
  const selectedEnd = bookingStart && bookingHours ? bookingStart.plus({ hours: bookingHours }).toISO() : null
  const selection = selectedBooking?.chargerId && selectedBooking.startsAt && selectedEnd
    ? { chargerId: selectedBooking.chargerId, start: selectedBooking.startsAt, end: selectedEnd } : undefined
  const highlighted = highlightedReservation && {
    chargerId: highlightedReservation.chargerId, start: highlightedReservation.startsAt, end: highlightedReservation.endsAt,
  }

  useEffect(() => {
    if (token && availability.error instanceof ApiError && availability.error.status === 401) onExpired(token)
  }, [availability.error, token, onExpired])

  useEffect(() => {
    if (highlightedReservation) calendarSection.current?.scrollIntoView?.({ block: 'start' })
  }, [highlightedReservation])

  function refreshAvailability() {
    availability.retry()
    windowChargers.retry()
  }

  function book(next: BookingDraft, opener?: HTMLElement, date = day.toISODate()!) {
    bookingOpener.current = opener
    setSuccess(undefined)
    showBookingDay(next.startsAt ?? date)
    onBookingChange(next)
  }

  function selectTime(startsAt: string, id: string) {
    const target = chargers.find((item) => item.id === id)
    if (target) {
      book({ chargerId: target.id, chargerName: target.name, startsAt })
    }
  }

  function closeBooking() {
    onBookingChange(null)
    requestAnimationFrame(() => {
      const opener = bookingOpener.current
      if (opener?.isConnected && !opener.matches(':disabled')) opener.focus()
      else calendarScroller.current?.focus()
    })
  }

  function showBookingDay(startsAt: string) {
    setSelectedDayOffset(Math.max(0, getDayOffset(startsAt, DateTime.local())))
  }

  function changeCalendarDay(offset: number) {
    setSelectedDayOffset(offset)
    if (selectedBooking && offset !== dayOffset) {
      onBookingChange({ chargerId: selectedBooking.chargerId, chargerName: selectedBooking.chargerName })
    }
  }

  const successStart = success && DateTime.fromISO(success.start).setLocale(locale)
  const successEnd = success && DateTime.fromISO(success.end).setLocale(locale)

  return (
    <main className="shell calendar-page">
      <div className="calendar-heading">
        <h1>{t('calendar')}</h1>
        <p className="muted">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" aria-hidden="true">
            <path d="M12 21S5 15.8 5 10a7 7 0 0 1 14 0c0 5.8-7 11-7 11Z" />
            <circle cx="12" cy="10" r="2.25" />
          </svg>
          {t('calendarLocation')}
        </p>
      </div>
      {success && successStart && successEnd && <p className="status-note" role="status" ref={successStatus} tabIndex={-1}>{t('bookingSuccess', {
        name: success.name, start: successStart.toFormat('ccc, d MMM, HH:mm'),
        end: successEnd.toFormat(successStart.hasSame(successEnd, 'day') ? 'HH:mm' : 'ccc, d MMM, HH:mm'),
      })}</p>}
      <div className="calendar-layout">
        <div className="calendar-planner">
          <BestWindowCard {...bestWindow} forecast={forecast.data?.slots} hours={windowHours} onHoursChange={(hours) => {
                setSelectedDayOffset(dayOffset)
                setWindowHours(hours)
              }}
              chargerName={quickBookingCharger?.name} bookingAvailability={bookingAvailability}
              retryAvailability={windowChargers.retry}
              onChooseOtherTime={(startsAt, opener) => book({}, opener, startsAt)}
              onShowCalendar={(startsAt) => {
                changeCalendarDay(Math.max(0, getDayOffset(startsAt, now)))
                setScrollRequest((value) => value + 1)
                if (matchMedia('(max-width: 999px)').matches) {
                  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)').matches
                  requestAnimationFrame(() => calendarSection.current?.scrollIntoView({ behavior: reducedMotion ? 'instant' : 'smooth' }))
                }
              }}
              onBook={(startsAt, opener) => {
                if (quickBookingCharger && bestWindow.data) book({ chargerId: quickBookingCharger.id,
                  chargerName: quickBookingCharger.name, startsAt, hours: bestWindow.data.hours }, opener)
              }} />
        </div>
        <DayCalendar section={calendarSection} scroller={calendarScroller} scrollRequest={scrollRequest}
          day={day} now={now} dayOffset={dayOffset} onDayChange={changeCalendarDay} cleanestStart={start}
          window={bestWindow.data} busyWindow={allBaysBusy ? bestWindow.data : undefined}
          selection={selection ?? highlighted}
          forecast={forecast.data?.slots ?? []} forecastLoading={forecast.loading || forecast.refreshing}
          forecastError={forecast.error} retryForecast={forecast.retry}
          chargers={chargers} reservations={reservations} loading={availability.loading || availability.refreshing}
          error={availability.error} retry={availability.retry} onBook={selectTime}
          onNewBooking={(opener) => book({}, opener)} />
      </div>
      {selectedBooking && (
        <BookingDialog booking={selectedBooking} preferredHours={booking?.hours} day={day} starts={starts} chargers={chargers}
          forecast={forecast.data?.slots ?? []} token={token} onChange={onBookingChange} onClose={closeBooking}
          onDateChange={(date) => changeCalendarDay(getDayOffset(date, now))}
          availabilityLoading={availability.loading || availability.refreshing} availabilityError={availability.error}
          retryAvailability={availability.retry} onLogin={onLoginToBook} onConflict={refreshAvailability}
          onExpired={onExpired} onSuccess={(saved, endsAt) => {
            onBookingChange(null)
            refreshAvailability()
            showBookingDay(saved.startsAt)
            setSuccess({ name: saved.chargerName, start: saved.startsAt, end: endsAt })
            requestAnimationFrame(() => successStatus.current?.focus())
          }} />
      )}
    </main>
  )
}
