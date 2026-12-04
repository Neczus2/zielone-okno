import { useLanguage } from '../i18n/language'
import { useCallback, useEffect, useRef, useState } from 'react'
import { DateTime } from 'luxon'
import { ApiError, getChargers, getChargingWindow, getForecast, getStationAvailability } from '../api/client'
import type { Booking, ChargingPlan } from '../api/types'
import { BestWindowCard } from '../components/BestWindowCard'
import { BookingDialog } from '../components/BookingDialog'
import { ChargingPlanCard } from '../components/ChargingPlanCard'
import { DurationPicker } from '../components/DurationPicker'
import { DayCalendar } from '../components/DayCalendar'
import { useRequest } from '../hooks/useRequest'

type Props = {
  token?: string
  booking: Booking | null
  onBook: (booking: Booking) => void
  onCloseBooking: () => void
  onExpired: (token: string) => void
}

export function CalendarPage({ token, booking, onBook, onCloseBooking, onExpired }: Props) {
  const { t, locale } = useLanguage()
  const [hours, setHours] = useState(booking?.hours ?? 3)
  const [success, setSuccess] = useState<{ name: string; start: string; end: string }>()
  const [planning, setPlanning] = useState(false)
  const [planRevision, setPlanRevision] = useState(0)
  const [scrollRequest, setScrollRequest] = useState(0)
  const [dayOffset, setDayOffset] = useState(() => booking
    ? Math.max(0, Math.round(DateTime.fromISO(booking.startsAt).startOf('day')
      .diff(DateTime.local().startOf('day'), 'days').days)) : 0)
  const [plan, setPlan] = useState<ChargingPlan['plan']>(null)

  const calendarSection = useRef<HTMLElement>(null)
  const calendarScroller = useRef<HTMLDivElement>(null)
  const successStatus = useRef<HTMLParagraphElement>(null)
  const bookingOpener = useRef<HTMLElement>(undefined)
  const manualDetails = useRef<HTMLDetailsElement>(null)
  const [manualTarget, setManualTarget] = useState<Booking>()
  const now = DateTime.local().setLocale(locale)
  const day = now.startOf('day').plus({ days: dayOffset })
  const from = day.toJSDate().toISOString()
  const to = day.plus({ days: 1, hours: 6 }).toJSDate().toISOString()

  const loadAvailability = useCallback((signal: AbortSignal) => getStationAvailability({ from, to }, signal, token), [from, to, token])
  const availability = useRequest(loadAvailability)
  const forecast = useRequest(getForecast)
  const loadWindow = useCallback((signal: AbortSignal) => getChargingWindow(hours, signal), [hours])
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
  const reservations = availability.data && Object.fromEntries(availability.data.chargers.map(({ id, reservations }) => [id, reservations]))

  useEffect(() => {
    if (token && availability.error instanceof ApiError && availability.error.status === 401) onExpired(token)
  }, [availability.error, token, onExpired])

  function refreshAvailability() {
    availability.retry()
    windowChargers.retry()
    setPlanRevision((value) => value + 1)
  }

  function book(next: Booking, opener?: HTMLElement) {
    bookingOpener.current = opener
    setSuccess(undefined)
    showBookingDay(next.startsAt)
    onBook(next)
  }

  function selectTime(startsAt: string, id?: string, opener?: HTMLElement) {
    const target = chargers.find((item) => item.id === id)
    if (target) {
      book({ chargerId: target.id, chargerName: target.name, startsAt, hours }, opener)
    }
  }

  function focusManualBooking() {
    if (!manualDetails.current) return
    manualDetails.current.open = true
    manualDetails.current.querySelector('summary')?.focus()
  }

  function closeBooking() {
    onCloseBooking()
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
  const window = planning ? plan ?? undefined : bestWindow.data

  const successStart = success && DateTime.fromISO(success.start).setLocale(locale)
  const successEnd = success && DateTime.fromISO(success.end).setLocale(locale)

  return (
    <main className="shell calendar-page">
      <h1>{t('planCharging')}</h1>
      {success && successStart && successEnd && <p className="status-note" role="status" ref={successStatus} tabIndex={-1}>{t('bookingSuccess', {
        name: success.name, start: successStart.toFormat('ccc, d MMM, HH:mm'),
        end: successEnd.toFormat(successStart.hasSame(successEnd, 'day') ? 'HH:mm' : 'ccc, d MMM, HH:mm'),
      })}</p>}
      <div className="calendar-layout">
        <div className="calendar-planner">
          <DurationPicker hours={hours} onChange={setHours} />
          <div className="segmented">
            <button type="button" aria-pressed={!planning} onClick={() => setPlanning(false)}>{t('nextDays')}</button>
            <button type="button" aria-pressed={planning} onClick={() => setPlanning(true)}>{t('planSlot')}</button>
          </div>
          {planning ? <ChargingPlanCard today={now.startOf('day')} hours={hours} revision={planRevision} onBook={book} onPlan={showPlan} />
            : <BestWindowCard {...bestWindow} chargerName={quickBookingCharger?.name}
              bookingAvailability={windowChargers.loading || windowChargers.refreshing
                ? 'loading' : windowChargers.error ? 'error'
                  : quickBookingCharger ? 'free' : 'busy'}
              retryAvailability={windowChargers.retry}
              onPlan={() => setPlanning(true)}
              onShowCalendar={(startsAt) => {
                showBookingDay(startsAt)
                setScrollRequest((value) => value + 1)
                if (matchMedia('(max-width: 999px)').matches) {
                  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)').matches
                  requestAnimationFrame(() => calendarSection.current?.scrollIntoView({ behavior: reducedMotion ? 'instant' : 'smooth' }))
                }
              }}
              onBook={(startsAt, opener) => {
                if (quickBookingCharger) book({ chargerId: quickBookingCharger.id,
                  chargerName: quickBookingCharger.name, startsAt, hours }, opener)
              }} />}
        </div>
        <DayCalendar section={calendarSection} scroller={calendarScroller} scrollRequest={scrollRequest} hours={hours} manualDetails={manualDetails} manualTarget={manualTarget}
          day={day} now={now} dayOffset={dayOffset} onDayChange={setDayOffset} cleanestStart={start}
          window={window} windowLoading={!planning && bestWindow.loading}
          forecast={forecast.data?.slots ?? []} forecastLoading={forecast.loading || forecast.refreshing}
          forecastError={forecast.error} retryForecast={forecast.retry}
          chargers={chargers} reservations={reservations} loading={availability.loading || availability.refreshing}
          error={availability.error} retry={availability.retry} onBook={selectTime} />
      </div>
      {token && booking && (
        <BookingDialog booking={booking} token={token} onClose={closeBooking}
          reservations={reservations?.[booking.chargerId]} availabilityLoading={availability.loading || availability.refreshing}
          onConflict={refreshAvailability}
          onChooseAnother={(startsAt) => {
            onCloseBooking()
            showBookingDay(startsAt)
            setManualTarget({ ...booking, startsAt })
            requestAnimationFrame(focusManualBooking)
          }} onExpired={onExpired} onSuccess={(startsAt, endsAt) => {
            onCloseBooking()
            refreshAvailability()
            showBookingDay(startsAt)
            setSuccess({ name: booking.chargerName, start: startsAt, end: endsAt })
            requestAnimationFrame(() => successStatus.current?.focus())
          }} />
      )}
    </main>
  )
}
