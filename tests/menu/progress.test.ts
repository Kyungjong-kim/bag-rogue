import { describe, expect, it } from 'vitest'
import { createMeta } from '../../src/core/meta'
import { unlockRows, upgradeRows } from '../../src/menu/progress'

describe('progress rows', () => {
  it('shows level, effect, next cost and whether it can be bought', () => {
    const meta = { ...createMeta(), stars: 12, upgrades: { maxHp: 2, startCoins: 5, moveSpeed: 0 } }
    expect(upgradeRows(meta)).toEqual([
      { key: 'maxHp', name: '최대 체력', level: 2, max: 5, effect: '+10', nextCost: 15, canBuy: false },
      { key: 'startCoins', name: '시작 코인', level: 5, max: 5, effect: '+10', nextCost: null, canBuy: false },
      { key: 'moveSpeed', name: '이동속도', level: 0, max: 5, effect: '+0%', nextCost: 5, canBuy: true },
    ])
  })

  it('lists every unlock with its condition', () => {
    const rows = unlockRows({ ...createMeta(), unlocked: ['lightning-orb'] })
    expect(rows).toHaveLength(6)
    expect(rows.find((r) => r.id === 'lightning-orb')).toEqual({ id: 'lightning-orb', name: '번개 오브', condition: '웨이브 5 도달', unlocked: true })
    expect(rows.filter((r) => r.unlocked)).toHaveLength(1)
  })
})
