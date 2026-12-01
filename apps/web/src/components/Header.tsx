export const tabs = {
  calendar: 'Kalendarz',
  energy: 'Miks energetyczny',
  reservations: 'Moje rezerwacje',
  login: 'Zaloguj się',
}

export type Tab = keyof typeof tabs

export function Header({ active, onChange }: { active: Tab; onChange: (tab: Tab) => void }) {
  return (
    <header className="site-header">
      <div className="shell header-layout">
        <div className="identity">
          <strong>Zielone Okno</strong>
          <span>Stacja King's Cross, Londyn</span>
        </div>
        <nav aria-label="Widoki aplikacji">
          {(['calendar', 'energy', 'reservations'] as const).map((tab) => (
            <button key={tab} type="button" aria-current={active === tab ? 'page' : undefined}
              onClick={() => onChange(tab)}>{tabs[tab]}</button>
          ))}
        </nav>
        <button className="login-button" type="button" aria-pressed={active === 'login'}
          onClick={() => onChange('login')}>{tabs.login}</button>
      </div>
    </header>
  )
}
