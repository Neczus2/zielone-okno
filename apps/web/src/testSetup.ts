/// <reference types="node" />
import '@testing-library/jest-dom/vitest'
import process from 'node:process'
import { cleanup } from '@testing-library/react'
import { Settings } from 'luxon'
import { afterEach, beforeEach, vi } from 'vitest'

process.env.TZ = 'Europe/Warsaw'
Settings.defaultZone = 'Europe/Warsaw'
Object.defineProperty(navigator, 'language', { configurable: true, value: 'pl-PL' })

Object.assign(HTMLDialogElement.prototype, {
  show(this: HTMLDialogElement) { this.setAttribute('open', '') },
  showModal(this: HTMLDialogElement) { this.setAttribute('open', '') },
  close(this: HTMLDialogElement) { this.removeAttribute('open') },
})

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date('2026-12-01T10:00:00Z'))
})

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
  vi.useRealTimers()
})
