import { useLanguage } from '../i18n/language'
import type { Charger } from '../api/types'

type Props = {
  chargers: Charger[]
  selectedId?: string
  onSelect: (id: string) => void
}

export function ChargerCards({ chargers, selectedId, onSelect }: Props) {
  const { t } = useLanguage()
  return (
    <div className="charger-grid" role="group" aria-label={t('chargers')}>
      {chargers.map(({ id, name, location, available }) => (
        <button key={id} type="button" className="charger" aria-pressed={id === selectedId}
          onClick={() => onSelect(id)}>
          <strong>{t('charger', { name })}</strong>
          <span className="muted">{location}</span>
          {available !== undefined && (
            <span className={`availability-badge ${available ? 'available' : ''}`}>
              {available ? t('freeInWindow') : t('busyInWindow')}
            </span>
          )}
        </button>
      ))}
    </div>
  )
}
