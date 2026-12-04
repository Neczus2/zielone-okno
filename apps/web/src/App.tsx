import { useCallback, useRef, useState } from 'react'
import type { Booking, Session } from './api/types'
import { clearSession, readSession, saveSession } from './auth/session'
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
  const [booking, setBooking] = useState<Booking | null>(null)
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
    setLoginMessage(undefined)
    setActive(tab)
  }

  function signedIn(next: Session) {
    currentToken.current = next.token
    saveSession(next)
    setSession(next)
    if (booking && Date.parse(booking.startsAt) < Date.now()) setBooking(null)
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
        setLoginMessage(undefined)
        setActive('calendar')
      }} />
      {active === 'calendar' && (
        <CalendarPage token={session?.token} booking={booking} onExpired={expireSession}
          onCloseBooking={() => setBooking(null)} onBook={(next) => {
            setBooking(next)
            if (!session) {
              setLoginMessage('signInToBook')
              setActive('login')
            }
          }} />
      )}
      {active === 'login' && <LoginPage focusUsername={!!booking} message={loginMessage && t(loginMessage)} onSuccess={signedIn} />}
      {active === 'energy' && <EnergyPage />}
      {active === 'analytics' && (
        <AnalyticsPage token={session?.token} onExpired={expireSession} onLogin={() => changeTab('login')} />
      )}
      {active === 'reservations' && (
        <ReservationsPage token={session?.token} onExpired={expireSession}
          onLogin={() => changeTab('login')} onCalendar={() => changeTab('calendar')} />
      )}
    </>
  )
}
