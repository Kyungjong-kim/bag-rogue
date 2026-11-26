import { describe, expect, it } from 'vitest'
import { DRAFT_STAGES, STAGE_INFO, isAvailable, stageDef } from '../../src/core/data/stages'
import { applyMeta, createMeta } from '../../src/core/meta'
import { availableOrder, lockHint, unlockedStages } from '../../src/core/unlocks'
import { gateFor } from '../../src/battle/gate'

describe('hell opened (2026-11-26)', () => {
  it('is playable content after the dungeon; the abyss is still to come', () => {
    expect(isAvailable('hell')).toBe(true)
    expect(Object.keys(DRAFT_STAGES)).toEqual([])
    expect(availableOrder().slice(-2)).toEqual(['dungeon', 'hell'])
    expect(stageDef('hell').boss.enemyId).toBe('big-demon')
    expect(STAGE_INFO.hell.bossName).toBe('대악마')
    expect(lockHint('hell')).toBe('던전 클리어 시 열림')
    expect(lockHint('abyss')).toBe('준비 중')
  })

  it('unlocks when the dungeon is cleared, with a stage-unlocked event', () => {
    const before = { ...createMeta(), best: { forest: 7, swamp: 7, camp: 7, fortress: 7, dungeon: 6 }, stages: ['forest', 'swamp', 'camp', 'fortress', 'dungeon'] as const }
    const meta = { ...before, stages: [...before.stages] }
    expect(unlockedStages(meta)).not.toContain('hell')
    const { state, events } = applyMeta(meta, { type: 'runFinished', summary: { stageId: 'dungeon', won: true, reached: 6, coinsEarned: 0, bestStar: 1, gold: 0 } })
    expect(state.stages).toContain('hell')
    expect(events).toContainEqual({ type: 'stageUnlocked', id: 'hell' })
  })

  it('opens for a save that cleared the dungeon before hell existed, without a format change', () => {
    // the open list is derived from `best`; `stages` only remembers what was ever open, so nothing re-locks
    const old = { ...createMeta(), best: { forest: 7, swamp: 7, camp: 7, fortress: 7, dungeon: 7 }, stages: ['forest', 'swamp', 'camp', 'fortress', 'dungeon'] as ('forest' | 'swamp' | 'camp' | 'fortress' | 'dungeon')[] }
    expect(unlockedStages(old)).toEqual(['forest', 'swamp', 'camp', 'fortress', 'dungeon', 'hell'])
  })

  it('leaves the dungeon through the hole and hell through the rift', () => {
    expect(gateFor('dungeon')).toMatchObject({ kind: 'hole', next: 'hell' })
    expect(gateFor('hell')).toMatchObject({ kind: 'rift', next: 'abyss' })
  })
})
