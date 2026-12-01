import { useEffect, useState } from 'react'
import { getHealth } from './api/client'

export default function App() {
  const [message, setMessage] = useState('Łączenie z API…')

  useEffect(() => {
    const controller = new AbortController()

    getHealth(controller.signal)
      .then(() => setMessage('API działa'))
      .catch(() => {
        if (!controller.signal.aborted) {
          setMessage('Brak połączenia z API')
        }
      })

    return () => controller.abort()
  }, [])

  return (
    <main>
      <h1>Zielone Okno</h1>
      <p role="status">{message}</p>
    </main>
  )
}
