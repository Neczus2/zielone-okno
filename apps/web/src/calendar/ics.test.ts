import { expect, it } from 'vitest'
import { buildIcs } from './ics'

const reservation = {
  id: 'id-1', chargerId: 'stacja-a', chargerName: 'A',
  startsAt: '2026-12-02T23:30:00+01:00', endsAt: '2026-12-03T01:30:00+01:00',
}
const stamp = new Date('2026-12-02T11:00:00.420+01:00')

it('zapisuje daty w UTC, UID i końce linii CRLF', () => {
  const output = buildIcs([reservation, { ...reservation, id: 'id-2' }], stamp)
  expect(output.replace(/\r\n/g, '')).not.toMatch(/[\r\n]/)
  expect(output.endsWith('END:VCALENDAR\r\n')).toBe(true)
  expect(output.match(/BEGIN:VEVENT/g)).toHaveLength(2)
  expect(output).toContain('UID:id-1@zielone-okno\r\n')
  expect(output).toContain('UID:id-2@zielone-okno\r\n')
  expect(output).toContain('DTSTAMP:20261202T100000Z\r\n')
  expect(output).toContain('DTSTART:20261202T223000Z\r\n')
  expect(output).toContain('DTEND:20261203T003000Z\r\n')
})

it('chroni ukośnik odwrotny, przecinek, średnik i nową linię', () => {
  const output = buildIcs([{ ...reservation, chargerName: 'A\\B,C;D\r\nE' }], stamp)
  expect(output).toContain('SUMMARY:Ładowanie EV: stanowisko A\\\\B\\,C\\;D\\nE\r\n')
  expect(output).toContain("LOCATION:Stacja King's Cross\\, Londyn\r\n")
})

it('zwraca pusty kalendarz dla pustej listy', () => {
  expect(buildIcs([], stamp)).toBe('BEGIN:VCALENDAR\r\nVERSION:2.0\r\nPRODID:-//Zielone Okno//PL\r\nEND:VCALENDAR\r\n')
})
