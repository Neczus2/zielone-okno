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
        if (!controller.signal.aborted) setResult({ load, attempt, error })
      },
    )
    return () => controller.abort()
  }, [load, attempt])

  const current = result?.load === load && result.attempt === attempt ? result : undefined
  return {
    data: current?.data,
    error: current?.error,
    loading: load !== null && current === undefined,
    retry: () => setAttempt((value) => value + 1),
  }
}
