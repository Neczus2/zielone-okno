import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { expect, it, vi } from 'vitest'
import type { Analytics } from '../api/types'
import { AnalyticsPage } from './AnalyticsPage'

const data: Analytics = {
  count: 3, hours: 5, cleanPercentage: 55, cleanCount: 1, measuredCount: 2,
  charges: [
    { startsAt: '2026-11-28T11:00:00Z', hours: 1, cleanPercentage: null },
    { startsAt: '2026-11-29T23:30:00Z', hours: 2, cleanPercentage: 60 },
    { startsAt: '2026-11-30T06:00:00Z', hours: 2, cleanPercentage: 50 },
  ],
}

function renderAnalytics(result: Analytics = data) {
  const fetcher = vi.fn(async (_url: URL) => Response.json(result))
  vi.stubGlobal('fetch', fetcher)
  const { container } = render(<AnalyticsPage token="test" onLogin={vi.fn()} onExpired={vi.fn()} />)
  return { fetcher, container }
}

it('domyślnie pobiera 30 dni i wysyła nowy okres po zmianie listy', async () => {
  const { fetcher } = renderAnalytics()
  const period = screen.getByRole('combobox', { name: 'Okres' })
  expect(period).toHaveValue('30')
  expect(fetcher.mock.calls[0][0].searchParams.get('period')).toBe('30')
  await userEvent.selectOptions(period, '7')
  await waitFor(() => expect(fetcher.mock.calls.at(-1)?.[0].searchParams.get('period')).toBe('7'))
})

it('przewija wykres w prawo po pobraniu danych i zmianie okresu', async () => {
  const scrollWidth = vi.spyOn(Element.prototype, 'scrollWidth', 'get').mockReturnValue(960)
  const clientWidth = vi.spyOn(Element.prototype, 'clientWidth', 'get').mockReturnValue(320)
  try {
    const { container } = renderAnalytics()
    await screen.findByRole('heading', { name: 'Godziny ładowania' })
    const chart = container.querySelector('.charge-chart-scroll')!
    expect(chart.scrollLeft).toBe(640)
    chart.scrollLeft = 0
    await userEvent.selectOptions(screen.getByRole('combobox', { name: 'Okres' }), '7')
    await waitFor(() => expect(container.querySelector('.charge-chart-scroll')).toHaveProperty('scrollLeft', 640))
  } finally {
    scrollWidth.mockRestore()
    clientWidth.mockRestore()
  }
})

it('pokazuje proporcję i umieszcza dwa ładowania z jednej lokalnej daty w tym samym słupku', async () => {
  const { container } = renderAnalytics()
  expect(await screen.findByText('1 z 2')).toBeInTheDocument()
  const combined = screen.getByTitle(/30 lis 2026 · 4 h/)
  expect(parseFloat(combined.querySelector<HTMLElement>('.charge-clean')!.style.height)).toBeCloseTo(55)
  expect(parseFloat(combined.querySelector<HTMLElement>('.charge-other')!.style.height)).toBeCloseTo(45)
  expect(screen.getByTitle(/29 lis 2026 · 0 h/)).toBeInTheDocument()
  expect(container.querySelector('.charge-missing[style="height: 25%;"]')).toBeInTheDocument()

  await userEvent.click(screen.getByText('Dane poszczególnych ładowań'))
  const table = within(screen.getByRole('table'))
  const rows = table.getAllByRole('row')
  expect(rows).toHaveLength(4)
  expect(rows[1].querySelector('time')).toHaveAttribute('datetime', data.charges[2].startsAt)
  expect(table.getByText('Brak prognozy')).toBeInTheDocument()
})

it('pokazuje brak danych w kafelku 60%, gdy żadna prognoza nie jest zapisana', async () => {
  renderAnalytics({
    count: 1, hours: 1, cleanPercentage: null, cleanCount: 0, measuredCount: 0,
    charges: [data.charges[0]],
  })
  const label = await screen.findByText('Ładowania z min. 60% czystej energii')
  expect(label.nextElementSibling).toHaveTextContent('Brak danych')
  expect(screen.getByRole('heading', { name: 'Godziny ładowania' })).toBeVisible()
})
