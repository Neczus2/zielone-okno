import { useLanguage } from '../i18n/language'
import { useId } from 'react'
import { bookingDurations } from '../calendar/bookingSlots'

export function DurationPicker({ hours, onChange, unavailable, blockedBy }: {
  hours?: number
  onChange: (hours: number) => void
  unavailable?: ReadonlyMap<number, string>
  blockedBy?: string
}) {
  const { t } = useLanguage()
  const id = useId()
  const reasons = new Map<string, number[]>()
  for (const [value, reason] of unavailable ?? []) {
    const values = reasons.get(reason) ?? []
    values.push(value)
    reasons.set(reason, values)
  }
  return (
    <fieldset className="duration">
      <legend>{t('duration')}</legend>
      <div className="duration-options">
        {bookingDurations.map((value) => (
          <label key={value}>
            <input type="radio" name={id} checked={hours === value}
              disabled={!!blockedBy || unavailable?.has(value)}
              aria-describedby={blockedBy ?? (unavailable?.has(value) ? `${id}-reasons` : undefined)}
              onChange={() => onChange(value)} />
            <span>{value} h</span>
          </label>
        ))}
      </div>
      {reasons.size > 0 && <div id={`${id}-reasons`} className="booking-option-reasons">
        {Array.from(reasons, ([reason, values]) => <p key={reason}>{values.join(', ')} h · {reason}</p>)}
      </div>}
    </fieldset>
  )
}
