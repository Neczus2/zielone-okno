import { useState, type FormEvent } from 'react'
import { ApiError, login, register } from '../api/client'
import type { Session } from '../api/types'

export function LoginPage({ message, onSuccess }: { message?: string; onSuccess: (session: Session) => void }) {
  const [creating, setCreating] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState('')

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (submitting) return
    const form = new FormData(event.currentTarget)
    const credentials = { username: String(form.get('username')), password: String(form.get('password')) }
    setSubmitting(true)
    setError('')
    try {
      onSuccess(await (creating ? register(credentials) : login(credentials)))
    } catch (error) {
      if (error instanceof ApiError && !creating && error.status === 401) {
        setError('Nieprawidłowa nazwa użytkownika lub hasło.')
      } else if (error instanceof ApiError && creating && error.status === 409) {
        setError('Ta nazwa jest już zajęta.')
      } else {
        setError(error instanceof Error ? error.message : 'Nie udało się wysłać formularza.')
      }
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <main className="shell content-page">
      <h1>{creating ? 'Utwórz konto' : 'Zaloguj się'}</h1>
      {message && <p role="status">{message}</p>}
      <section className="login-panel">
        <div className="account-mode" role="group" aria-label="Rodzaj formularza">
          {[false, true].map((mode) => (
            <button type="button" key={String(mode)} aria-pressed={creating === mode} disabled={submitting}
              onClick={() => { setCreating(mode); setError('') }}>
              {mode ? 'Utwórz konto' : 'Zaloguj się'}
            </button>
          ))}
        </div>
        <form className="account-form" onSubmit={submit}>
          <label>Nazwa użytkownika<input name="username" autoComplete="username" /></label>
          <label>Hasło<input name="password" type="password"
            autoComplete={creating ? 'new-password' : 'current-password'} /></label>
          {creating && <p className="muted">Nazwa: 3–30 znaków (litery, cyfry, podkreślenie). Hasło: co najmniej 8 znaków.</p>}
          {error && <p className="error-text" role="alert">{error}</p>}
          <button className="primary-button" disabled={submitting}>
            {submitting ? 'Wysyłanie…' : creating ? 'Utwórz konto' : 'Zaloguj się'}
          </button>
        </form>
        {!creating && <p className="muted">Konto demo: demo / demo1234</p>}
      </section>
    </main>
  )
}
