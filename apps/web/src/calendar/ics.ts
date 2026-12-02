import type { SavedReservation } from '../api/types'
import { translate, type Language } from '../i18n/language'

function utc(value: Date) {
  return value.toISOString().slice(0, 19).replace(/[-:]/g, '') + 'Z'
}

function escapeText(value: string) {
  return value.replace(/\\/g, '\\\\').replace(/\r\n|\r|\n/g, '\\n')
    .replace(/,/g, '\\,').replace(/;/g, '\\;')
}

export function buildIcs(reservations: SavedReservation[], stamp: Date, language: Language = 'pl'): string {
  const lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Zielone Okno//' + language.toUpperCase()]
  for (const { id, chargerName, startsAt, endsAt } of reservations) {
    lines.push(
      'BEGIN:VEVENT',
      'UID:' + escapeText(id) + '@zielone-okno',
      'DTSTAMP:' + utc(stamp),
      'DTSTART:' + utc(new Date(startsAt)),
      'DTEND:' + utc(new Date(endsAt)),
      'SUMMARY:' + escapeText(translate(language, 'icsSummary', { name: chargerName })),
      'LOCATION:' + escapeText(translate(language, 'stationLocation')),
      'END:VEVENT',
    )
  }
  // Stanowiska mają krótkie nazwy, więc linie nie wymagają składania.
  return [...lines, 'END:VCALENDAR', ''].join('\r\n')
}
