import { useCallback, useState } from 'react'
import { DateTime } from 'luxon'
import { getAvailability, getChargers, getChargingWindow } from '../api/client'
import { BestWindowCard } from '../components/BestWindowCard'
import { ChargerCards } from '../components/ChargerCards'
import { DurationPicker } from '../components/DurationPicker'
import { WeekCalendar } from '../components/WeekCalendar'
import { useRequest } from '../hooks/useRequest'

export function CalendarPage() {
  const [hours, setHours] = useState(3)
  const [selectedChargerId, setSelectedChargerId] = useState<string>()
  const [weekOffset, setWeekOffset] = useState(0)
  const [selectedDay, setSelectedDay] = useState<{ view: string; index: number }>()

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
    getAvailability(chargerId!, { from, to }, signal)
  ), [chargerId, from, to])
  const availability = useRequest(chargerId ? loadAvailability : null)

  const view = `${from}/${start ?? ''}`
  const startDay = start && DateTime.fromISO(start)
  const defaultDay = startDay ? Math.max(0, days.findIndex((day) => day.hasSame(startDay, 'day'))) : 0
  const mobileDay = selectedDay?.view === view ? selectedDay.index : defaultDay

  return (
    <main className="shell calendar-page">
      <h1>Zaplanuj ładowanie</h1>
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
      <BestWindowCard {...bestWindow} />
      <WeekCalendar days={days} now={now} mobileDay={mobileDay}
        onDayChange={(index) => setSelectedDay({ view, index })}
        weekOffset={weekOffset} onWeekChange={(offset) => {
          setSelectedDay(undefined)
          setWeekOffset(offset)
        }}
        chargerName={charger?.name} window={bestWindow.data} windowLoading={bestWindow.loading}
        reservations={availability.data?.reservations} loading={availability.loading || chargerList.loading}
        error={availability.error} retry={availability.retry} />
    </main>
  )
}
