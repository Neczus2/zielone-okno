import { render, screen, within } from '@testing-library/react'
import { expect, it, vi } from 'vitest'
import { EnergyPage } from './EnergyPage'

function show(percentages: (number | null)[]) {
  vi.stubGlobal('fetch', vi.fn(async () => Response.json({
    days: percentages.map((cleanPercentage, index) => ({
      date: `2026-12-0${index + 1}`, cleanPercentage, availableSlots: cleanPercentage === null ? 0 : 48,
      expectedSlots: 48, sources: [{ fuel: 'gas', percentage: 20 }, { fuel: 'wind', percentage: 80 }],
    })),
  })))
  render(<EnergyPage />)
}

it.each([
  [[40, 60, 30], 'Jutro'],
  [[null, 60, 60], 'Jutro'],
] as const)('wyróżnia najczystszy dzień, także przy remisie i braku danych (%j)', async (shares, label) => {
  show([...shares])
  const badge = await screen.findByText('Najczystszy dzień')
  expect(within(badge.closest('article')!).getByRole('heading', { name: label })).toBeInTheDocument()
  if (shares[0] === null) {
    expect(screen.getByText('Brak danych')).toBeInTheDocument()
    expect(screen.queryByText(/Prognoza niepełna/)).not.toBeInTheDocument()
  }
})

it('grupuje pozostałe źródła i pozwala obejrzeć ich udziały', async () => {
  show([80, 60, 40])
  const [day] = await screen.findAllByRole('article')
  const [first, second] = within(day).getAllByRole('listitem')
  expect(first).toHaveTextContent(/Wiatr.*80/)
  expect(second).toHaveTextContent(/Inne.*20/)
  expect(within(day).getByText('Pozostałe źródła').parentElement).toHaveTextContent(/Gaz.*20/)
})
