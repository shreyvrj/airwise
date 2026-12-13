import { useEffect, useState } from 'react'
import { load, type Report } from './data'

// Visiting the same route twice (especially in Compare) only needs one request.
const requests = new Map<string, Promise<Report>>()
function fetchRoute(code: string) {
  if (!requests.has(code)) {
    requests.set(
      code,
      load<Report>('routes/' + code).catch((error) => {
        requests.delete(code)
        throw error
      }),
    )
  }
  return requests.get(code)!
}

export function useRoute(code: string, revision: string) {
  const [report, setReport] = useState<Report>()
  const [error, setError] = useState(false)
  const [attempt, retry] = useState(0)
  useEffect(() => {
    let current = true
    setError(false)
    fetchRoute(code).then(
      (resp) => {
        if (!current) return
        if (resp.revision !== revision || resp.route !== code) {
          requests.delete(code)
          setError(true)
        } else setReport(resp)
      },
      () => {
        if (current) setError(true)
      },
    )
    return () => {
      current = false
    }
  }, [code, revision, attempt])
  return {
    rows: report?.route === code ? report.buckets : null,
    error,
    retry: () => retry((n) => n + 1),
  }
}
