import { useState } from 'react'
import { useLanguage } from '../i18n/language'

export const tabs = {
  calendar: 'calendar',
  energy: 'energyMix',
  reservations: 'myReservations',
  analytics: 'analytics',
  login: 'signIn',
} as const

export type Tab = keyof typeof tabs

export function Header({ active, onChange, username, onLogout }: {
  active: Tab; onChange: (tab: Tab) => void; username?: string; onLogout: () => void
}) {
  const { t, language, setLanguage } = useLanguage()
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
          <span>{t('stationLocation')}</span>
        </div>
        <nav aria-label={t('appViews')}>
          {(['calendar', 'energy', 'reservations', 'analytics'] as const).map((tab) => (
            <button key={tab} type="button" aria-current={active === tab ? 'page' : undefined}
              onClick={() => onChange(tab)}>{t(tabs[tab])}</button>
          ))}
        </nav>
        <div className="header-account">
          {username && <span className="muted" title={username}>{username}</span>}
          <div className="header-actions">
            <button type="button" className="theme-button" aria-pressed={dark} onClick={toggleTheme}>{t('darkMode')}</button>
            <label className="language-picker">
              <span className="sr-only">{t('language')}</span>
              <select value={language} onChange={(event) => setLanguage(event.target.value === 'pl' ? 'pl' : 'en')}>
                <option value="pl">PL</option><option value="en">EN</option>
              </select>
            </label>
            <button className="login-button" type="button" aria-pressed={username ? undefined : active === 'login'}
              onClick={username ? onLogout : () => onChange('login')}>{t(username ? 'signOut' : 'signIn')}</button>
          </div>
        </div>
      </div>
    </header>
  )
}
