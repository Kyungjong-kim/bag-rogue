import { describe, expect, it } from 'vitest'
import { coinDrop, crossedThresholds, enemyStats } from '../../src/battle/enemies'
import { stageDef } from '../../src/core/data/stages'

describe('enemyStats', () => {
  it('scales HP by wave and stage', () => {
    expect(enemyStats('forest', { kind: 'wave', index: 1 }, 'goblin').maxHp).toBe(14)
    expect(enemyStats('forest', { kind: 'wave', index: 3 }, 'goblin').maxHp).toBe(21)
    expect(enemyStats('dungeon', { kind: 'wave', index: 1 }, 'skeleton').maxHp).toBe(27)
  })

  it('uses boss HP for the boss and the minion multiplier for its minions', () => {
    const boss = enemyStats('forest', { kind: 'boss' }, 'giant-slime')
    expect(boss).toMatchObject({ maxHp: stageDef('forest').boss.hp, boss: true })
    expect(enemyStats('forest', { kind: 'boss' }, 'goblin')).toMatchObject({ maxHp: 28, boss: false })
  })

  it('marks elites (always drop coins) but not bosses or common enemies', () => {
    expect(enemyStats('forest', { kind: 'wave', index: 4 }, 'orc').elite).toBe(true)
    expect(enemyStats('forest', { kind: 'wave', index: 1 }, 'goblin').elite).toBe(false)
    expect(enemyStats('forest', { kind: 'boss' }, 'giant-slime').elite).toBe(false)
  })

  it('rejects enemies from another stage', () => {
    expect(() => enemyStats('forest', { kind: 'wave', index: 1 }, 'skeleton')).toThrow()
  })

  it('drops coins by chance and amount', () => {
    expect(coinDrop({ coinChance: 0.3, coinAmount: 1 }, 0.29)).toBe(1)
    expect(coinDrop({ coinChance: 0.3, coinAmount: 1 }, 0.3)).toBe(0)
    expect(coinDrop({ coinChance: 1, coinAmount: 5 }, 0.99)).toBe(5)
  })

  it('counts crossed HP thresholds once each', () => {
    expect(crossedThresholds(1, 0.6, [0.5, 0.25])).toBe(0)
    expect(crossedThresholds(0.6, 0.5, [0.5, 0.25])).toBe(1)
    expect(crossedThresholds(0.6, 0.1, [0.5, 0.25])).toBe(2)
    expect(crossedThresholds(0.5, 0.4, [0.5, 0.25])).toBe(0)
  })
})
