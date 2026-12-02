import { getEnergyMix } from '../api/client'
import { EnergyDayCard } from '../components/EnergyDayCard'
import { useRequest } from '../hooks/useRequest'

const labels = ['Dziś', 'Jutro', 'Pojutrze']
const summaries = [
  'Dziś udział czystej energii jest najwyższy.',
  'Jutro udział czystej energii jest najwyższy.',
  'Pojutrze udział czystej energii jest najwyższy.',
]

export function EnergyPage() {
  const { data, error, loading, retry } = useRequest(getEnergyMix)
  const days = data?.days ?? []
  let bestIndex = -1
  let bestPercentage = -Infinity
  days.forEach(({ cleanPercentage }, index) => {
    if (cleanPercentage !== null && cleanPercentage > bestPercentage) {
      bestIndex = index
      bestPercentage = cleanPercentage
    }
  })

  return (
    <main className="shell content-page">
      <h1>Miks energetyczny</h1>
      <p className="muted">Dni według czasu londyńskiego</p>
      {loading && <p role="status">Pobieranie miksu energetycznego…</p>}
      {error && (
        <div className="feedback">
          <p className="error-text" role="alert">{error.message}</p>
          <button type="button" onClick={retry}>Spróbuj ponownie</button>
        </div>
      )}
      {bestIndex >= 0 && <p>{summaries[bestIndex]}</p>}
      <div className="energy-grid">
        {days.map((day, index) => (
          <EnergyDayCard key={day.date} day={day} label={labels[index]} best={bestIndex === index} />
        ))}
      </div>
    </main>
  )
}
