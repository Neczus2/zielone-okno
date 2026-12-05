import { createContext, useContext, useEffect, useState, type ReactNode } from 'react'
import { ApiError } from '../api/client'
import { en } from './en'
import { pl } from './pl'

export type Language = 'pl' | 'en'
export type TextKey = keyof typeof pl
type Values = Record<string, string | number>

export function translate(language: Language, key: TextKey, values?: Values) {
  const message = (language === 'pl' ? pl : en)[key]
  return values ? message.replace(/\{(\w+)\}/g, (match, name: string) => String(values[name] ?? match)) : message
}

const errorKeys: Partial<Record<string, TextKey>> = {
  NETWORK_ERROR: 'networkError', INVALID_RESPONSE: 'invalidResponse',
  VALIDATION_ERROR: 'validationError', UNAUTHORIZED: 'unauthorized',
  PAYLOAD_TOO_LARGE: 'payloadTooLarge',
  CHARGER_NOT_FOUND: 'chargerNotFound', RESERVATION_NOT_FOUND: 'bookingGone',
  NOT_FOUND: 'notFound', SLOT_TAKEN: 'bookingConflict', USERNAME_TAKEN: 'usernameTaken',
  INVALID_CREDENTIALS: 'invalidCredentials', NO_CHARGING_WINDOW: 'windowUnavailable',
  ENERGY_API_ERROR: 'energyError', INTERNAL_ERROR: 'serverError',
}

const statusKeys: Partial<Record<number, TextKey>> = {
  400: 'validationError', 401: 'unauthorized', 404: 'notFound', 413: 'payloadTooLarge',
  500: 'serverError', 502: 'energyError',
}

function languageValue(language: Language, setLanguage: (language: Language) => void) {
  const t = (key: TextKey, values?: Values) => translate(language, key, values)
  return {
    language, setLanguage, t, locale: language === 'pl' ? 'pl-PL' : 'en-GB',
    errorText(error: unknown, fallback: TextKey = 'requestFailed', validation: TextKey = 'validationError') {
      if (language === 'pl' && error instanceof Error) return error.message
      if (!(error instanceof ApiError)) return t(fallback)
      return t(error.code === 'VALIDATION_ERROR' ? validation
        : errorKeys[error.code] ?? statusKeys[error.status] ?? fallback)
    },
  }
}

const LanguageContext = createContext(languageValue('pl', () => {}))
const storageKey = 'zielone-okno-language'

function initialLanguage(): Language {
  try {
    const saved = localStorage.getItem(storageKey)
    if (saved === 'pl' || saved === 'en') return saved
  } catch {
    // Przy zablokowanym zapisie decyduje język przeglądarki.
  }
  return navigator.language.toLowerCase().startsWith('pl') ? 'pl' : 'en'
}

export function LanguageProvider({ children }: { children: ReactNode }) {
  const [language, updateLanguage] = useState(initialLanguage)
  useEffect(() => {
    document.documentElement.lang = language
    document.title = 'Zielone Okno · ' + translate(language, 'planCharging')
  }, [language])

  function setLanguage(next: Language) {
    updateLanguage(next)
    try { localStorage.setItem(storageKey, next) } catch {
      // Wybór pozostaje dostępny do odświeżenia strony.
    }
  }

  return <LanguageContext.Provider value={languageValue(language, setLanguage)}>{children}</LanguageContext.Provider>
}

export function useLanguage() {
  return useContext(LanguageContext)
}
