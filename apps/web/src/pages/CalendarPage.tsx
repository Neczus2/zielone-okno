import { useLanguage } from '../i18n/language'
import { useCallback, useEffect, useRef, useState } from 'react'
import { DateTime } from 'luxon'
import { ApiError, getChargers, getChargingWindow, getForecast, getStationAvailability } from '../api/client'
import type { Booking, ChargingPlan, SavedReservation } from '../api/types'
import { defaultBookingHours, firstFreeStart, getBookingStart, type BookingDraft } from '../calendar/bookingSlots'
import { getDaySlots } from '../calendar/segments'
import { BestWindowCard } from '../components/BestWindowCard'
import { BookingDialog } from '../components/BookingDialog'
import { ChargingPlanCard } from '../components/ChargingPlanCard'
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

export function CalendarPage({ token, booking, highlightedReservation, onBookingChange, onLoginToBook, onExpired }: Props) {
  const { t, locale } = useLanguage()
  const [windowHours, setWindowHours] = useState(3)
  const [planHours, setPlanHours] = useState(3)
  const [success, setSuccess] = useState<{ name: string; start: string; end: string }>()
  const [planning, setPlanning] = useState(false)
  const [planRevision, setPlanRevision] = useState(0)
  const [scrollRequest, setScrollRequest] = useState(0)
  const [dayOffset, setDayOffset] = useState(() => {
    const start = booking?.startsAt ?? highlightedReservation?.startsAt
    return start ? Math.round(DateTime.fromISO(start).startOf('day').diff(DateTime.local().startOf('day'), 'days').days) : 0
  })
  const [plan, setPlan] = useState<ChargingPlan['plan']>(null)

  const calendarSection = useRef<HTMLElement>(null)
  const calendarScroller = useRef<HTMLDivElement>(null)
  const plannerSection = useRef<HTMLDivElement>(null)
  const successStatus = useRef<HTMLParagraphElement>(null)
  const bookingOpener = useRef<HTMLElement>(undefined)
  const now = DateTime.local().setLocale(locale)
  const day = now.startOf('day').plus({ days: dayOffset })
  const from = day.toJSDate().toISOString()
  const to = day.plus({ days: 1, hours: 6 }).toJSDate().toISOString()

  const loadAvailability = useCallback((signal: AbortSignal) => getStationAvailability({ from, to }, signal, token), [from, to, token])
  const availability = useRequest(loadAvailability)
  const forecast = useRequest(getForecast)
  const loadWindow = useCallback((signal: AbortSignal) => getChargingWindow(windowHours, signal), [windowHours])
  const bestWindow = useRequest(loadWindow)
  const start = bestWindow.data?.start
  const end = bestWindow.data?.end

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
  const bay = booking && (booking.chargerId ? chargers.find(({ id }) => id === booking.chargerId)
    : chargers.find((charger) => firstFreeStart(starts, now.toMillis(), charger.reservations)))
  const bookingStart = booking?.startsAt ? DateTime.fromISO(booking.startsAt)
    : bay ? firstFreeStart(starts, now.toMillis(), bay.reservations) : undefined
  const bookingHours = booking?.hours ?? (bookingStart && bay && bookingStart >= now
    ? defaultBookingHours(bookingStart, bay.reservations) : undefined)
  const selectedBooking = booking && {
    chargerId: booking.chargerId ?? bay?.id,
    chargerName: booking.chargerName ?? bay?.name,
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
    setPlanRevision((value) => value + 1)
  }

  function book(next: BookingDraft, opener?: HTMLElement) {
    bookingOpener.current = opener
    setSuccess(undefined)
    if (next.startsAt) showBookingDay(next.startsAt)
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
      if (opener?.isConnected && !opener.matches(':disabled')) opener.focus({ preventScroll: true })
      else calendarScroller.current?.focus({ preventScroll: true })
    })
  }

  const showBookingDay = useCallback((startsAt: string) => {
    const date = DateTime.fromISO(startsAt).startOf('day')
    setDayOffset(Math.max(0, Math.round(date.diff(DateTime.local().startOf('day'), 'days').days)))
  }, [])

  const showPlan = useCallback((next: ChargingPlan['plan'], navigate: boolean) => {
    setPlan(next)
    if (next && navigate) showBookingDay(next.start)
  }, [showBookingDay])
  const window = planning && plan ? plan : bestWindow.data

  const successStart = success && DateTime.fromISO(success.start).setLocale(locale)
  const successEnd = success && DateTime.fromISO(success.end).setLocale(locale)

  return (
    <main className="shell calendar-page">
      <div className="calendar-heading"><h1>{t('calendar')}</h1><p className="muted">{t('stationLocation')}</p></div>
      {success && successStart && successEnd && <p className="status-note" role="status" ref={successStatus} tabIndex={-1}>{t('bookingSuccess', {
        name: success.name, start: successStart.toFormat('ccc, d MMM, HH:mm'),
        end: successEnd.toFormat(successStart.hasSame(successEnd, 'day') ? 'HH:mm' : 'ccc, d MMM, HH:mm'),
      })}</p>}
      <div className="calendar-layout">
        <div className="calendar-planner">
          <BestWindowCard {...bestWindow} forecast={forecast.data?.slots} hours={windowHours} onHoursChange={setWindowHours}
              chargerName={quickBookingCharger?.name} bookingAvailability={bookingAvailability}
              retryAvailability={windowChargers.retry}
              onPlan={() => {
                setPlanning(true)
                requestAnimationFrame(() => plannerSection.current?.scrollIntoView?.({ block: 'start' }))
              }}
              onShowCalendar={(startsAt) => {
                setPlanning(false)
                showBookingDay(startsAt)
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
          day={day} now={now} dayOffset={dayOffset} onDayChange={setDayOffset} cleanestStart={start}
          window={window} busyWindow={allBaysBusy ? bestWindow.data : undefined}
          selection={selection ?? highlighted}
          forecast={forecast.data?.slots ?? []} forecastLoading={forecast.loading || forecast.refreshing}
          forecastError={forecast.error} retryForecast={forecast.retry}
          chargers={chargers} reservations={reservations} loading={availability.loading || availability.refreshing}
          error={availability.error} retry={availability.retry} onBook={selectTime}
          onNewBooking={(opener) => book({}, opener)} />
        <div className="range-planner" ref={plannerSection}>
          <button type="button" aria-expanded={planning} onClick={() => setPlanning(!planning)}>{t('rangePlanner')}</button>
          {planning && <ChargingPlanCard today={now.startOf('day')} hours={planHours} onHoursChange={setPlanHours}
            revision={planRevision} onBook={book} onPlan={showPlan} />}
        </div>
      </div>
      {selectedBooking && (
        <BookingDialog booking={selectedBooking} preferredHours={booking?.hours} day={day} starts={starts} chargers={chargers}
          forecast={forecast.data?.slots ?? []} token={token} onChange={onBookingChange} onClose={closeBooking}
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
