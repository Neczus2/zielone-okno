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
        </div>
        <nav aria-label={t('appViews')}>
          {(['calendar', 'energy', 'reservations'] as const).map((tab) => (
            <button key={tab} type="button" aria-current={active === tab || (tab === 'reservations' && active === 'analytics') ? 'page' : undefined}
              onClick={() => onChange(tab)}>{t(tabs[tab])}</button>
          ))}
        </nav>
        <div className="header-controls">
          <div className="header-language" role="group" aria-label={t('language')}>
            {(['pl', 'en'] as const).map((value) => (
              <button key={value} type="button" aria-pressed={language === value} onClick={() => setLanguage(value)}>
                {value.toUpperCase()}
              </button>
            ))}
          </div>
          <button type="button" className="theme-toggle" aria-label={t('darkMode')} aria-pressed={dark} onClick={toggleTheme}>
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" aria-hidden="true">
              {dark ? <><circle cx="12" cy="12" r="4" /><path d="M12 2v3m0 14v3M2 12h3m14 0h3M5 5l2 2m10 10 2 2M5 19l2-2M17 7l2-2" /></>
                : <path d="M20.5 14A8.5 8.5 0 0 1 10 3.5 8.5 8.5 0 1 0 20.5 14Z" />}
            </svg>
          </button>
          <details ref={account} className="account-menu" onKeyDown={(event) => {
            if (event.key === 'Escape' && account.current?.open) {
              account.current.open = false
              account.current.querySelector('summary')?.focus()
            }
          }}>
            <summary aria-label={t('account')}>
              {username ? <span aria-hidden="true">{username[0]?.toLocaleUpperCase()}</span>
                : <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" aria-hidden="true">
                  <circle cx="12" cy="8" r="3" /><path d="M5 20v-1a7 5 0 0 1 14 0v1" />
                </svg>}
            </summary>
            <div className="account-panel">
              <strong>{username ?? t('account')}</strong>
              <button className="login-button" type="button" aria-pressed={username ? undefined : active === 'login'}
                onClick={() => {
                  if (account.current) account.current.open = false
                  if (username) onLogout()
                  else onChange('login')
                }}>{t(username ? 'signOut' : 'signIn')}</button>
            </div>
          </details>
        </div>
      </div>
    </header>
  )
}
