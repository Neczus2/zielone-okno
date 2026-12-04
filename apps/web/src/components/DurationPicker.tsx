import { useLanguage } from '../i18n/language'
import { useId } from 'react'
import { bookingDurations } from '../calendar/bookingSlots'

export function DurationPicker({ hours, onChange }: {
  hours: number
  onChange: (hours: number) => void
}) {
  const { t } = useLanguage()
  const id = useId()
  return (
    <fieldset className="duration">
      <legend>{t('duration')}</legend>
      <div className="duration-options">
        {bookingDurations.map((value) => (
          <label key={value}>
            <input type="radio" name={id} checked={hours === value}
              onChange={() => onChange(value)} />
            <span>{value} h</span>
          </label>
        ))}
      </div>
    </fieldset>
  )
}
