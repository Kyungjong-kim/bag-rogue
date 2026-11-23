import { describe, expect, it } from 'vitest'
import { PLAYER_IFRAMES } from '../../src/battle/constants'
import { createPlayerState, hurt, isDead, mitigated, tickPlayer } from '../../src/battle/player'
import { applyBurn, tickBurn, tickCooldown } from '../../src/battle/status'

const loadout = { maxHp: 100, armor: 3, regen: 1, moveSpeed: 80, magnetRadius: 40, coinBonus: 0, bossDamagePct: 0, lastStand: false }

describe('player state', () => {
  it('applies armor with a minimum of 1', () => {
    expect(mitigated(10, 3)).toBe(7)
    expect(mitigated(2, 3)).toBe(1)
  })

  it('takes one hit per i-frame window', () => {
    const p = createPlayerState(loadout)
    expect(hurt(p, 10)).toBe(7)
    expect(hurt(p, 10)).toBe(0)
    tickPlayer(p, PLAYER_IFRAMES)
    expect(hurt(p, 10)).toBe(7)
    expect(p.hp).toBeCloseTo(86.5) // 100 - 7 - 7 + regen 1/s × 0.5 s
  })

  it('regenerates up to max HP and dies at 0', () => {
    const p = createPlayerState(loadout)
    p.hp = 99.5
    tickPlayer(p, 2)
    expect(p.hp).toBe(100)
    p.hp = 5
    hurt(p, 50)
    expect(isDead(p)).toBe(true)
    tickPlayer(p, 10)
    expect(p.hp).toBe(0)
  })
})

describe('status effects', () => {
  it('burns for its duration and refreshes instead of stacking', () => {
    let burn = applyBurn(null, 3, 3)
    const first = tickBurn(burn, 1)
    expect(first.damage).toBeCloseTo(3)
    burn = applyBurn(first.burn, 3, 3)
    expect(burn).toEqual({ dps: 3, remaining: 3 })
    const end = tickBurn({ dps: 3, remaining: 0.5 }, 1)
    expect(end).toEqual({ damage: 1.5, burn: null })
  })

  it('fires on cooldown, including several times for a long frame', () => {
    const t = { left: 0 }
    expect(tickCooldown(t, 1, 0.016)).toBe(1)
    expect(tickCooldown(t, 1, 0.5)).toBe(0)
    expect(tickCooldown(t, 1, 2.6)).toBe(3)
  })

  it('"한 번 버티기" turns the first lethal hit into 1 HP, once', () => {
    const p = createPlayerState({ ...loadout, lastStand: true })
    p.hp = 5
    hurt(p, 20)
    expect(p).toMatchObject({ hp: 1, lastStand: false, lastStandUsed: true })
    tickPlayer(p, PLAYER_IFRAMES)
    hurt(p, 20)
    expect(isDead(p)).toBe(true)
  })
})
