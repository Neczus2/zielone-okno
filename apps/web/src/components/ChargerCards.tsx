import type { Charger } from '../api/types'

type Props = {
  chargers: Charger[]
  selectedId?: string
  onSelect: (id: string) => void
}

export function ChargerCards({ chargers, selectedId, onSelect }: Props) {
  return (
    <div className="charger-grid" role="group" aria-label="Stanowiska ładowania">
      {chargers.map(({ id, name, location, available }) => (
        <button key={id} type="button" className="charger" aria-pressed={id === selectedId}
          onClick={() => onSelect(id)}>
          <strong>Stanowisko {name}</strong>
          <span className="muted">{location}</span>
          {available !== undefined && (
            <span className={`availability-badge ${available ? 'available' : ''}`}>
              {available ? 'Wolna w najlepszym oknie' : 'Zajęta w najlepszym oknie'}
            </span>
          )}
        </button>
      ))}
    </div>
  )
}
