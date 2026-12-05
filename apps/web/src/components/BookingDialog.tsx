import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react'
import { DateTime } from 'luxon'
import { ApiError, createReservation, getChargingPlan } from '../api/client'
import type { Booking, Charger, ForecastSlot, Reservation } from '../api/types'
import {
  bookingDurations, firstFreeStart, getBookingCleanShare, overlapsReservation, type BookingDraft,
} from '../calendar/bookingSlots'
import { formatSlotTime } from '../calendar/segments'
import { useLanguage } from '../i18n/language'
import { useRequest } from '../hooks/useRequest'

type Props = {
  booking: BookingDraft
  preferredHours?: number
  day: DateTime
  starts: DateTime[]
  chargers: (Charger & { reservations: Reservation[] })[]
  forecast: ForecastSlot[]
  token?: string
  onChange: (booking: BookingDraft) => void
  onDateChange: (date: string) => void
  onClose: () => void
  onLogin: (booking: Booking) => void
  onSuccess: (booking: Booking, endsAt: string) => void
  onConflict: () => void
  onExpired: (token: string) => void
  availabilityLoading: boolean
  availabilityError?: Error
  retryAvailability: () => void
}

function formatBookingRange(start: DateTime, end: DateTime) {
  const endDate = start.hasSame(end, 'day') ? '' : `${end.toLocaleString(DateTime.DATE_MED)}, `
  return `${start.toLocaleString(DateTime.DATE_MED)}, ${formatSlotTime(start)}–${endDate}${formatSlotTime(end)}`
}

export function BookingDialog({ booking, preferredHours, day, starts, chargers, forecast, token, onChange, onDateChange, onClose, onLogin,
  onSuccess, onConflict, onExpired, availabilityLoading, availabilityError, retryAvailability }: Props) {
  const { t, locale, errorText } = useLanguage()
  const dialog = useRef<HTMLDialogElement>(null)
  const heading = useRef<HTMLHeadingElement>(null)
  const [rejected, setRejected] = useState<Booking>()
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState<Error>()
  const [comparisonKey, setComparisonKey] = useState<string>()
  const { chargerId, chargerName, hours } = booking
  const start = booking.startsAt ? DateTime.fromISO(booking.startsAt, { zone: day.zone, locale }) : undefined
  const startsAt = start?.toUTC().toISO({ suppressMilliseconds: true }) ?? undefined
  const end = start && hours ? start.plus({ hours }) : undefined
  const now = Date.now()
  const today = DateTime.fromMillis(now, { zone: day.zone }).toISODate()!
  const bay = chargers.find(({ id }) => id === chargerId)
  const status = submitting ? t('bookPending') : availabilityLoading ? t('availabilityLoading')
    : availabilityError ? t('bookingAvailabilityError') : chargers.length === 0 ? t('availabilityMissing') : undefined
  const unavailableBays = chargers.filter(({ reservations }) => !firstFreeStart(starts, now, reservations))

  function startReason(time: DateTime) {
    if (time.toMillis() < now) return 'bookingPast'
    if (!bay) return 'bookingChooseBay'
    if (overlapsReservation(time, 1, bay.reservations)) return 'bookingStartTaken'
  }

  const unavailableReason = start ? startReason(start) : 'bookingChooseStart'
  const startUnavailable = unavailableReason && t(unavailableReason)
  const blockedDurations = new Map<number, string>()
  if (!status && !startUnavailable && start && bay) {
    for (const value of bookingDurations) {
      if (rejected && rejected.chargerId === chargerId && rejected.startsAt === startsAt && rejected.hours === value) {
        blockedDurations.set(value, t('bookingConflict'))
      } else if (overlapsReservation(start, value, bay.reservations)) {
        blockedDurations.set(value, t('bookingDurationTaken'))
      }
    }
  }
  const conflict = !!rejected && rejected.chargerId === chargerId && rejected.startsAt === startsAt && rejected.hours === hours
  const durationBlock = status || startUnavailable
  const submitReason = !status && (conflict ? t('bookingConflict')
    : !bay ? t('bookingChooseBay') : startUnavailable || (hours ? blockedDurations.get(hours) : t('bookingChooseDuration')))
  const cleanShare = start && hours ? getBookingCleanShare(start, hours, forecast) : undefined
  const cleanTenths = cleanShare === undefined ? undefined : Math.round(cleanShare * 10)
  const percentage = new Intl.NumberFormat(locale, {
    style: 'percent', maximumFractionDigits: 1,
  })
  const cleanPercentage = cleanTenths === undefined ? undefined : percentage.format(cleanTenths / 1000)
  const currentComparison = startsAt && hours && cleanShare !== undefined ? `${startsAt}/${hours}` : undefined
  const compareFrom = day.startOf('day').toJSDate().toISOString()
  const compareTo = day.startOf('day').plus({ days: 1 }).toJSDate().toISOString()
  const loadComparison = useCallback((signal: AbortSignal) => getChargingPlan(
    hours!, { from: compareFrom, to: compareTo }, signal, startsAt,
  ), [hours, startsAt, compareFrom, compareTo])
  const comparing = !!currentComparison && comparisonKey === currentComparison
  const comparison = useRequest(comparing ? loadComparison : null)
  const plan = comparison.data?.plan
  const alternative = plan && startsAt && Date.parse(plan.start) !== Date.parse(startsAt) ? plan : null
  const alternativeTenths = alternative && hours ? Math.round((
    getBookingCleanShare(DateTime.fromISO(alternative.start), hours, forecast) ?? alternative.cleanPercentage
  ) * 10) : undefined
  const improvement = alternativeTenths === undefined || cleanTenths === undefined
    ? 0 : (alternativeTenths - cleanTenths) / 10
  const alternativeStart = alternative && DateTime.fromISO(alternative.start, { zone: day.zone, locale })
  const alternativeStartsAt = alternativeStart && alternativeStart.toUTC().toISO({ suppressMilliseconds: true })
  const alternativeBooking = alternative && alternativeStartsAt && startsAt && hours && improvement > 0
    ? { chargerId: alternative.chargerId, chargerName: alternative.chargerName,
      startsAt: alternativeStartsAt, hours, comparisonStartsAt: startsAt }
    : undefined
  const alternativeBay = chargers.find(({ id }) => id === alternativeBooking?.chargerId)
  const alternativeAvailable = alternativeBooking && alternativeStart && alternativeBay && alternativeStart.hasSame(day, 'day')
    && alternativeStart.toMillis() >= now && !overlapsReservation(alternativeStart, alternativeBooking.hours, alternativeBay.reservations)
  const showChoices = comparing && alternativeBooking && alternativeStart && alternativeTenths !== undefined && start && end
  const submitDescription = status ? 'booking-status' : conflict ? 'booking-conflict' : submitReason ? 'booking-submit-reason' : undefined
  const stationSuggestion = conflict && !status && start && hours
    ? starts.filter((time) => time.toMillis() >= Math.max(now, start.toMillis()))
      .map((time) => ({ time, station: chargers.find((charger) =>
        (time.toMillis() !== start.toMillis() || charger.id !== chargerId)
        && !overlapsReservation(time, hours, charger.reservations)) }))
      .find(({ station }) => station)
    : undefined

  useEffect(() => {
    const element = dialog.current
    if (!element) return
    const narrow = window.matchMedia?.('(width < 720px)')

    function openPanel() {
      if (!element) return
      const active = document.activeElement
      const focus = active instanceof HTMLElement && element.contains(active) ? active : heading.current
      if (element.open) element.close()
      if (narrow?.matches) element.showModal()
      else element.show()
      focus?.focus({ preventScroll: true })
      if (!narrow?.matches) element.scrollIntoView?.({ block: 'nearest' })
    }

    openPanel()
    narrow?.addEventListener?.('change', openPanel)
    return () => {
      narrow?.removeEventListener?.('change', openPanel)
      element.close()
    }
  }, [])

  function changeStartOrBay(next: BookingDraft, time: DateTime | undefined, reservations: Reservation[]) {
    const keepHours = preferredHours && time && time.toMillis() >= Date.now()
      && !overlapsReservation(time, preferredHours, reservations)
    onChange({ ...next, hours: keepHours ? preferredHours : undefined, comparisonStartsAt: undefined })
    setError(undefined)
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (submitReason || !bay || !startsAt || !hours) return
    void reserve({ chargerId: bay.id, chargerName: bay.name, startsAt, hours, comparisonStartsAt: booking.comparisonStartsAt })
  }

  async function reserve(selected: Booking) {
    const selectedStart = DateTime.fromISO(selected.startsAt)
    if (status || !selectedStart.isValid || selectedStart.toMillis() < Date.now()) return
    const endsAt = selectedStart.plus({ hours: selected.hours }).toUTC().toISO({ suppressMilliseconds: true })
    if (!endsAt) return
    if (!token) {
      onLogin(selected)
      return
    }

    onChange(selected)
    setSubmitting(true)
    setError(undefined)
    try {
      await createReservation(token, {
        chargerId: selected.chargerId, startsAt: selected.startsAt, hours: selected.hours, comparisonStartsAt: selected.comparisonStartsAt,
      })
      onSuccess(selected, endsAt)
    } catch (reason) {
      if (reason instanceof ApiError && reason.status === 401) {
        onExpired(token)
      } else if (reason instanceof ApiError && reason.status === 409) {
        setRejected(selected)
        onConflict()
      } else {
        setError(reason instanceof Error ? reason : new Error(t('bookingFailure')))
      }
    } finally {
      setSubmitting(false)
    }
  }

  const endLabel = end && (day.hasSame(end, 'day') ? formatSlotTime(end) : `${end.toFormat('ccc, d MMM')} ${formatSlotTime(end)}`)

  return (
    <dialog ref={dialog} className="booking-dialog" aria-labelledby="booking-title"
      onKeyDown={(event) => {
        if (event.key !== 'Escape') return
        event.preventDefault()
        if (!submitting) onClose()
      }}
      onCancel={(event) => {
        event.preventDefault()
        if (!submitting) onClose()
      }}>
      <form onSubmit={submit}>
        <div className="booking-fields">
          <div className="booking-heading">
            <h2 id="booking-title" ref={heading} tabIndex={-1}>{t('bookingTitle')}</h2>
            <button type="button" className="booking-close" onClick={onClose} disabled={submitting}>{t('closeBookingPanel')}</button>
            <p className="muted">{t('localTime', { zone: day.zoneName ?? '' })}</p>
          </div>
          {status && <div id="booking-status" className="feedback">
            <p role={availabilityError ? 'alert' : 'status'}>{status}</p>
            {availabilityError && <button type="button" onClick={retryAvailability}>{t('retry')}</button>}
          </div>}
          <div className="booking-time-fields">
            <label>{t('bookingDate')}
              <input type="date" min={today} value={day.toISODate() ?? ''} disabled={submitting}
                onChange={(event) => {
                  const date = event.currentTarget.value
                  if (!date || event.currentTarget.validity.rangeUnderflow || date === day.toISODate()) return
                  const next = DateTime.fromISO(date, { zone: day.zone })
                  if (!next.isValid) return
                  setError(undefined)
                  setComparisonKey(undefined)
                  onDateChange(date)
                }} />
            </label>
            <label>{t('bookingStart')}
              <select value={start?.toMillis() ?? ''} disabled={!!status || !bay}
                aria-describedby={status ? 'booking-status' : startUnavailable ? 'booking-start-reason' : undefined}
                onChange={(event) => {
                  const next = starts.find((time) => time.toMillis() === Number(event.target.value))
                  const iso = next?.toUTC().toISO()
                  if (iso && bay) changeStartOrBay({ ...booking, startsAt: iso }, next, bay.reservations)
                }}>
                <option value="" disabled>{t('bookingChooseStart')}</option>
                {starts.map((time) => {
                  const reason = startReason(time)
                  const label = reason === 'bookingPast' ? t('bookingStartPassed')
                    : reason === 'bookingStartTaken' ? t('bookingStartNoHour') : undefined
                  return <option key={time.toMillis()} value={time.toMillis()} disabled={!!reason}>
                    {formatSlotTime(time)}{label && ` · ${label}`}
                  </option>
                })}
              </select>
            </label>
            <label>{t('duration')}
              <select value={hours ?? ''} disabled={!!durationBlock}
                aria-describedby={status ? 'booking-status' : startUnavailable ? 'booking-start-reason' : undefined}
                onChange={(event) => {
                  setError(undefined)
                  onChange({ ...booking, hours: Number(event.target.value), comparisonStartsAt: undefined })
                }}>
                <option value="" disabled>{t('bookingChooseDuration')}</option>
                {bookingDurations.map((value) => {
                  const reason = blockedDurations.get(value)
                  return <option key={value} value={value} disabled={!!reason}>{value} h{reason && ` · ${reason}`}</option>
                })}
              </select>
            </label>
          </div>
          {!status && startUnavailable && <p id="booking-start-reason" className="booking-option-reasons">{startUnavailable}</p>}
          <fieldset className="booking-bays" aria-describedby={status ? 'booking-status' : undefined}>
            <legend>{t('bookingBay')}</legend>
            <div className="booking-bay-options">
              {chargers.map(({ id, name, reservations }) => {
                const unavailable = unavailableBays.some((charger) => charger.id === id)
                const slotStatus = !status && start && hours && t(unavailable || overlapsReservation(start, hours, reservations) ? 'busy' : 'free')
                return (
                  <button type="button" key={id} aria-pressed={id === chargerId}
                    disabled={!!status || unavailable}
                    aria-label={t('charger', { name })}
                    aria-describedby={status ? 'booking-status' : unavailable ? 'booking-bay-reasons' : slotStatus ? `booking-bay-${id}` : undefined}
                    onClick={() => {
                      const time = firstFreeStart(starts, Math.max(now, start?.toMillis() ?? now), reservations)
                        ?? firstFreeStart(starts, now, reservations)
                      changeStartOrBay({ chargerId: id, chargerName: name, startsAt: time?.toUTC().toISO() ?? undefined }, time, reservations)
                    }}>
                    <strong>{name}</strong>
                    {slotStatus && <small id={`booking-bay-${id}`}>{slotStatus}</small>}
                  </button>
                )
              })}
            </div>
            {!chargers.length && chargerName && <p>{t('charger', { name: chargerName })}</p>}
            {!status && unavailableBays.length > 0 && <p id="booking-bay-reasons" className="booking-option-reasons">
              {unavailableBays.map(({ name }) => name).join(', ')} · {t('bookingNoBaySpace')}
            </p>}
          </fieldset>
          {conflict && <p id="booking-conflict" className="error-text" role="alert">{t('bookingConflict')}</p>}
          {stationSuggestion?.station && <div className="booking-option-reasons">
            <p>{t(stationSuggestion.time.toMillis() === start?.toMillis() ? 'sameTimeAlternative' : 'nextTimeAlternative', {
              name: stationSuggestion.station.name, time: formatSlotTime(stationSuggestion.time.setLocale(locale)),
            })}</p>
            <button type="button" onClick={() => {
              const station = stationSuggestion.station
              if (!station) return
              onChange({ chargerId: station.id, chargerName: station.name,
                startsAt: stationSuggestion.time.toUTC().toISO({ suppressMilliseconds: true })!, hours })
            }}>{t('chooseAlternative')}</button>
          </div>}
          {error && <p className="error-text" role="alert">{errorText(error, 'bookingFailure')}</p>}
          {endLabel && <p className="booking-estimate" role="status">
            <strong>{t('bookingEnd', { time: endLabel })}</strong>
            <span>{cleanPercentage === undefined ? t('bookingForecastIncomplete') : t('bookingCleanShare', { percentage: cleanPercentage })}</span>
          </p>}
          {submitReason && !conflict && <p id="booking-submit-reason" className="booking-option-reasons">{submitReason}</p>}
          <div className="action-group">
            {!showChoices && <button type="submit" className="primary-button" disabled={!!status || !!submitReason}
              aria-describedby={submitDescription}>
              {submitting ? t('bookPending') : t(token ? 'book' : 'signInToBookAction')}
            </button>}
            {currentComparison && <button type="button" aria-expanded={comparing} disabled={submitting}
              onClick={() => setComparisonKey(comparing ? undefined : currentComparison)}>{t('compareBooking')}</button>}
          </div>
          {comparing && <div className="booking-comparison">
            {comparison.loading && <p role="status">{t('planLoading')}</p>}
            {comparison.error && <div className="feedback">
              <p role="alert">{errorText(comparison.error)}</p><button type="button" onClick={comparison.retry}>{t('retry')}</button>
            </div>}
            {comparison.data && improvement <= 0 && <p role="status">
              {t(alternative ? 'noCleanerBooking' : 'noComparableBooking')}
            </p>}
            {showChoices && <>
              <dl className="comparison-results">
                <div>
                  <dt>{t('currentBooking')}</dt>
                  <dd>{formatBookingRange(start, end)}</dd>
                  <dd>{t('charger', { name: bay?.name ?? chargerName ?? '—' })} · {cleanPercentage}</dd>
                  <dd><button type="submit" className="primary-button" disabled={!!status || !!submitReason}
                    aria-describedby={submitDescription}>{t('bookCurrentTime')}</button></dd>
                </div>
                <div>
                  <dt>{t('cleanestAlternative')}</dt>
                  <dd>{formatBookingRange(alternativeStart, alternativeStart.plus({ hours: alternativeBooking.hours }))}</dd>
                  <dd>{t('charger', { name: alternativeBooking.chargerName })} · {percentage.format(alternativeTenths / 1000)}</dd>
                  <dd><button type="button" disabled={!!status || !alternativeAvailable || comparison.refreshing || !!comparison.error}
                    onClick={() => {
                      setComparisonKey(undefined)
                      void reserve(alternativeBooking)
                    }}>{t('bookAlternativeTime')}</button></dd>
                </div>
              </dl>
              <p className="muted">{new Intl.NumberFormat(locale, {
                maximumFractionDigits: 1, signDisplay: 'exceptZero',
              }).format(improvement)} {t('percentagePoints')}</p>
            </>}
          </div>}
        </div>
      </form>
    </dialog>
  )
}
