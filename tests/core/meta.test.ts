import { describe, expect, it } from 'vitest'
import { GROWTH_MAX, PERK_COST, growthCap, growthCost } from '../../src/core/data/meta'
import { applyMeta, createMeta, starsFor, unlocksFor } from '../../src/core/meta'
import type { RunSummary } from '../../src/core/types'

const summary = (patch: Partial<RunSummary> = {}): RunSummary => ({
  stageId: 'forest', won: false, reached: 3, coinsEarned: 40, bestStar: 1, gold: 0, ...patch,
})

describe('run settlement', () => {
  it('pays one star per wave reached plus a clear bonus', () => {
    expect(starsFor(summary({ reached: 3 }))).toBe(3)
    expect(starsFor(summary({ reached: 6, won: true }))).toBe(16)
  })

  it('unlocks by the documented conditions', () => {
    expect(unlocksFor(summary())).toEqual([])
    expect(unlocksFor(summary({ won: true, reached: 6 }))).toEqual(['hunter', 'swamp', 'lightning-orb'])
    expect(unlocksFor(summary({ reached: 5, coinsEarned: 100, bestStar: 3 }))).toEqual(['lightning-orb', 'throwing-axe', 'fire-charm'])
    expect(unlocksFor(summary({ stageId: 'swamp', won: true, reached: 6 }))).toEqual(['crypt', 'lightning-orb'])
    expect(unlocksFor(summary({ stageId: 'crypt', won: true, reached: 6 }))).toEqual(['lightning-orb', 'lucky-pendant'])
  })

  it('records stars, best progress and new unlocks once', () => {
    const first = applyMeta(createMeta(), { type: 'runFinished', summary: summary({ won: true, reached: 6 }) })
    expect(first.state.stars).toBe(16)
    expect(first.state.best.forest).toBe(7)
    expect(first.events).toContainEqual({ type: 'unlocked', id: 'hunter' })
    const again = applyMeta(first.state, { type: 'runFinished', summary: summary({ reached: 2 }) })
    expect(again.state.best.forest).toBe(7)
    expect(again.events.some((e) => e.type === 'unlocked')).toBe(false)
  })
})

describe('immutability', () => {
  it('leaves prev untouched after a successful applyMeta', () => {
    const prev = { ...createMeta(), gold: 100 }
    const before = structuredClone(prev)
    const result = applyMeta(prev, { type: 'levelUp' })
    expect(result.events.some((e) => e.type === 'rejected')).toBe(false)
    expect(prev).toEqual(before)
    const finished = applyMeta(prev, { type: 'runFinished', summary: summary({ won: true, reached: 6 }) })
    expect(finished.state).not.toBe(prev)
    expect(prev).toEqual(before)
  })

  it('returns the same prev object when rejected', () => {
    const prev = createMeta()
    const result = applyMeta(prev, { type: 'levelUp' })
    expect(result.state).toBe(prev)
    expect(result.events).toEqual([{ type: 'rejected', reason: 'notEnoughGold' }])
  })
})

describe('growth levels', () => {
  it('spends gold for each level, with costs rising 18% per level', () => {
    expect([1, 2, 10, 20].map(growthCost)).toEqual([30, 35, 133, 696])
    let state = { ...createMeta(), gold: 1000 }
    for (let level = 1; level <= 3; level++) {
      const result = applyMeta(state, { type: 'levelUp' })
      expect(result.events).toEqual([{ type: 'goldChanged', delta: -growthCost(level) }, { type: 'leveledUp', level }])
      state = result.state
    }
    expect(state.gold).toBe(1000 - 30 - 35 - 42)
  })

  it('stops at each tier cap until a perk of that tier is bought, and at the maximum', () => {
    expect([growthCap([]), growthCap(['stagingSlot']), growthCap(['stagingSlot', 'bossDamage']), growthCap(['startCoins', 'freeReroll', 'sellRate'])]).toEqual([10, 20, 30, 40])
    expect(growthCap(['bossDamage'])).toBe(10) // tier 2 without tier 1 does not lift the first cap
    const capped = { ...createMeta(), gold: 1e6, level: 10 }
    expect(applyMeta(capped, { type: 'levelUp' }).events).toEqual([{ type: 'rejected', reason: 'levelCapped' }])
    expect(applyMeta({ ...capped, perks: ['startCoins'] }, { type: 'levelUp' }).state.level).toBe(11)
    const maxed = { ...capped, level: GROWTH_MAX, perks: ['startCoins' as const, 'bagCells' as const, 'lastStand' as const] }
    expect(applyMeta(maxed, { type: 'levelUp' }).events).toEqual([{ type: 'rejected', reason: 'maxLevel' }])
  })
})

describe('breakthrough perks', () => {
  it('needs the tier level, enough stars and is bought once', () => {
    const low = { ...createMeta(), stars: 100, level: 9 }
    expect(applyMeta(low, { type: 'buyPerk', id: 'stagingSlot' }).events).toEqual([{ type: 'rejected', reason: 'levelTooLow' }])
    const ready = { ...low, level: 10 }
    const bought = applyMeta(ready, { type: 'buyPerk', id: 'stagingSlot' })
    expect(bought.events).toEqual([{ type: 'starsChanged', delta: -PERK_COST[1] }, { type: 'perkBought', id: 'stagingSlot' }])
    expect(bought.state.perks).toEqual(['stagingSlot'])
    expect(applyMeta(bought.state, { type: 'buyPerk', id: 'stagingSlot' }).events).toEqual([{ type: 'rejected', reason: 'alreadyOwned' }])
    expect(applyMeta({ ...ready, stars: 14 }, { type: 'buyPerk', id: 'startCoins' }).events).toEqual([{ type: 'rejected', reason: 'notEnoughStars' }])
    expect(applyMeta({ ...ready, level: 20 }, { type: 'buyPerk', id: 'bossDamage' }).state.stars).toBe(100 - PERK_COST[2])
  })

  it('adds the settled gold of a finished run', () => {
    const r = applyMeta(createMeta(), { type: 'runFinished', summary: summary({ gold: 57 }) })
    expect(r.state.gold).toBe(57)
    expect(r.events).toContainEqual({ type: 'goldChanged', delta: 57 })
  })

  it('marks tutorial hints as seen', () => {
    expect(applyMeta(createMeta(), { type: 'tutorialSeen', key: 'firstPrep' }).state.tutorial.firstPrep).toBe(true)
  })
})
