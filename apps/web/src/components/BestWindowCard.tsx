import { useLanguage } from '../i18n/language'
import { DateTime } from 'luxon'
import { ApiError } from '../api/client'
import type { ChargingWindow, ForecastSlot } from '../api/types'
import { DurationPicker } from './DurationPicker'
import { purityBandIndex } from './PurityStrip'

const weekdays = ['windowMonday', 'windowTuesday', 'windowWednesday', 'windowThursday',
  'windowFriday', 'windowSaturday', 'windowSunday'] as const

type Props = {
  data?: ChargingWindow; error?: Error; loading: boolean; retry: () => void; forecast?: ForecastSlot[]
  hours: number; onHoursChange: (hours: number) => void
  onBook: (start: string, opener: HTMLElement) => void; chargerName?: string
  bookingAvailability?: 'loading' | 'error' | 'free' | 'busy'
  retryAvailability?: () => void
  onPlan?: () => void
  onShowCalendar?: (start: string) => void
}

export function BestWindowCard({ data, error, loading, retry, forecast = [], hours, onHoursChange, onBook, chargerName,
  bookingAvailability = chargerName ? 'free' : 'busy', retryAvailability, onPlan, onShowCalendar }: Props) {
  const { t, locale, errorText } = useLanguage()
  const tomorrow = DateTime.now().setZone('Europe/London').plus({ days: 1 })
  const title = t('windowDaysTitle', {
    first: t(weekdays[tomorrow.weekday - 1]), second: t(weekdays[tomorrow.plus({ days: 1 }).weekday - 1]),
  })
  const start = data && DateTime.fromISO(data.start).setLocale(locale)
  const end = data && DateTime.fromISO(data.end).setLocale(locale)
  const localToday = DateTime.local()
  const dayLabel = start?.hasSame(localToday, 'day') ? t('today') : start?.hasSame(localToday.plus({ days: 1 }), 'day') ? t('tomorrow')
    : start?.hasSame(localToday.plus({ days: 2 }), 'day') ? t('dayAfter') : start?.toFormat('cccc')
  const past = !!start && start.toMillis() < Date.now()
  const halfHour = 30 * 60_000
  const nearWindow = start && end ? forecast.filter((slot) => Date.parse(slot.start) >= start.toMillis() - 3 * halfHour
    && Date.parse(slot.end) <= end.toMillis() + 3 * halfHour) : []
  const band = nearWindow.length && start && end && data ? Array.from({ length: data.hours * 2 + 6 }, (_, index) => {
    const time = start.toMillis() + (index - 3) * halfHour
    return { time, slot: nearWindow.find((entry) => Date.parse(entry.start) === time) }
  }) : []

  return (
    <section className="window-recommendation" aria-labelledby="best-window-title">
      <DurationPicker hours={hours} onChange={onHoursChange} />
      <div className="best-window recommendation-card">
        <div className="recommendation-body">
          <h2 id="best-window-title" aria-label={title}>
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" aria-hidden="true">
              <path d="M13 2 4 14h7l-1 8 10-12h-7l1-8Z" strokeLinejoin="round" />
            </svg>
            {t('cleanestWindow')}
          </h2>
          {loading && <div role="status">
            <p>{t('windowLoading')}</p>
            <div className="loading-skeleton" aria-hidden="true"><span /><span /></div>
          </div>}
          {error instanceof ApiError && error.status === 422 ? (
            <p role="status">{t('windowUnavailable')}</p>
          ) : error && (
            <div role="status" className="feedback">
              <p>{errorText(error)}</p>
              <button type="button" onClick={retry}>{t('retry')}</button>
            </div>
          )}
          {data && start && end && (
            <>
              <div className="window-details">
                <div>
                  <p>{dayLabel} · {start.toFormat('d MMMM')}{!start.hasSame(end, 'day') && ` – ${end.toFormat('d MMMM')}`}</p>
                  <p className="window-hours">
                    <time dateTime={data.start}>{start.toFormat('HH:mm')}</time>
                    <span aria-hidden="true">–</span>
                    <span className="sr-only"> {t('to')} </span>
                    <time dateTime={data.end}>{end.toFormat('HH:mm')}</time>
                  </p>
                </div>
                <div>
                  <p className="window-percentage">{new Intl.NumberFormat(locale, {
                    style: 'percent', maximumFractionDigits: 1,
                  }).format(data.cleanPercentage / 100)}</p>
                  <p>{t('cleanEnergy')}</p>
                </div>
              </div>
              {band.length > 0 && <div className="window-forecast" role="img" aria-label={t('purityForecast')}>
                <div className="window-forecast-band" aria-hidden="true">
                  {band.map(({ time, slot }) => (
                    <span key={time} className={slot ? `purity-${purityBandIndex(slot.cleanPercentage)}` : 'purity-missing'} />
                  ))}
                  <i style={{ left: `${3 / band.length * 100}%`, width: `${(band.length - 6) / band.length * 100}%` }} />
                </div>
                <div className="window-forecast-axis" aria-hidden="true">
                  {[0, 1, 2, 3].map((step) => <span key={step}>
                    {start.minus({ minutes: 90 }).plus({ minutes: 30 * Math.round(band.length * step / 3) }).toFormat('HH:mm')}
                  </span>)}
                </div>
              </div>}
              {data.availableSlots < data.expectedSlots && (
                <p className="forecast-note">{t('partialForecast', {
                  available: data.availableSlots.toLocaleString(locale), expected: data.expectedSlots.toLocaleString(locale),
                })}</p>
              )}
            </>
          )}
        </div>
        {data && start && end && (
          <div className="window-actions">
            <p id="window-availability" role="status">{t(past ? 'bookingPast' : bookingAvailability === 'loading' ? 'availabilityLoading'
              : bookingAvailability === 'error' ? 'windowChargerError'
                : bookingAvailability === 'free' ? 'freeInWindow' : 'noBayInWindow', { name: chargerName ?? '' })}</p>
            {bookingAvailability === 'error' && <button type="button" onClick={retryAvailability}>{t('retry')}</button>}
            {bookingAvailability === 'busy' && <button type="button" onClick={onPlan}>{t('planSlot')}</button>}
            <button className="book-window" type="button" aria-describedby="window-availability"
              disabled={!chargerName || bookingAvailability !== 'free' || past}
              onClick={(event) => onBook(data.start, event.currentTarget)}>{t('bookWindow')}</button>
            {onShowCalendar && <button className="show-window" type="button"
              onClick={() => onShowCalendar(data.start)}>{t('showInCalendar')}</button>}
          </div>
        )}
      </div>
    </section>
  )
}
