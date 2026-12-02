import { useCallback, useEffect, useState } from 'react'
import { DateTime } from 'luxon'
import { ApiError, getAvailability, getChargers, getChargingWindow } from '../api/client'
import type { Booking } from '../api/types'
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

  const now = DateTime.local().setLocale('pl')
  const firstDay = now.startOf('day').plus({ days: weekOffset * 7 })
  const days = Array.from({ length: 7 }, (_, index) => firstDay.plus({ days: index }))
  const from = firstDay.toJSDate().toISOString()
  const to = firstDay.plus({ days: 7 }).toJSDate().toISOString()

  const chargerList = useRequest(getChargers)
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

  const loadAvailability = useCallback((signal: AbortSignal) => (
    getAvailability(chargerId!, { from, to }, signal, token)
  ), [chargerId, from, to, token])
  const availability = useRequest(chargerId ? loadAvailability : null)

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

  function selectTime(startsAt: string) {
    if (charger) {
      book({ chargerId: charger.id, chargerName: charger.name, startsAt, hours })
    }
  }

  const view = `${from}/${start ?? ''}`
  const startDay = start && DateTime.fromISO(start)
  const defaultDay = startDay ? Math.max(0, days.findIndex((day) => day.hasSame(startDay, 'day'))) : 0
  const mobileDay = selectedDay?.view === view ? selectedDay.index : defaultDay

  return (
    <main className="shell calendar-page">
      <h1>Zaplanuj ładowanie</h1>
      {message && <p className="status-note" role="status">{message}</p>}
      <section aria-labelledby="chargers-title" className="charger-section">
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
      </section>
      <DurationPicker hours={hours} onChange={setHours} />
      <div className="action-group">
        <button type="button" aria-pressed={!planning} onClick={() => setPlanning(false)}>Najbliższe dni</button>
        <button type="button" aria-pressed={planning} onClick={() => setPlanning(true)}>Zaplanuj termin</button>
      </div>
      {planning ? <ChargingPlanCard today={now.startOf('day')} hours={hours} revision={planRevision} onBook={book} />
        : <BestWindowCard {...bestWindow} canBook={!!charger} onBook={selectTime} />}
      <WeekCalendar days={days} now={now} mobileDay={mobileDay}
        onDayChange={(index) => setSelectedDay({ view, index })}
        weekOffset={weekOffset} onWeekChange={(offset) => {
          setSelectedDay(undefined)
          setWeekOffset(offset)
        }}
        chargerName={charger?.name} window={bestWindow.data} windowLoading={bestWindow.loading}
        reservations={availability.data?.reservations} loading={availability.loading || chargerList.loading}
        error={availability.error} retry={availability.retry} onBook={selectTime} />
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
            setWeekOffset(targetWeek)
            setSelectedDay({ view: `${targetFrom}/${start ?? ''}`, index: dayOffset % 7 })
            setMessage(notice)
          }} />
      )}
    </main>
  )
}
