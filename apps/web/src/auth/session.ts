import type { Session } from '../api/types'

const key = 'zielone-okno-session'

export function readSession(): Session | null {
  try {
    const raw = localStorage.getItem(key)
    if (!raw) return null
    const session = JSON.parse(raw) as Partial<Session> | null
    if (typeof session?.token === 'string' && session.token
      && typeof session.user?.id === 'string' && session.user.id
      && typeof session.user.username === 'string' && session.user.username) {
      return { token: session.token, user: { id: session.user.id, username: session.user.username } }
    }
  } catch {
    return null
  }
  return null
}

export function saveSession(session: Session) {
  try {
    localStorage.setItem(key, JSON.stringify(session))
  } catch {
    // Sesja pozostaje dostępna w pamięci do zamknięcia strony.
  }
}

export function clearSession() {
  try {
    localStorage.removeItem(key)
  } catch {
    // Stan aplikacji zostanie wyczyszczony również bez dostępu do pamięci.
  }
}
