import { describe, expect, it } from 'vitest'
import { createRandom, hashSeed, nextRandom } from '../../src/core/rng'

describe('rng', () => {
  it('nextRandom is deterministic and stays in [0, 1)', () => {
    expect(nextRandom(42)).toEqual(nextRandom(42))
    let state = 1
    for (let i = 0; i < 1000; i++) {
      const r = nextRandom(state)
      expect(r.value).toBeGreaterThanOrEqual(0)
      expect(r.value).toBeLessThan(1)
      state = r.state
    }
  })

  it('hashSeed depends on every part and on order', () => {
    expect(hashSeed(1, 2, 3)).toBe(hashSeed(1, 2, 3))
    expect(hashSeed(1, 2, 3)).not.toBe(hashSeed(1, 2, 4))
    expect(hashSeed(1, 2)).not.toBe(hashSeed(2, 1))
  })

  it('createRandom replays the same sequence for the same seed', () => {
    const a = createRandom(7)
    const b = createRandom(7)
    expect([a(), a(), a()]).toEqual([b(), b(), b()])
  })
})
