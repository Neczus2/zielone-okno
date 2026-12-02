import { useState } from 'react'

export const tabs = {
  calendar: 'Kalendarz',
  energy: 'Miks energetyczny',
  reservations: 'Moje rezerwacje',
  analytics: 'Analityka',
  login: 'Zaloguj się',
}

export type Tab = keyof typeof tabs

export function Header({ active, onChange, username, onLogout }: {
  active: Tab; onChange: (tab: Tab) => void; username?: string; onLogout: () => void
}) {
  const [dark, setDark] = useState(() => document.documentElement.dataset.theme === 'dark')

  function toggleTheme() {
    const theme = dark ? 'light' : 'dark'
    document.documentElement.dataset.theme = theme
    setDark(!dark)
    try { localStorage.setItem('zielone-okno-theme', theme) } catch {
      // Motyw działa także przy zablokowanym zapisie.
    }
  }

  return (
    <header className="site-header">
      <div className="shell header-layout">
        <div className="identity">
          <strong>Zielone Okno</strong>
          <span>Stacja King's Cross, Londyn</span>
        </div>
        <nav aria-label="Widoki aplikacji">
          {(['calendar', 'energy', 'reservations', 'analytics'] as const).map((tab) => (
            <button key={tab} type="button" aria-current={active === tab ? 'page' : undefined}
              onClick={() => onChange(tab)}>{tabs[tab]}</button>
          ))}
        </nav>
        <div className="header-account">
          {username && <span className="muted" title={username}>{username}</span>}
          <div className="header-actions">
            <button type="button" className="theme-button" aria-pressed={dark} onClick={toggleTheme}>Tryb ciemny</button>
            <button className="login-button" type="button" aria-pressed={username ? undefined : active === 'login'}
              onClick={username ? onLogout : () => onChange('login')}>{username ? 'Wyloguj się' : tabs.login}</button>
          </div>
        </div>
      </div>
    </header>
  )
}
