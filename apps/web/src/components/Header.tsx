import { useRef, useState } from 'react'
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
  const account = useRef<HTMLDetailsElement>(null)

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
        <details ref={account} className="account-menu" onKeyDown={(event) => {
          if (event.key === 'Escape' && account.current?.open) {
            account.current.open = false
            account.current.querySelector('summary')?.focus()
          }
        }}>
          <summary aria-label={t('account')}><span aria-hidden="true">{username?.[0]?.toLocaleUpperCase() ?? '○'}</span></summary>
          <div className="account-panel">
            <strong>{username ?? t('account')}</strong>
            <button type="button" className="theme-button" aria-pressed={dark} onClick={toggleTheme}>{t('darkMode')}</button>
            <label className="language-picker">
              <span className="sr-only">{t('language')}</span>
              <select value={language} onChange={(event) => setLanguage(event.target.value === 'pl' ? 'pl' : 'en')}>
                <option value="pl">PL</option><option value="en">EN</option>
              </select>
            </label>
            <button className="login-button" type="button" aria-pressed={username ? undefined : active === 'login'}
              onClick={() => {
                if (account.current) account.current.open = false
                if (username) onLogout()
                else onChange('login')
              }}>{t(username ? 'signOut' : 'signIn')}</button>
          </div>
        </details>
      </div>
    </header>
  )
}
