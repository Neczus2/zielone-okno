import { useLanguage, type TextKey } from '../i18n/language'
import { useCallback, useEffect, useState } from 'react'
import { DateTime } from 'luxon'
import { ApiError, deleteReservation, getReservations } from '../api/client'
import type { SavedReservation } from '../api/types'
import { buildIcs } from '../calendar/ics'
import { useRequest } from '../hooks/useRequest'

type Props = {
  token?: string
  onLogin: () => void
  onCalendar: (reservation?: SavedReservation) => void
  onExpired: (token: string) => void
}

const groupingOptions = [
  ['date', 'groupDate'], ['hour', 'groupHour'], ['month', 'groupMonth'], ['energy', 'groupEnergy'],
] as const
const statusOptions = [
  ['all', 'allReservations'], ['upcoming', 'upcoming'], ['completed', 'completed'],
] as const
const energyOptions = [
  ['high', 'energyHigh'], ['medium', 'energyMedium'], ['low', 'energyLow'], ['missing', 'noForecast'],
] as const

function energyBand(value: SavedReservation['cleanPercentage']) {
  if (value == null) return 'missing'
  return value >= 75 ? 'high' : value >= 60 ? 'medium' : 'low'
}

export function ReservationsPage({ token, onLogin, onCalendar, onExpired }: Props) {
  const { t, language, locale, errorText } = useLanguage()
  const [confirmId, setConfirmId] = useState<string>()
  const [submitting, setSubmitting] = useState(false)
  const [notice, setNotice] = useState<TextKey>()
  const [error, setError] = useState<Error | TextKey>()
  const [grouping, setGrouping] = useState('date')
  const [status, setStatus] = useState('all')
  const [charger, setCharger] = useState('')
  const [energy, setEnergy] = useState('')
  const load = useCallback((signal: AbortSignal) => getReservations(token!, signal), [token])
  const reservations = useRequest(token ? load : null)
  const now = Date.now()
  const list = reservations.data?.reservations ?? []
  const upcoming = list.filter((reservation) => Date.parse(reservation.endsAt) > now)
  const chargers = [...new Map(list.map(({ chargerId, chargerName }) => [chargerId, chargerName])).entries()]
    .sort((a, b) => a[1].localeCompare(b[1], locale))
  const hasFilters = status !== 'all' || charger !== '' || energy !== ''
  const filtered = list.filter((reservation) => {
    const active = Date.parse(reservation.endsAt) > now
    return (status === 'all' || (status === 'upcoming' ? active : !active))
      && (!charger || reservation.chargerId === charger)
      && (!energy || energyBand(reservation.cleanPercentage) === energy)
  })
  const percent = new Intl.NumberFormat(locale, { style: 'percent', maximumFractionDigits: 1 })

  function downloadCalendar(items: SavedReservation[]) {
    const active = items.filter((reservation) => Date.parse(reservation.endsAt) > Date.now())
    if (!active.length) return
    const file = new Blob([buildIcs(active, new Date(), language)], { type: 'text/calendar;charset=utf-8' })
    const url = URL.createObjectURL(file)
    const link = document.createElement('a')
    link.href = url
    link.download = t('icsFilename')
    link.click()
    setTimeout(() => URL.revokeObjectURL(url), 0)
  }

  function clearFilters() {
    setStatus('all')
    setCharger('')
    setEnergy('')
  }

  function groupsFor(items: SavedReservation[]) {
    const groups = new Map<string, { label: string; reservations: SavedReservation[] }>()
    for (const reservation of items) {
      const start = DateTime.fromISO(reservation.startsAt).setLocale(locale)
      const band = energyBand(reservation.cleanPercentage)
      const key = grouping === 'hour' ? start.toFormat('HH') : grouping === 'month' ? start.toFormat('yyyy-MM')
        : grouping === 'energy' ? String(energyOptions.findIndex(([value]) => band === value)) : start.toISODate()!
      const label = grouping === 'hour' ? `${key}:00–${key}:59` : grouping === 'month' ? start.toFormat('LLLL yyyy')
        : grouping === 'energy' ? t(energyOptions.find(([value]) => band === value)![1])
          : start.toFormat('cccc, d MMMM yyyy')
      if (!groups.has(key)) groups.set(key, { label, reservations: [] })
      groups.get(key)!.reservations.push(reservation)
    }
    return [...groups.entries()].sort(([a], [b]) => grouping === 'hour' || grouping === 'energy' ? a.localeCompare(b) : 0)
  }

  useEffect(() => {
    if (token && reservations.error instanceof ApiError && reservations.error.status === 401) onExpired(token)
  }, [reservations.error, token, onExpired])

  async function cancel(id: string) {
    if (!token || submitting) return
    setSubmitting(true)
    setNotice(undefined)
    setError(undefined)
    try {
      await deleteReservation(token, id)
      setNotice('bookingCancelled')
      setConfirmId(undefined)
      reservations.retry()
    } catch (error) {
      if (error instanceof ApiError && error.status === 401) {
        onExpired(token)
      } else if (error instanceof ApiError && error.status === 404) {
        setNotice('bookingGone')
        setConfirmId(undefined)
        reservations.retry()
      } else {
        setError(error instanceof Error ? error : 'cancelError')
      }
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <section className="reservation-content">
      {!token && (
        <div className="feedback">
          <p>{t('signInToSeeBookings')}</p>
          <button type="button" onClick={onLogin}>{t('signIn')}</button>
        </div>
      )}
      {notice && <p className="status-note" role="status">{t(notice)}</p>}
      {error && <p className="error-text" role="alert">{typeof error === 'string' ? t(error) : errorText(error, 'cancelError')}</p>}
      {reservations.loading && <p role="status">{t('bookingsLoading')}</p>}
      {reservations.error && (
        <div className="feedback">
          <p className="error-text" role="alert">{errorText(reservations.error)}</p>
          <button type="button" onClick={reservations.retry}>{t('retry')}</button>
        </div>
      )}
      {reservations.data && list.length === 0 && (
        <div className="feedback">
          <p>{t('bookingsEmpty')}</p>
          <button type="button" onClick={() => onCalendar()}>{t('goToCalendar')}</button>
        </div>
      )}
      {list.length > 0 && <>
        <div className="reservation-controls">
          <label>{t('groupReservations')}<select value={grouping} onChange={(event) => setGrouping(event.target.value)}>
            {groupingOptions.map(([value, label]) => <option key={value} value={value}>{t(label)}</option>)}
          </select></label>
          <details className="reservation-filters">
            <summary>{t('reservationFilters')}{hasFilters && ` · ${Number(status !== 'all') + Number(!!charger) + Number(!!energy)}`}</summary>
            <div className="reservation-filter-fields">
              <label>{t('reservationStatus')}<select value={status} onChange={(event) => setStatus(event.target.value)}>
                {statusOptions.map(([value, label]) => <option key={value} value={value}>{t(label)}</option>)}
              </select></label>
              <label>{t('bookingBay')}<select value={charger} onChange={(event) => setCharger(event.target.value)}>
                <option value="">{t('allChargers')}</option>
                {chargers.map(([id, name]) => <option key={id} value={id}>{name}</option>)}
              </select></label>
              <label>{t('groupEnergy')}<select value={energy} onChange={(event) => setEnergy(event.target.value)}>
                <option value="">{t('allEnergyShares')}</option>
                {energyOptions.map(([value, label]) => <option key={value} value={value}>{t(label)}</option>)}
              </select></label>
            </div>
          </details>
          <div className="reservation-results">
            <p className="muted" role="status">{t('reservationResults', { count: filtered.length })}</p>
            <div className="action-group">
              {hasFilters && <button type="button" onClick={clearFilters}>{t('clearReservationFilters')}</button>}
              {!!upcoming.length && <button type="button" onClick={() => downloadCalendar(upcoming)}>{t('downloadIcs')}</button>}
            </div>
          </div>
        </div>
        {!filtered.length && <p className="feedback">{t('noFilteredReservations')}</p>}
      </>}
      {[false, true].map((ended) => {
        const group = filtered.filter((reservation) => (Date.parse(reservation.endsAt) <= now) === ended)
        if (ended) group.reverse()
        if (!group.length) return null
        return (
          <section className="reservation-group" key={String(ended)}>
            <h2>{ended ? t('completed') : t('upcoming')}</h2>
            {groupsFor(group).map(([key, { label, reservations: entries }]) => <div className="reservation-subgroup" key={key}>
              <h3>{label}</h3>
              <ul className="reservation-list">
                {entries.map((reservation) => {
                  const { id, chargerName, startsAt, endsAt, cleanPercentage } = reservation
                  const start = DateTime.fromISO(startsAt).setLocale(locale)
                  const end = DateTime.fromISO(endsAt).setLocale(locale)
                  return (
                    <li key={id} className="reservation-item">
                    <div className="reservation-item-summary">
                        <strong>{t('charger', { name: chargerName })}</strong>
                        <p><time dateTime={startsAt}>{start.toFormat(grouping === 'date' ? 'HH:mm' : 'd MMM yyyy, HH:mm')}</time>
                          {' – '}<time dateTime={endsAt}>{end.toFormat(start.hasSame(end, 'day') ? 'HH:mm' : 'ccc, d MMM yyyy, HH:mm')}</time></p>
                      <p className="muted reservation-forecast">{cleanPercentage == null ? t('noForecast')
                          : t('bookingCleanShare', { percentage: percent.format(cleanPercentage / 100) })}</p>
                      </div>
                      <div className="action-group reservation-actions">
                        <button type="button" onClick={() => onCalendar(reservation)}>{t('showInCalendar')}</button>
                        {!ended && <button type="button" onClick={() => downloadCalendar([reservation])}>{t('downloadSingleIcs')}</button>}
                        {!ended && (confirmId === id ? (
                          <div className="action-group">
                            <span>{t('cancelConfirm')}</span>
                            <button type="button" disabled={submitting} onClick={() => cancel(id)}>{t('cancelYes')}</button>
                            <button type="button" disabled={submitting} onClick={() => setConfirmId(undefined)}>{t('keepBooking')}</button>
                          </div>
                        ) : (
                          <button type="button" disabled={submitting} onClick={() => {
                            setError(undefined)
                            setConfirmId(id)
                          }}>{t('cancelBooking')}</button>
                        ))}
                      </div>
                    </li>
                  )
                })}
              </ul>
            </div>)}
          </section>
        )
      })}
    </section>
  )
}
