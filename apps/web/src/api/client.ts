const apiUrl = import.meta.env.VITE_API_URL ?? 'http://localhost:3000'

export async function getHealth(signal?: AbortSignal): Promise<void> {
  const response = await fetch(new URL('/api/health', apiUrl), { signal })

  if (!response.ok) {
    throw new Error(`API zwróciło HTTP ${response.status}.`)
  }
}
