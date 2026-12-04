import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { expect, it, vi } from 'vitest'
import type { Analytics } from '../api/types'
import { AnalyticsPage } from './AnalyticsPage'

const data: Analytics = {
  count: 3, hours: 5, cleanPercentage: 55, cleanCount: 1, measuredCount: 2,
  charges: [
    { startsAt: '2026-11-28T11:00:00Z', hours: 1, cleanPercentage: null },
    { startsAt: '2026-11-29T23:30:00Z', hours: 2, cleanPercentage: 60, inRecommendedWindow: true, comparisonCleanPercentage: 47 },
    { startsAt: '2026-11-30T06:00:00Z', hours: 2, cleanPercentage: 50, inRecommendedWindow: false },
  ],
}

function renderAnalytics(result: Analytics = data) {
  const fetcher = vi.fn(async (_url: URL) => Response.json(result))
  vi.stubGlobal('fetch', fetcher)
  render(<AnalyticsPage token="test" onLogin={vi.fn()} onExpired={vi.fn()} />)
  return fetcher
}

it('domyślnie pobiera 30 dni i wysyła nowy okres po zmianie wyboru', async () => {
  const fetcher = renderAnalytics()
  const period = screen.getByRole('group', { name: 'Okres' })
  expect(within(period).getByRole('button', { name: '30 dni' })).toHaveAttribute('aria-pressed', 'true')
  expect(fetcher.mock.calls[0][0].searchParams.get('period')).toBe('30')
  await userEvent.click(within(period).getByRole('button', { name: '7 dni' }))
  await waitFor(() => expect(fetcher.mock.calls.at(-1)?.[0].searchParams.get('period')).toBe('7'))
})

it('rozdziela statusy rekomendacji i pokazuje lokalną datę oraz wybór alternatywy w historii', async () => {
  renderAnalytics()
  const summary = await screen.findByRole('region', { name: 'Rezerwacje a polecane okno' })
  const groups = within(summary).getAllByRole('listitem')
  expect(groups).toHaveLength(3)
  expect(groups[0]).toHaveTextContent('W polecanym oknie1')
  expect(groups[1]).toHaveTextContent('Poza polecanym oknem1')
  expect(groups[2]).toHaveTextContent('Bez zapisu rekomendacji1')
  const history = within(screen.getByRole('region', { name: 'Historia ładowań' }))
  const rows = history.getAllByRole('listitem')
  expect(rows[0].querySelector('time')).toHaveAttribute('datetime', data.charges[2].startsAt)
  expect(rows[1]).toHaveTextContent('30 listopada 2026')
  expect(rows[1]).toHaveTextContent('47% → 60%')
  expect(rows[1]).toHaveTextContent('+13 pkt proc.')
  expect(rows[2]).toHaveTextContent('Brak prognozy')
})

it('pokazuje pusty okres bez aktywnego eksportu', async () => {
  renderAnalytics({ count: 0, hours: 0, cleanPercentage: null, cleanCount: 0, measuredCount: 0, charges: [] })
  expect(await screen.findByText('Brak zakończonych rezerwacji w tym okresie.')).toBeInTheDocument()
  expect(screen.queryByRole('button', { name: 'Pobierz CSV' })).not.toBeInTheDocument()
})

it('eksportuje historię bieżącego okresu z zachowaniem braku prognozy', async () => {
  const create = vi.fn((_blob: Blob) => 'blob:charging-history')
  const OldUrl = URL
  vi.stubGlobal('URL', class extends OldUrl {
    static createObjectURL = create
    static revokeObjectURL = vi.fn()
  })
  let downloaded = ''
  const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (this: HTMLAnchorElement) {
    downloaded = this.download
  })
  try {
    renderAnalytics()
    await userEvent.click(await screen.findByRole('button', { name: 'Pobierz CSV' }))
    const file = create.mock.calls[0][0]
    const csv = await new Promise<string>((resolve, reject) => {
      const reader = new FileReader()
      reader.onload = () => resolve(String(reader.result))
      reader.onerror = reject
      reader.readAsText(file)
    })
    expect(csv).toContain('"2026-11-30 00:30 +01:00";"2";"60%";"W polecanym oknie";"47%"')
    expect(csv).toContain(';"1";"";"Bez zapisu rekomendacji";""')
    expect(downloaded).toBe('zielone-okno-analiza-30.csv')
  } finally {
    click.mockRestore()
  }
})
