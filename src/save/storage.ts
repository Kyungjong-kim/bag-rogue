import { parseMeta, parseRun, serialize, type Parsed } from '../core/save'
import type { MetaState, RunState } from '../core/types'

export const META_KEY = 'bagrogue.meta.v1'
export const RUN_KEY = 'bagrogue.run.v1'
export const backupKey = (key: string): string => `${key}_backup`

export type KeyValueStorage = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>

export type Loaded<T> = { kind: 'empty' } | { kind: 'loaded'; data: T } | { kind: 'corrupt' } | { kind: 'unavailable' }

/** localStorage when it works (private mode or blocked storage can throw), else null. */
export function browserStorage(): KeyValueStorage | null {
  try {
    const storage = window.localStorage
    storage.setItem('bagrogue.probe', '1')
    storage.removeItem('bagrogue.probe')
    return storage
  } catch {
    return null
  }
}

function load<T>(storage: KeyValueStorage | null, key: string, parse: (text: string) => Parsed<T>): Loaded<T> {
  if (!storage) return { kind: 'unavailable' }
  let text: string | null
  try {
    text = storage.getItem(key)
  } catch {
    return { kind: 'unavailable' }
  }
  if (text === null) return { kind: 'empty' }
  const parsed = parse(text)
  if (parsed.ok) return { kind: 'loaded', data: parsed.data }
  try {
    // Only the latest corrupt save is kept: a later corruption overwrites the previous backup.
    storage.setItem(backupKey(key), text)
    storage.removeItem(key)
  } catch {
    // Storage refused the backup; the game still continues without it.
  }
  return { kind: 'corrupt' }
}

function write(storage: KeyValueStorage | null, key: string, data: MetaState | RunState): boolean {
  if (!storage) return false
  try {
    storage.setItem(key, serialize(data))
    return true
  } catch {
    return false
  }
}

export const loadMeta = (storage: KeyValueStorage | null): Loaded<MetaState> => load(storage, META_KEY, parseMeta)
export const loadRun = (storage: KeyValueStorage | null): Loaded<RunState> => load(storage, RUN_KEY, parseRun)
export const writeMeta = (storage: KeyValueStorage | null, meta: MetaState): boolean => write(storage, META_KEY, meta)
export const writeRun = (storage: KeyValueStorage | null, run: RunState): boolean => write(storage, RUN_KEY, run)

export function clearRun(storage: KeyValueStorage | null): void {
  try {
    storage?.removeItem(RUN_KEY)
  } catch {
    // Nothing else to do when storage is blocked.
  }
}

export interface Debouncer {
  schedule(): void
  flush(): void
  cancel(): void
}

/** Runs `fn` once, `delayMs` after the last schedule(); flush() runs a pending call now. */
export function createDebouncer(fn: () => void, delayMs: number): Debouncer {
  let timer: ReturnType<typeof setTimeout> | null = null
  return {
    schedule() {
      if (timer !== null) clearTimeout(timer)
      timer = setTimeout(() => {
        timer = null
        fn()
      }, delayMs)
    },
    flush() {
      if (timer === null) return
      clearTimeout(timer)
      timer = null
      fn()
    },
    cancel() {
      if (timer !== null) clearTimeout(timer)
      timer = null
    },
  }
}
