import { useEffect, useState } from 'react'

export function useRequest<T>(load: ((signal: AbortSignal) => Promise<T>) | null) {
  const [attempt, setAttempt] = useState(0)
  const [result, setResult] = useState<{
    load: typeof load
    attempt: number
    data?: T
    error?: Error
  }>()

  useEffect(() => {
    if (!load) return
    const controller = new AbortController()
    load(controller.signal).then(
      (data) => {
        if (!controller.signal.aborted) setResult({ load, attempt, data })
      },
      (error: Error) => {
        if (!controller.signal.aborted) setResult((previous) => ({
          load, attempt, error, data: previous?.load === load ? previous.data : undefined,
        }))
      },
    )
    return () => controller.abort()
  }, [load, attempt])

  const previous = load && result?.load === load ? result : undefined
  const current = previous?.attempt === attempt ? previous : undefined
  return {
    data: previous?.data,
    error: current?.error,
    loading: load !== null && current === undefined && previous?.data === undefined,
    refreshing: load !== null && current === undefined && previous?.data !== undefined,
    retry: () => setAttempt((value) => value + 1),
  }
}
