import { useEffect, useState } from 'react'
import { store } from './store'
import { initVoroforce } from './vf'

export function Voroforce() {
  const [error, setError] = useState<Error | null>(null)

  useEffect(() => {
    const tryInit = () => {
      try {
        initVoroforce()
      } catch (e) {
        setError(e as Error)
      }
    }

    // attempt initial
    void tryInit()
    const unsub = store.subscribe(
      (s) => s.preset,
      () => {
        setTimeout(() => {
          const current = store.getState().voroforce
          if (current) {
            try {
              current.dispose()
            } catch (_) {}
            store.setState({ voroforce: undefined })
          }
          tryInit()
        }, 100)
      },
    )
    return () => {
      unsub()
      const current = store.getState().voroforce
      if (current) {
        try {
          current.dispose()
        } catch (_) {}
        store.setState({ voroforce: undefined })
      }
    }
  }, [])

  if (error) {
    throw error
  }

  return null
}
