import { useLanguage } from '../i18n/language'
export function DurationPicker({ hours, onChange }: {
  hours: number
  onChange: (hours: number) => void
}) {
  const { t } = useLanguage()
  return (
    <fieldset className="duration">
      <legend>{t('duration')}</legend>
      <div className="duration-options">
        {[1, 2, 3, 4, 5, 6].map((value) => (
          <label key={value}>
            <input type="radio" name="duration" checked={hours === value}
              onChange={() => onChange(value)} />
            <span>{value} h</span>
          </label>
        ))}
      </div>
    </fieldset>
  )
}
