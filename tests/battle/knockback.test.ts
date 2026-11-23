import { describe, expect, it } from 'vitest'
import { BOSS_KNOCKBACK, KNOCKBACK_MAX, KNOCKBACK_SPEED, NO_KNOCK, addKnock, knockFrom, stepKnock } from '../../src/battle/knockback'

describe('knockback', () => {
  it('pushes away from the hit source, scaled by strength; bosses barely move', () => {
    expect(knockFrom({ x: 0, y: 0 }, { x: 10, y: 0 }, 1, false)).toEqual({ vx: KNOCKBACK_SPEED, vy: 0 })
    const k = knockFrom({ x: 0, y: 0 }, { x: 0, y: -5 }, 2, true)
    expect(k.vx).toBeCloseTo(0)
    expect(k.vy).toBeCloseTo(-KNOCKBACK_SPEED * 2 * BOSS_KNOCKBACK)
    expect(knockFrom({ x: 3, y: 3 }, { x: 3, y: 3 }, 1, false)).toEqual({ vx: 0, vy: KNOCKBACK_SPEED })
  })

  it('stacks pushes up to a cap', () => {
    const big = addKnock({ vx: 150, vy: 0 }, { vx: 150, vy: 0 })
    expect(Math.hypot(big.vx, big.vy)).toBeCloseTo(KNOCKBACK_MAX)
    expect(addKnock(NO_KNOCK, { vx: 10, vy: 5 })).toEqual({ vx: 10, vy: 5 })
  })

  it('moves a short distance and dies out', () => {
    let k = knockFrom({ x: 0, y: 0 }, { x: 1, y: 0 }, 1, false)
    let travelled = 0
    for (let i = 0; i < 60; i++) {
      const s = stepKnock(k, 1 / 60)
      travelled += s.dx
      k = s.knock
    }
    expect(k).toEqual(NO_KNOCK)
    expect(travelled).toBeGreaterThan(3)
    expect(travelled).toBeLessThan(10)
  })
})
