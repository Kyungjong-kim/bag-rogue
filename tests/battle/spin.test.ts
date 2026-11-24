import { describe, expect, it } from 'vitest'
import { SPIN_DURATION, SPIN_HIT_COOLDOWN } from '../../src/battle/constants'
import { spinLayout } from '../../src/battle/spin'
import { WEAPONS } from '../../src/core/data/items'

describe('spin layout', () => {
  it('spreads hammers that start together evenly around the player', () => {
    expect(spinLayout([2]).map((s) => s.angle)).toEqual([0])
    const two = spinLayout([2, 2]).map((s) => s.angle)
    expect(two[1]! - two[0]!).toBeCloseTo(Math.PI)
    const three = spinLayout([2, 2, 2]).map((s) => s.angle)
    expect(three[2]! - three[1]!).toBeCloseTo((2 * Math.PI) / 3)
  })

  it('offsets each hammer’s hits so their damage numbers come apart', () => {
    expect(spinLayout([2, 2]).map((s) => s.delay)).toEqual([0, SPIN_HIT_COOLDOWN / 2])
    const delays = spinLayout([2, 2, 2]).map((s) => s.delay)
    expect(new Set(delays).size).toBe(3)
  })

  it('keeps every hammer at the same number of hits per spin', () => {
    const hitsWith = (delay: number) => Math.floor((SPIN_DURATION - delay - 1e-9) / SPIN_HIT_COOLDOWN) + 1
    for (const n of [1, 2, 3, 4]) for (const { delay } of spinLayout(Array(n).fill(5))) expect(hitsWith(delay)).toBe(hitsWith(0))
  })

  it('treats spins that started at different times separately', () => {
    expect(spinLayout([1, 2])).toEqual([{ angle: 0, delay: 0 }, { angle: 0, delay: 0 }])
  })
})

describe('hammer in the balance model', () => {
  it('counts exactly the hits one spin lands on each enemy', () => {
    const perSpin = Math.floor((SPIN_DURATION - 1e-9) / SPIN_HIT_COOLDOWN) + 1
    expect(WEAPONS['great-hammer'].strikes).toBe(perSpin)
  })
})
