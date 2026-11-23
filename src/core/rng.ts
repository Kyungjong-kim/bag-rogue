/** mulberry32 step. `state` is a uint32; returns a value in [0, 1) and the next state. */
export function nextRandom(state: number): { value: number; state: number } {
  const next = (state + 0x6d2b79f5) >>> 0
  let t = next
  t = Math.imul(t ^ (t >>> 15), t | 1)
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
  return { value: ((t ^ (t >>> 14)) >>> 0) / 4294967296, state: next }
}

/** Mixes integers into one uint32 seed (FNV-1a over 32-bit words). */
export function hashSeed(...parts: number[]): number {
  let h = 2166136261
  for (const part of parts) {
    h ^= part >>> 0
    h = Math.imul(h, 16777619) >>> 0
  }
  return h >>> 0
}

/** Sequential random source built on nextRandom. */
export function createRandom(seed: number): () => number {
  let state = seed >>> 0
  return () => {
    const r = nextRandom(state)
    state = r.state
    return r.value
  }
}

export function randomSeed(): number {
  return Math.floor(Math.random() * 0xffffffff) >>> 0
}
