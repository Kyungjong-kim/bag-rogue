import { describe, expect, it } from 'vitest'
import { BIG_DAMAGE, HIT_STOP, HIT_STOP_COOLDOWN, HUGE_DAMAGE, NO_HIT_STOP, damageTier, hitStopFor, requestHitStop, tickHitStop } from '../../src/battle/impact'

describe('impact', () => {
  it('sizes damage numbers in three tiers', () => {
    expect([damageTier(BIG_DAMAGE - 1), damageTier(BIG_DAMAGE), damageTier(HUGE_DAMAGE - 1), damageTier(HUGE_DAMAGE)]).toEqual([0, 1, 1, 2])
  })

  it('freezes only on elite kills, heavy boss hits and the boss kill', () => {
    const hit = { damage: 50, killed: true, boss: false, elite: false }
    expect(hitStopFor(hit)).toBe(0)
    expect(hitStopFor({ ...hit, elite: true })).toBe(HIT_STOP.eliteKill)
    expect(hitStopFor({ ...hit, elite: true, killed: false })).toBe(0)
    expect(hitStopFor({ damage: BIG_DAMAGE - 1, killed: false, boss: true, elite: false })).toBe(0)
    expect(hitStopFor({ damage: BIG_DAMAGE, killed: false, boss: true, elite: false })).toBe(HIT_STOP.bossHeavyHit)
    expect(hitStopFor({ damage: 1, killed: true, boss: true, elite: false })).toBe(HIT_STOP.bossKill)
  })

  it('respects the cooldown unless forced, and runs out in real time', () => {
    let s = requestHitStop(NO_HIT_STOP, 0.06, 10)
    expect(s).toEqual({ left: 0.06, readyAt: 10 + HIT_STOP_COOLDOWN })
    expect(requestHitStop(s, 0.07, 10.1)).toBe(s)
    expect(requestHitStop(s, 0.18, 10.1, true).left).toBe(0.18)
    expect(requestHitStop(s, 0, 20)).toBe(s)
    s = tickHitStop(s, 0.05)
    expect(s.left).toBeCloseTo(0.01)
    s = tickHitStop(s, 0.05)
    expect(s.left).toBe(0)
  })
})
