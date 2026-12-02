import { readFileSync } from 'node:fs'
import { expect, it, vi } from 'vitest'

const html = readFileSync('index.html', 'utf8')
const script = new DOMParser().parseFromString(html, 'text/html').getElementById('initial-theme')!
const setInitialTheme = new Function(script.textContent ?? '')

it.each([
  ['light', true, 'light'],
  ['dark', false, 'dark'],
  [null, true, 'dark'],
  ['nieznany', undefined, 'light'],
])('wybiera motyw przy zapisie %s i ustawieniu systemu %s', (saved, prefersDark, expected) => {
  localStorage.clear()
  if (saved) localStorage.setItem('zielone-okno-theme', saved)
  vi.stubGlobal('matchMedia', prefersDark === undefined ? undefined : () => ({ matches: prefersDark }))
  setInitialTheme()
  expect(document.documentElement).toHaveAttribute('data-theme', expected)
})
