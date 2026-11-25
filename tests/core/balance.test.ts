import { describe, expect, it } from 'vitest'
import { computeLoadout } from '../../src/core/bag/loadout'
import { effectiveDps, estimateWave, greedyStrategy, monoWeaponStrategy, noSpendStrategy, simulateRun, singleTargetDps, type Strategy } from '../../src/core/balance'
import { ITEMS, WEAPONS } from '../../src/core/data/items'
import { createMeta } from '../../src/core/meta'
import { availableItems } from '../../src/core/run'
import type { MetaState, StageId, WeaponId } from '../../src/core/types'
import { newRun } from './helpers'

const SEEDS = Array.from({ length: 50 }, (_, i) => i + 1)
const ALL_UNLOCKED: MetaState = {
  ...createMeta(),
  unlocked: ['hunter', 'lightning-orb', 'throwing-axe', 'fire-charm', 'lucky-pendant'],
}

// Yield to the event loop after each run so vitest's worker RPC is not starved by long synchronous loops.
const tick = () => new Promise<void>((resolve) => setImmediate(resolve))

async function seededRuns(stageId: StageId, meta: MetaState, strategy: () => Strategy) {
  const results = []
  for (const seed of SEEDS) {
    results.push(simulateRun({ seed, characterId: 'squire', stageId, meta, strategy: strategy() }))
    await tick()
  }
  return results
}

const greedyRuns = (stageId: StageId, meta: MetaState) => seededRuns(stageId, meta, greedyStrategy)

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
  it('greedy bot clears the forest in 60-90% of runs on a fresh profile', async () => {
    const wins = (await greedyRuns('forest', createMeta())).filter((r) => r.won).length
    expect(wins).toBeGreaterThanOrEqual(30)
    expect(wins).toBeLessThanOrEqual(45)
  }, 60_000)

  it('a bot that never shops dies on wave 3 or 4', () => {
    for (const seed of SEEDS.slice(0, 5)) {
      const result = simulateRun({ seed, characterId: 'squire', stageId: 'forest', meta: createMeta(), strategy: noSpendStrategy })
      expect(result.won).toBe(false)
      expect([3, 4]).toContain(result.reached)
    }
  })

  it.each(['forest', 'swamp', 'dungeon'] as const)(
    'no single weapon build is below 0.5x or above 1.5x of the greedy average (%s)',
    async (stageId) => {
      const greedy = await greedyRuns(stageId, ALL_UNLOCKED)
      const average = greedy.reduce((sum, r) => sum + r.finalDps, 0) / greedy.length
      const weapons = availableItems(ALL_UNLOCKED.unlocked).filter((id): id is WeaponId => ITEMS[id].kind === 'weapon')
      for (const id of weapons) {
        const mono = await seededRuns(stageId, ALL_UNLOCKED, () => monoWeaponStrategy(id))
        const ratio = mono.reduce((sum, r) => sum + r.finalDps, 0) / mono.length / average
        expect(ratio, `${stageId}/${id}`).toBeGreaterThanOrEqual(0.5)
        expect(ratio, `${stageId}/${id}`).toBeLessThanOrEqual(1.5)
      }
    },
    120_000,
  )

  it('the swamp sits between: greedy wins fewer runs than the forest and more than the dungeon', async () => {
    const wins = async (stageId: StageId) => (await greedyRuns(stageId, ALL_UNLOCKED)).filter((r) => r.won).length
    const forest = await wins('forest')
    const swamp = await wins('swamp')
    const dungeon = await wins('dungeon')
    expect(swamp).toBeLessThan(forest)
    expect(swamp).toBeGreaterThan(dungeon)
    // design §5: the swamp's model clear rate is ~60–70% of 50 seeds
    expect(swamp).toBeGreaterThanOrEqual(30)
    expect(swamp).toBeLessThanOrEqual(35)
  }, 120_000)

  it('growth never hurts: dungeon wins rise with the growth level and perks (design §8)', async () => {
    const wins = async (level: number, perks: MetaState['perks']) => (await greedyRuns('dungeon', { ...ALL_UNLOCKED, level, perks })).filter((r) => r.won).length
    const base = await wins(0, [])
    const mid = await wins(10, ['startCoins'])
    const high = await wins(20, ['startCoins', 'bossDamage'])
    expect(mid).toBeGreaterThanOrEqual(base)
    expect(high).toBeGreaterThanOrEqual(mid)
    expect(high).toBeGreaterThan(base)
  }, 60_000)

  it('the dungeon is harder: greedy bot wins 15-60% with everything unlocked', async () => {
    const wins = (await greedyRuns('dungeon', ALL_UNLOCKED)).filter((r) => r.won).length
    expect(wins).toBeGreaterThanOrEqual(8)
    expect(wins).toBeLessThanOrEqual(30)
  }, 60_000)
})
