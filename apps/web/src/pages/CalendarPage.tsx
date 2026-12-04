import { useLanguage } from '../i18n/language'
import { useCallback, useEffect, useRef, useState } from 'react'
import { DateTime } from 'luxon'
import { ApiError, getChargers, getChargingWindow, getForecast, getStationAvailability } from '../api/client'
import type { Booking, ChargingPlan } from '../api/types'
import { BestWindowCard } from '../components/BestWindowCard'
import { BookingDialog } from '../components/BookingDialog'
import { ChargerCards } from '../components/ChargerCards'
import { ChargingPlanCard } from '../components/ChargingPlanCard'
import { DurationPicker } from '../components/DurationPicker'
import { WeekCalendar } from '../components/WeekCalendar'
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
  const [selectedChargerId, setSelectedChargerId] = useState(booking?.chargerId)
  const [weekOffset, setWeekOffset] = useState(() => {
    if (!booking) return 0
    const start = DateTime.fromISO(booking.startsAt).startOf('day')
    return Math.max(0, Math.floor(start.diff(DateTime.local().startOf('day'), 'days').days / 7))
  })
  const [selectedDay, setSelectedDay] = useState<{ view: string; index: number }>()
  const [success, setSuccess] = useState<{ name: string; start: string; end: string }>()
  const [planning, setPlanning] = useState(false)
  const [planRevision, setPlanRevision] = useState(0)
  const [scrollRequest, setScrollRequest] = useState(0)
  const [dayMode, setDayMode] = useState(true)
  const [dayOffset, setDayOffset] = useState(() => booking
    ? Math.max(0, Math.round(DateTime.fromISO(booking.startsAt).startOf('day')
      .diff(DateTime.local().startOf('day'), 'days').days)) : 0)
  const [plan, setPlan] = useState<ChargingPlan['plan']>(null)

  const bookingOpener = useRef<HTMLElement>(undefined)
  const manualDetails = useRef<HTMLDetailsElement>(null)
  const [manualTarget, setManualTarget] = useState<Booking>()
  const now = DateTime.local().setLocale(locale)
  const count = dayMode ? 1 : 7
  const firstDay = now.startOf('day').plus({ days: dayMode ? dayOffset : weekOffset * 7 })
  const days = Array.from({ length: count }, (_, index) => firstDay.plus({ days: index }))
  const from = firstDay.toJSDate().toISOString()
  const to = firstDay.plus({ days: count, hours: 6 }).toJSDate().toISOString()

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
  const charger = chargers.find(({ id }) => id === selectedChargerId) ?? chargers[0]
  const quickBookingCharger = dayMode ? chargers.find(({ available }) => available === true)
    : charger?.available === true ? charger : undefined
  const chargerId = charger?.id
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
    onBook(next)
  }

  function selectTime(startsAt: string, id?: string, opener?: HTMLElement) {
    const target = id ? chargers.find((item) => item.id === id) : charger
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
      if (opener?.isConnected && !opener.matches(':disabled')) opener.focus()
      else focusManualBooking()
    })
  }

  const showPlan = useCallback((next: ChargingPlan['plan'], navigate: boolean) => {
    setPlan(next)
    if (next && navigate) {
      const day = DateTime.fromISO(next.start).startOf('day')
      const offset = Math.max(0, Math.round(day.diff(DateTime.local().startOf('day'), 'days').days))
      setDayOffset(offset)
      setWeekOffset(Math.floor(offset / 7))
      setSelectedChargerId(next.chargerId)
    }
  }, [])
  const view = `${from}/${start ?? ''}`
  const window = planning ? plan ?? undefined : bestWindow.data
  const startDay = window && DateTime.fromISO(window.start)
  const defaultDay = startDay ? Math.max(0, days.findIndex((day) => day.hasSame(startDay, 'day'))) : 0
  const mobileDay = selectedDay?.view === view ? selectedDay.index : defaultDay
  function showBookingDay(startsAt: string, id?: string) {
    const day = DateTime.fromISO(startsAt).startOf('day')
    const offset = Math.max(0, Math.round(day.diff(now.startOf('day'), 'days').days))
    const targetWeek = Math.floor(offset / 7)
    const targetFrom = now.startOf('day').plus({ days: targetWeek * 7 }).toJSDate().toISOString()
    if (id) setSelectedChargerId(id)
    setDayOffset(offset)
    setWeekOffset(targetWeek)
    setSelectedDay({ view: `${targetFrom}/${start ?? ''}`, index: offset % 7 })
  }

  const successStart = success && DateTime.fromISO(success.start).setLocale(locale)
  const successEnd = success && DateTime.fromISO(success.end).setLocale(locale)

  return (
    <main className="shell calendar-page">
      <h1>{t('planCharging')}</h1>
      {success && successStart && successEnd && <p className="status-note" role="status">{t('bookingSuccess', {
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
            : <BestWindowCard {...bestWindow} canBook={!!quickBookingCharger}
              bookingAvailability={windowChargers.loading || windowChargers.refreshing || availability.loading
                ? 'loading' : windowChargers.error || availability.error ? 'error'
                  : quickBookingCharger ? 'free' : 'busy'}
              retryAvailability={windowChargers.error ? windowChargers.retry : availability.retry}
              onPlan={() => setPlanning(true)}
              onShowCalendar={(startsAt) => {
                const freeBay = !windowChargers.error && !windowChargers.refreshing
                  ? chargers.find(({ available }) => available === true) : undefined
                showBookingDay(startsAt, dayMode ? undefined : freeBay?.id)
                setScrollRequest((value) => value + 1)
              }}
              onBook={(startsAt, opener) => selectTime(startsAt, quickBookingCharger?.id, opener)} />}
        </div>
        <div className="calendar-schedule">
          <div className="segmented">
            <button type="button" aria-pressed={dayMode} onClick={() => setDayMode(true)}>{t('dayView')}</button>
            <button type="button" aria-pressed={!dayMode} onClick={() => setDayMode(false)}>{t('weekView')}</button>
          </div>
          {!dayMode && <section aria-labelledby="chargers-title" className="charger-section">
            <h2 id="chargers-title">{t('chargers')}</h2>
            <ChargerCards chargers={chargers} selectedId={chargerId} onSelect={setSelectedChargerId} />
            {windowChargers.error && (
              <div className="feedback" role="status">
                <p>{t('windowChargerError')}</p>
                <button type="button" onClick={windowChargers.retry}>{t('retry')}</button>
              </div>
            )}
          </section>}
          <WeekCalendar scrollRequest={scrollRequest} hours={hours} manualDetails={manualDetails} manualTarget={manualTarget} days={days} now={now} mobileDay={dayMode ? 0 : mobileDay}
            onDayChange={(index) => setSelectedDay({ view, index })}
            weekOffset={dayMode ? dayOffset : weekOffset} onWeekChange={(offset) => {
              setSelectedDay(undefined)
              if (dayMode) setDayOffset(offset)
              else setWeekOffset(offset)
            }}
            chargerId={chargerId} chargerName={dayMode ? undefined : charger?.name}
            window={window} windowLoading={!planning && bestWindow.loading}
            forecast={forecast.data?.slots ?? []} forecastLoading={forecast.loading || forecast.refreshing}
            forecastError={forecast.error} retryForecast={forecast.retry}
            dayChargers={dayMode ? chargers : undefined} dayReservations={dayMode ? reservations : undefined}
            reservations={chargerId ? reservations?.[chargerId] : undefined}
            loading={availability.loading || availability.refreshing}
            error={availability.error} retry={availability.retry}
            onBook={selectTime} />
        </div>
      </div>
      {token && booking && (
        <BookingDialog booking={booking} token={token} onClose={closeBooking}
          reservations={reservations?.[booking.chargerId]} onConflict={refreshAvailability}
          onChooseAnother={(startsAt) => {
            onCloseBooking()
            showBookingDay(startsAt, booking.chargerId)
            setManualTarget({ ...booking, startsAt })
            requestAnimationFrame(focusManualBooking)
          }} onExpired={onExpired} onSuccess={(startsAt, endsAt) => {
            closeBooking()
            refreshAvailability()
            showBookingDay(startsAt, booking.chargerId)
            setSuccess({ name: booking.chargerName, start: startsAt, end: endsAt })
          }} />
      )}
    </main>
  )
}
