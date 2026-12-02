import { getEnergyMix } from '../api/client'
import { EnergyDayCard } from '../components/EnergyDayCard'
import { useRequest } from '../hooks/useRequest'
import { useLanguage } from '../i18n/language'

const labels = ['today', 'tomorrow', 'dayAfter'] as const
const summaries = ['summaryToday', 'summaryTomorrow', 'summaryDayAfter'] as const

export function EnergyPage() {
  const { t, errorText } = useLanguage()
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
      <h1>{t('energyMix')}</h1>
      <p className="muted">{t('londonDays')}</p>
      {loading && <p role="status">{t('mixLoading')}</p>}
      {error && (
        <div className="feedback">
          <p className="error-text" role="alert">{errorText(error)}</p>
          <button type="button" onClick={retry}>{t('retry')}</button>
        </div>
      )}
      {bestIndex >= 0 && <p>{t(summaries[bestIndex])}</p>}
      <div className="energy-grid">
        {days.map((day, index) => (
          <EnergyDayCard key={day.date} day={day} label={t(labels[index])} best={bestIndex === index} />
        ))}
      </div>
    </main>
  )
}
