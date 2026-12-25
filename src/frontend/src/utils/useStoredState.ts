import { useEffect, useState, type Dispatch, type SetStateAction } from 'react'

export function readStored<T>(key: string, fallback: T): T {
  try {
    const saved = window.localStorage.getItem(key)
    return saved === null ? fallback : (JSON.parse(saved) as T)
  } catch {
    return fallback
  }
}

/** Demo state that survives a page refresh. It still works when browser storage is blocked. */
export function useStoredState<T>(
  key: string,
  initial: T,
  prepare: (saved: T) => T = (saved) => saved,
): [T, Dispatch<SetStateAction<T>>] {
  const [state, setState] = useState<T>(() => prepare(readStored(key, initial)))
  useEffect(() => {
    try {
      window.localStorage.setItem(key, JSON.stringify(state))
    } catch {
      /* Storage is optional in Demo mode. */
    }
  }, [key, state])
  return [state, setState]
}
