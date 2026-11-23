import { useSyncExternalStore } from 'react'

interface Subscribable<S> {
  getState(): S
  subscribe(listener: () => void): () => void
}

/** Re-renders when a Store changes. */
export function useStoreState<S>(store: Subscribable<S>): S {
  return useSyncExternalStore(
    (onChange) => store.subscribe(() => onChange()),
    () => store.getState(),
  )
}
