import { useState } from 'react'
import { Header, tabs, type Tab } from './components/Header'
import { CalendarPage } from './pages/CalendarPage'

export default function App() {
  const [active, setActive] = useState<Tab>('calendar')

  return (
    <>
      <Header active={active} onChange={setActive} />
      {active === 'calendar' ? <CalendarPage /> : (
        <main className="shell placeholder">
          <h1>{tabs[active]}</h1>
          <p>Ta funkcja będzie dostępna wkrótce.</p>
        </main>
      )}
    </>
  )
}
