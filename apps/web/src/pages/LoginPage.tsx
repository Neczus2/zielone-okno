import { useLanguage, type TextKey } from '../i18n/language'
import { useState, type FormEvent } from 'react'
import { ApiError, login, register } from '../api/client'
import type { Session } from '../api/types'

export function LoginPage({ message, focusUsername, onSuccess }: { message?: string; focusUsername?: boolean; onSuccess: (session: Session) => void }) {
  const { t, errorText } = useLanguage()
  const [creating, setCreating] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState<Error | TextKey | null>(null)

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (submitting) return
    const form = new FormData(event.currentTarget)
    const credentials = { username: String(form.get('username')), password: String(form.get('password')) }
    setSubmitting(true)
    setError(null)
    try {
      onSuccess(await (creating ? register(credentials) : login(credentials)))
    } catch (error) {
      if (error instanceof ApiError && !creating && error.status === 401) {
        setError('invalidCredentials')
      } else if (error instanceof ApiError && creating && error.status === 409) {
        setError('usernameTaken')
      } else {
        setError(error instanceof Error ? error : 'formError')
      }
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <main className="shell content-page">
      <h1>{creating ? t('signUp') : t('signIn')}</h1>
      {message && <p role="status">{message}</p>}
      <section className="login-panel">
        <div className="account-mode" role="group" aria-label={t('formMode')}>
          {[false, true].map((mode) => (
            <button type="button" key={String(mode)} aria-pressed={creating === mode} disabled={submitting}
              onClick={() => { setCreating(mode); setError(null) }}>
              {mode ? t('signUp') : t('signIn')}
            </button>
          ))}
        </div>
        <form className="account-form" onSubmit={submit}>
          <label>{t('username')}<input name="username" autoComplete="username" autoFocus={focusUsername} /></label>
          <label>{t('password')}<input name="password" type="password"
            autoComplete={creating ? 'new-password' : 'current-password'} /></label>
          {creating && <p className="muted">{t('registerHint')}</p>}
          {error && <p className="error-text" role="alert">{typeof error === 'string' ? t(error)
            : errorText(error, 'formError', creating ? 'registerValidation' : 'validationError')}</p>}
          <button className="primary-button" disabled={submitting}>
            {submitting ? t('sending') : creating ? t('signUp') : t('signIn')}
          </button>
        </form>
        {!creating && <p className="muted">{t('demoAccount')}</p>}
      </section>
    </main>
  )
}
