import { describe, expect, it } from 'vitest'
import { computeLoadout } from '../../src/core/bag/loadout'
import { effectiveDps, estimateWave, greedyStrategy, noSpendStrategy, simulateRun, singleTargetDps } from '../../src/core/balance'
import { ITEMS } from '../../src/core/data/items'
import { createMeta } from '../../src/core/meta'
import { availableItems } from '../../src/core/run'
import type { MetaState, StageId, WeaponId } from '../../src/core/types'
import { newRun } from './helpers'

const SEEDS = Array.from({ length: 50 }, (_, i) => i + 1)
const ALL_UNLOCKED: MetaState = {
  ...createMeta(),
  unlocked: ['hunter', 'crypt', 'lightning-orb', 'throwing-axe', 'fire-charm', 'lucky-pendant'],
}

function greedyRuns(stageId: StageId, meta: MetaState) {
  return SEEDS.map((seed) => simulateRun({ seed, characterId: 'squire', stageId, meta, strategy: greedyStrategy() }))
}

describe('balance model', () => {
  it('computes area and single-target DPS from the loadout', () => {
    const loadout = computeLoadout(newRun().bag, 'squire', createMeta().upgrades)
    expect(effectiveDps(loadout)).toBeCloseTo(14 * 2.5)
    expect(singleTargetDps(loadout)).toBeCloseTo(14)
  })

  it('makes later waves harder for the same loadout', () => {
    const loadout = computeLoadout(newRun().bag, 'squire', createMeta().upgrades)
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

  it('no single weapon build beats the average greedy build by more than 1.5x', () => {
    const greedy = greedyRuns('forest', ALL_UNLOCKED)
    const average = greedy.reduce((sum, r) => sum + r.finalDps, 0) / greedy.length
    const weapons = availableItems(ALL_UNLOCKED.unlocked).filter((id): id is WeaponId => ITEMS[id].kind === 'weapon')
    for (const id of weapons) {
      const mono = SEEDS.map((seed) =>
        simulateRun({ seed, characterId: 'squire', stageId: 'forest', meta: ALL_UNLOCKED, strategy: greedyStrategy((item) => item === id || item === 'bag-piece') }),
      )
      const monoAverage = mono.reduce((sum, r) => sum + r.finalDps, 0) / mono.length
      expect(monoAverage / average, id).toBeLessThanOrEqual(1.5)
    }
  })

  it('the crypt is harder: greedy bot wins 15-60% with everything unlocked', () => {
    const wins = greedyRuns('crypt', ALL_UNLOCKED).filter((r) => r.won).length
    expect(wins).toBeGreaterThanOrEqual(8)
    expect(wins).toBeLessThanOrEqual(30)
  })
})
