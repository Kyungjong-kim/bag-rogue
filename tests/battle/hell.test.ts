import { describe, expect, it } from 'vitest'
import { CHORT_CHARGE, NO_CHARGE, applyPlayerBurn, stepCharge, stepPlayerBurn, type ChargeState } from '../../src/battle/hell'

const run = (state: ChargeState, seconds: number, toPlayer: { x: number; y: number }, legs: number) => {
  let s = state
  const modes: ChargeState['mode'][] = []
  for (let t = 0; t < seconds; t += 0.05) {
    s = stepCharge(s, 0.05, toPlayer, legs).state
    if (modes[modes.length - 1] !== s.mode) modes.push(s.mode)
  }
  return { s, modes }
}

describe('chort charge', () => {
  it('walks while the player is out of range', () => {
    expect(stepCharge(NO_CHARGE, 0.1, { x: CHORT_CHARGE.range + 1, y: 0 }, 1).state.mode).toBe('walk')
  })

  it('warns with the lane locked toward the player, rushes, cools down, then walks again', () => {
    const start = stepCharge(NO_CHARGE, 0.05, { x: 0, y: 50 }, 1)
    expect(start.warned).toBe(true)
    expect(start.state.dir).toEqual({ x: 0, y: 1 })
    const { modes } = run(start.state, 3, { x: 0, y: 50 }, 1)
    expect(modes).toEqual(['warn', 'rush', 'cool', 'walk', 'warn'])
  })

  it('the brute charges twice with a re-aim between', () => {
    const start = stepCharge(NO_CHARGE, 0.05, { x: 50, y: 0 }, 2).state
    const { modes } = run(start, CHORT_CHARGE.warn + CHORT_CHARGE.rush * 2 + CHORT_CHARGE.reaim + 0.3, { x: 50, y: 0 }, 2)
    expect(modes.slice(0, 5)).toEqual(['warn', 'rush', 'warn', 'rush', 'cool'])
  })
})

describe('player burn', () => {
  it('ticks once a second for its duration, then goes out', () => {
    let burn: ReturnType<typeof applyPlayerBurn> | null = applyPlayerBurn(null, 3, 3)
    let total = 0
    for (let i = 0; i < 40; i++) {
      const r = stepPlayerBurn(burn, 0.1)
      total += r.damage
      burn = r.burn
    }
    expect(total).toBe(9)
    expect(burn).toBeNull()
  })

  it('refreshes instead of stacking, keeping the stronger damage', () => {
    const b = applyPlayerBurn(applyPlayerBurn(null, 3, 3), 4, 2)
    expect(b.dps).toBe(4)
    expect(b.left).toBe(3)
  })
})
