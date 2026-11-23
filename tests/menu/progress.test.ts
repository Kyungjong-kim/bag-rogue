import { describe, expect, it } from 'vitest'
import { createMeta } from '../../src/core/meta'
import { growthView, perkTiers, unlockRows } from '../../src/menu/progress'

describe('growth view', () => {
  it('shows the next gain, its cost and the totals so far', () => {
    const view = growthView({ ...createMeta(), level: 5, gold: 50 })
    expect(view).toMatchObject({ level: 5, max: 40, cap: 10, needsBreakthrough: false, nextCost: 69, canLevel: false, nextGain: '최대 체력 +4' })
    expect(view.totals).toEqual(['공격력 +4%', '최대 체력 +4', '공격속도 +1.5%', '방어 +0.5'])
  })

  it('asks for a breakthrough at the cap', () => {
    expect(growthView({ ...createMeta(), level: 10, gold: 9999 })).toMatchObject({ needsBreakthrough: true, nextCost: null, canLevel: false })
  })
})

describe('perk tiers', () => {
  it('lists the three tiers with level needs, cost and what can be bought', () => {
    const tiers = perkTiers({ ...createMeta(), level: 10, stars: 20, perks: ['startCoins'] })
    expect(tiers.map((t) => [t.tier, t.requiredLevel, t.cost, t.reached, t.opened])).toEqual([
      [1, 10, 15, true, true],
      [2, 20, 30, false, false],
      [3, 30, 50, false, false],
    ])
    expect(tiers[0]?.perks.map((p) => [p.id, p.owned, p.canBuy, p.blocked])).toEqual([
      ['startWeapon', false, true, null],
      ['stagingSlot', false, true, null],
      ['startCoins', true, false, null],
    ])
    expect(tiers[1]?.perks[0]?.blocked).toBe('level')
    expect(perkTiers({ ...createMeta(), level: 10, stars: 3 })[0]?.perks[0]?.blocked).toBe('stars')
  })
})

describe('unlock rows', () => {
  it('lists every unlock with its condition', () => {
    const rows = unlockRows({ ...createMeta(), unlocked: ['lightning-orb'] })
    expect(rows).toHaveLength(6)
    expect(rows.filter((r) => r.unlocked).map((r) => r.id)).toEqual(['lightning-orb'])
  })
})
