import { describe, expect, it } from 'vitest'
import { BURN_NUMBER_EVERY, NO_BURN_NUMBER, tickBurnNumber } from '../../src/battle/status'

/** Feeds `seconds` of burning at `dps` and returns the numbers that would pop. */
function shown(dps: number, seconds: number, dt = 1 / 60): number[] {
  let t = NO_BURN_NUMBER
  const out: number[] = []
  for (let i = 0; i < Math.round(seconds / dt); i++) {
    const r = tickBurnNumber(t, dps * dt, dt, true)
    t = r.ticker
    if (r.show !== null) out.push(r.show)
  }
  const end = tickBurnNumber(t, 0, 0, false)
  if (end.show !== null) out.push(end.show)
  return out
}

describe('burn numbers', () => {
  it('sums the burn into one number per interval', () => {
    const numbers = shown(3, 3)
    expect(numbers).toHaveLength(Math.round(3 / BURN_NUMBER_EVERY))
    for (const n of numbers) expect(n).toBeCloseTo(3 * BURN_NUMBER_EVERY, 1)
  })

  it('shows every bit of burn damage in total', () => {
    expect(shown(5.4, 2.3).reduce((a, b) => a + b, 0)).toBeCloseTo(5.4 * 2.3, 1)
  })

  it('flushes what is left when the burn ends', () => {
    const numbers = shown(3, BURN_NUMBER_EVERY * 1.5)
    expect(numbers).toHaveLength(2)
    expect(numbers[1]).toBeCloseTo(3 * BURN_NUMBER_EVERY * 0.5, 1)
  })

  it('stays quiet without a burn', () => {
    expect(tickBurnNumber(NO_BURN_NUMBER, 0, 0, false).show).toBeNull()
  })
})
