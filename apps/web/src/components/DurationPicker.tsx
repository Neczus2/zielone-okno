export function DurationPicker({ hours, onChange }: {
  hours: number
  onChange: (hours: number) => void
}) {
  return (
    <fieldset className="duration">
      <legend>Czas ładowania</legend>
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
