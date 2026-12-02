import { useCallback, useEffect, useState } from 'react'
import { DateTime } from 'luxon'
import { ApiError, getAvailability, getChargers, getChargingWindow, getForecast } from '../api/client'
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
  const [hours, setHours] = useState(booking?.hours ?? 3)
  const [selectedChargerId, setSelectedChargerId] = useState(booking?.chargerId)
  const [weekOffset, setWeekOffset] = useState(() => {
    if (!booking) return 0
    const start = DateTime.fromISO(booking.startsAt).startOf('day')
    return Math.max(0, Math.floor(start.diff(DateTime.local().startOf('day'), 'days').days / 7))
  })
  const [selectedDay, setSelectedDay] = useState<{ view: string; index: number }>()
  const [message, setMessage] = useState('')
  const [planning, setPlanning] = useState(false)
  const [planRevision, setPlanRevision] = useState(0)
  const [dayMode, setDayMode] = useState(true)
  const [dayOffset, setDayOffset] = useState(() => booking
    ? Math.max(0, Math.round(DateTime.fromISO(booking.startsAt).startOf('day')
      .diff(DateTime.local().startOf('day'), 'days').days)) : 0)
  const [plan, setPlan] = useState<ChargingPlan['plan']>(null)

  const now = DateTime.local().setLocale('pl')
  const count = dayMode ? 1 : 7
  const firstDay = now.startOf('day').plus({ days: dayMode ? dayOffset : weekOffset * 7 })
  const days = Array.from({ length: count }, (_, index) => firstDay.plus({ days: index }))
  const from = firstDay.toJSDate().toISOString()
  const to = firstDay.plus({ days: count }).toJSDate().toISOString()

  const chargerList = useRequest(getChargers)
  const forecast = useRequest(getForecast)
  const loadWindow = useCallback((signal: AbortSignal) => getChargingWindow(hours, signal), [hours])
  const bestWindow = useRequest(loadWindow)
  const start = bestWindow.data?.start
  const end = bestWindow.data?.end

  const loadWindowChargers = useCallback((signal: AbortSignal) => (
    getChargers(signal, { from: start!, to: end! })
  ), [start, end])
  const windowChargers = useRequest(start && end ? loadWindowChargers : null)

  const chargers = chargerList.data?.chargers.map((charger) => ({
    ...charger,
    available: windowChargers.data?.chargers.find(({ id }) => id === charger.id)?.available,
  })) ?? []
  const charger = chargers.find(({ id }) => id === selectedChargerId) ?? chargers[0]
  const chargerId = charger?.id
  const ids = dayMode ? chargers.map(({ id }) => id).join(',') : chargerId

  const loadAvailability = useCallback(async (signal: AbortSignal) => {
    const results = await Promise.all(ids!.split(',').map(async (id) => {
      const { reservations } = await getAvailability(id, { from, to }, signal, token)
      return [id, reservations] as const
    }))
    return Object.fromEntries(results)
  }, [ids, from, to, token])
  const availability = useRequest(ids ? loadAvailability : null)

  useEffect(() => {
    if (token && availability.error instanceof ApiError && availability.error.status === 401) onExpired(token)
  }, [availability.error, token, onExpired])

  function refreshAvailability() {
    availability.retry()
    windowChargers.retry()
    setPlanRevision((value) => value + 1)
  }

  function book(next: Booking) {
    setMessage('')
    onBook(next)
  }

  function selectTime(startsAt: string, id?: string) {
    const target = id ? chargers.find((item) => item.id === id) : charger
    if (target) {
      book({ chargerId: target.id, chargerName: target.name, startsAt, hours })
    }
  }

  const showPlan = useCallback((next: ChargingPlan['plan']) => {
    setPlan(next)
    if (next) {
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

  return (
    <main className="shell calendar-page">
      <h1>Zaplanuj ładowanie</h1>
      {message && <p className="status-note" role="status">{message}</p>}
      {!dayMode && <section aria-labelledby="chargers-title" className="charger-section">
        <h2 id="chargers-title">Stanowiska ładowania</h2>
        {chargerList.loading && <p role="status">Pobieranie stanowisk…</p>}
        {chargerList.error && (
          <div className="feedback" role="status">
            <p>{chargerList.error.message}</p>
            <button type="button" onClick={chargerList.retry}>Spróbuj ponownie</button>
          </div>
        )}
        {chargerList.data && !chargers.length && <p>Brak dostępnych stanowisk w tej stacji.</p>}
        <ChargerCards chargers={chargers} selectedId={chargerId} onSelect={setSelectedChargerId} />
        {windowChargers.error && (
          <div className="feedback" role="status">
            <p>Nie udało się sprawdzić stanowisk w najlepszym oknie.</p>
            <button type="button" onClick={windowChargers.retry}>Spróbuj ponownie</button>
          </div>
        )}
      </section>}
      <DurationPicker hours={hours} onChange={setHours} />
      <div className="action-group">
        <button type="button" aria-pressed={!planning} onClick={() => setPlanning(false)}>Najbliższe dni</button>
        <button type="button" aria-pressed={planning} onClick={() => setPlanning(true)}>Zaplanuj termin</button>
      </div>
      {planning ? <ChargingPlanCard today={now.startOf('day')} hours={hours} revision={planRevision} onBook={book} onPlan={showPlan} />
        : <BestWindowCard {...bestWindow} canBook={!!charger} onBook={selectTime} />}
      <div className="action-group">
        <button type="button" aria-pressed={dayMode} onClick={() => setDayMode(true)}>Dzień: wszystkie stanowiska</button>
        <button type="button" aria-pressed={!dayMode} onClick={() => setDayMode(false)}>Tydzień: jedno stanowisko</button>
      </div>
      <WeekCalendar days={days} now={now} mobileDay={dayMode ? 0 : mobileDay}
        onDayChange={(index) => setSelectedDay({ view, index })}
        weekOffset={dayMode ? dayOffset : weekOffset} onWeekChange={(offset) => {
          setSelectedDay(undefined)
          if (dayMode) setDayOffset(offset)
          else setWeekOffset(offset)
        }}
        chargerName={dayMode ? undefined : charger?.name} window={window} windowLoading={!planning && bestWindow.loading}
        forecast={forecast.data?.slots ?? []}
        dayChargers={dayMode ? chargers : undefined} dayReservations={dayMode ? availability.data : undefined}
        reservations={chargerId ? availability.data?.[chargerId] : undefined}
        loading={availability.loading || chargerList.loading}
        error={availability.error ?? chargerList.error} retry={chargerList.error ? chargerList.retry : availability.retry}
        onBook={selectTime} />
      {token && booking && (
        <BookingDialog booking={booking} token={token} onClose={onCloseBooking}
          onConflict={refreshAvailability} onExpired={onExpired} onSuccess={(notice) => {
            onCloseBooking()
            refreshAvailability()
            const day = DateTime.fromISO(booking.startsAt).startOf('day')
            const dayOffset = Math.round(day.diff(now.startOf('day'), 'days').days)
            const targetWeek = Math.floor(dayOffset / 7)
            const targetFrom = now.startOf('day').plus({ days: targetWeek * 7 }).toJSDate().toISOString()
            setSelectedChargerId(booking.chargerId)
            setDayOffset(dayOffset)
            setWeekOffset(targetWeek)
            setSelectedDay({ view: `${targetFrom}/${start ?? ''}`, index: dayOffset % 7 })
            setMessage(notice)
          }} />
      )}
    </main>
  )
}
