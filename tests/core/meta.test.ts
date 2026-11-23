import { describe, expect, it } from 'vitest'
import { UPGRADES } from '../../src/core/data/meta'
import { applyMeta, createMeta, starsFor, unlocksFor } from '../../src/core/meta'
import type { RunSummary } from '../../src/core/types'

const summary = (patch: Partial<RunSummary> = {}): RunSummary => ({
  stageId: 'forest', won: false, reached: 3, coinsEarned: 40, bestStar: 1, ...patch,
})

describe('run settlement', () => {
  it('pays one star per wave reached plus a clear bonus', () => {
    expect(starsFor(summary({ reached: 3 }))).toBe(3)
    expect(starsFor(summary({ reached: 6, won: true }))).toBe(16)
  })

  it('unlocks by the documented conditions', () => {
    expect(unlocksFor(summary())).toEqual([])
    expect(unlocksFor(summary({ won: true, reached: 6 }))).toEqual(['hunter', 'crypt', 'lightning-orb'])
    expect(unlocksFor(summary({ reached: 5, coinsEarned: 100, bestStar: 3 }))).toEqual(['lightning-orb', 'throwing-axe', 'fire-charm'])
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
    const prev = { ...createMeta(), stars: 20 }
    const before = structuredClone(prev)
    const result = applyMeta(prev, { type: 'buyUpgrade', key: 'maxHp' })
    expect(result.events.some((e) => e.type === 'rejected')).toBe(false)
    expect(prev).toEqual(before)
    const finished = applyMeta(prev, { type: 'runFinished', summary: summary({ won: true, reached: 6 }) })
    expect(finished.state).not.toBe(prev)
    expect(prev).toEqual(before)
  })

  it('returns the same prev object when rejected', () => {
    const prev = createMeta()
    const result = applyMeta(prev, { type: 'buyUpgrade', key: 'maxHp' })
    expect(result.state).toBe(prev)
    expect(result.events).toEqual([{ type: 'rejected', reason: 'notEnoughStars' }])
  })
})

describe('upgrades', () => {
  it('costs 5, 10, 15... stars and stops at level 5', () => {
    let state = { ...createMeta(), stars: 100 }
    for (let level = 0; level < 5; level++) {
      const result = applyMeta(state, { type: 'buyUpgrade', key: 'maxHp' })
      expect(result.events).toContainEqual({ type: 'upgraded', key: 'maxHp', level: level + 1 })
      expect(result.state.stars).toBe(state.stars - UPGRADES.maxHp.cost(level))
      state = result.state
    }
    expect(state.stars).toBe(100 - 75)
    expect(applyMeta(state, { type: 'buyUpgrade', key: 'maxHp' }).events).toEqual([{ type: 'rejected', reason: 'maxLevel' }])
  })

  it('rejects when stars are short', () => {
    expect(applyMeta({ ...createMeta(), stars: 4 }, { type: 'buyUpgrade', key: 'moveSpeed' }).events).toEqual([
      { type: 'rejected', reason: 'notEnoughStars' },
    ])
  })

  it('marks tutorial hints as seen', () => {
    expect(applyMeta(createMeta(), { type: 'tutorialSeen', key: 'firstPrep' }).state.tutorial.firstPrep).toBe(true)
  })
})
