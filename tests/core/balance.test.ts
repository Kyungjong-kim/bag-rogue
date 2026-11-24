import { describe, expect, it } from 'vitest'
import { computeLoadout } from '../../src/core/bag/loadout'
import { effectiveDps, estimateWave, greedyStrategy, monoWeaponStrategy, noSpendStrategy, simulateRun, singleTargetDps } from '../../src/core/balance'
import { ITEMS, WEAPONS } from '../../src/core/data/items'
import { createMeta } from '../../src/core/meta'
import { availableItems } from '../../src/core/run'
import type { MetaState, StageId, WeaponId } from '../../src/core/types'
import { newRun } from './helpers'

const SEEDS = Array.from({ length: 50 }, (_, i) => i + 1)
const ALL_UNLOCKED: MetaState = {
  ...createMeta(),
  unlocked: ['hunter', 'swamp', 'crypt', 'lightning-orb', 'throwing-axe', 'fire-charm', 'lucky-pendant'],
}

function greedyRuns(stageId: StageId, meta: MetaState) {
  return SEEDS.map((seed) => simulateRun({ seed, characterId: 'squire', stageId, meta, strategy: greedyStrategy() }))
}

describe('balance model', () => {
  it('computes area and single-target DPS from the loadout', () => {
    const loadout = computeLoadout(newRun().bag, 'squire', newRun().mods)
    const sword = WEAPONS.longsword
    expect(effectiveDps(loadout)).toBeCloseTo((sword.damage / sword.cooldown) * sword.hits)
    expect(singleTargetDps(loadout)).toBeCloseTo(sword.damage / sword.cooldown)
  })

  it('makes later waves harder for the same loadout', () => {
    const loadout = computeLoadout(newRun().bag, 'squire', newRun().mods)
    const taken = [1, 2, 3].map((wave) => estimateWave('forest', wave, loadout).damageTaken)
    expect(taken[0]).toBeLessThan(taken[1] ?? 0)
    expect(taken[1]).toBeLessThan(taken[2] ?? 0)
  })
})

describe('balance targets (spec 2.12)', () => {
  it('greedy bot clears the forest in 60-90% of runs on a fresh profile', () => {
    const wins = greedyRuns('forest', createMeta()).filter((r) => r.won).length
    expect(wins).toBeGreaterThanOrEqual(30)
    expect(wins).toBeLessThanOrEqual(45)
  })

  it('a bot that never shops dies on wave 3 or 4', () => {
    for (const seed of SEEDS.slice(0, 5)) {
      const result = simulateRun({ seed, characterId: 'squire', stageId: 'forest', meta: createMeta(), strategy: noSpendStrategy })
      expect(result.won).toBe(false)
      expect([3, 4]).toContain(result.reached)
    }
  })

  it(
    'no single weapon build is below 0.5x or above 1.5x of the greedy average (forest, swamp and crypt)',
    () => {
      for (const stageId of ['forest', 'swamp', 'crypt'] as const) {
        const greedy = greedyRuns(stageId, ALL_UNLOCKED)
        const average = greedy.reduce((sum, r) => sum + r.finalDps, 0) / greedy.length
        const weapons = availableItems(ALL_UNLOCKED.unlocked).filter((id): id is WeaponId => ITEMS[id].kind === 'weapon')
        for (const id of weapons) {
          const mono = SEEDS.map((seed) =>
            simulateRun({ seed, characterId: 'squire', stageId, meta: ALL_UNLOCKED, strategy: monoWeaponStrategy(id) }),
          )
          const ratio = mono.reduce((sum, r) => sum + r.finalDps, 0) / mono.length / average
          expect(ratio, `${stageId}/${id}`).toBeGreaterThanOrEqual(0.5)
          expect(ratio, `${stageId}/${id}`).toBeLessThanOrEqual(1.5)
        }
      }
    },
    120_000,
  )

  it('the swamp sits between: greedy wins fewer runs than the forest and more than the crypt', () => {
    const wins = (stageId: StageId) => greedyRuns(stageId, ALL_UNLOCKED).filter((r) => r.won).length
    const forest = wins('forest')
    const swamp = wins('swamp')
    const crypt = wins('crypt')
    expect(swamp).toBeLessThan(forest)
    expect(swamp).toBeGreaterThan(crypt)
    expect(swamp).toBeGreaterThanOrEqual(25) // ~60–70% of 50 seeds is the target; 25 is the floor
  }, 120_000)

  it('growth never hurts: crypt wins rise with the growth level and perks (design §8)', () => {
    const wins = (level: number, perks: MetaState['perks']) => greedyRuns('crypt', { ...ALL_UNLOCKED, level, perks }).filter((r) => r.won).length
    const base = wins(0, [])
    const mid = wins(10, ['startCoins'])
    const high = wins(20, ['startCoins', 'bossDamage'])
    expect(mid).toBeGreaterThanOrEqual(base)
    expect(high).toBeGreaterThanOrEqual(mid)
    expect(high).toBeGreaterThan(base)
  })

  it('the crypt is harder: greedy bot wins 15-60% with everything unlocked', () => {
    const wins = greedyRuns('crypt', ALL_UNLOCKED).filter((r) => r.won).length
    expect(wins).toBeGreaterThanOrEqual(8)
    expect(wins).toBeLessThanOrEqual(30)
  })
})
