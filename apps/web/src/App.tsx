import { useCallback, useRef, useState } from 'react'
import type { SavedReservation, Session } from './api/types'
import { clearSession, readSession, saveSession } from './auth/session'
import type { BookingDraft } from './calendar/bookingSlots'
import { Header, type Tab } from './components/Header'
import { CalendarPage } from './pages/CalendarPage'
import { AnalyticsPage } from './pages/AnalyticsPage'
import { EnergyPage } from './pages/EnergyPage'
import { LoginPage } from './pages/LoginPage'
import { ReservationsPage } from './pages/ReservationsPage'
import { useLanguage, type TextKey } from './i18n/language'

export default function App() {
  const { t } = useLanguage()
  const [active, setActive] = useState<Tab>('calendar')
  const [session, setSession] = useState(readSession)
  const [booking, setBooking] = useState<BookingDraft | null>(null)
  const [highlightedReservation, setHighlightedReservation] = useState<SavedReservation>()
  const [loginMessage, setLoginMessage] = useState<TextKey>()
  const currentToken = useRef(session?.token)

  const expireSession = useCallback((token: string) => {
    if (currentToken.current !== token) return
    currentToken.current = undefined
    clearSession()
    setSession(null)
    setLoginMessage('sessionExpired')
    setActive('login')
  }, [])

  function changeTab(tab: Tab) {
    if (tab === active) return
    setBooking(null)
    setHighlightedReservation(undefined)
    setLoginMessage(undefined)
    setActive(tab)
  }

  function signedIn(next: Session) {
    currentToken.current = next.token
    saveSession(next)
    setSession(next)
    setLoginMessage(undefined)
    setActive('calendar')
  }

  return (
    <>
      <Header active={active} onChange={changeTab} username={session?.user.username} onLogout={() => {
        currentToken.current = undefined
        clearSession()
        setSession(null)
        setBooking(null)
        setHighlightedReservation(undefined)
        setLoginMessage(undefined)
        setActive('calendar')
      }} />
      {active === 'calendar' && (
        <CalendarPage token={session?.token} booking={booking} highlightedReservation={highlightedReservation} onExpired={expireSession}
          onBookingChange={setBooking} onLoginToBook={(next) => {
            setBooking(next)
            setLoginMessage('signInToBook')
            setActive('login')
          }} />
      )}
      {active === 'login' && <LoginPage focusUsername={!!booking} message={loginMessage && t(loginMessage)} onSuccess={signedIn} />}
      {active === 'energy' && <EnergyPage />}
      {(active === 'reservations' || active === 'analytics') && <main className="shell content-page">
        <div className="page-heading"><h1>{t('myReservations')}</h1>
          <p className="muted">{t('localTime', { zone: Intl.DateTimeFormat().resolvedOptions().timeZone })}</p></div>
        <div className="reservation-viewbar">
          <h2>{t(active === 'analytics' ? 'analytics' : 'reservationList')}</h2>
          <div className="segmented reservation-views" role="group" aria-label={t('myReservations')}>
            <button type="button" aria-pressed={active === 'reservations'} onClick={() => changeTab('reservations')}>{t('reservationList')}</button>
            <button type="button" aria-pressed={active === 'analytics'} onClick={() => changeTab('analytics')}>{t('analytics')}</button>
          </div>
        </div>
        {active === 'analytics' ? <AnalyticsPage token={session?.token} onExpired={expireSession}
          onLogin={() => changeTab('login')} /> : <ReservationsPage token={session?.token} onExpired={expireSession}
          onLogin={() => changeTab('login')} onCalendar={(reservation) => {
            changeTab('calendar')
            setHighlightedReservation(reservation)
          }} />}
      </main>}
    </>
  )
}
