import { describe, expect, it } from 'vitest'
import { WEAPONS } from '../../src/core/data/items'
import { createMeta } from '../../src/core/meta'
import { createRun } from '../../src/core/run'
import { loadoutSummary, summaryChanges } from '../../src/prep/summary'

describe('loadoutSummary', () => {
  it('summarises the starting squire', () => {
    const run = createRun({ seed: 1, characterId: 'squire', stageId: 'forest', meta: createMeta() })
    const lw = WEAPONS.longsword
    expect(loadoutSummary(run, createMeta().upgrades)).toEqual({ dps: Math.round((lw.damage / lw.cooldown) * lw.hits), armor: 0, maxHp: 100, regen: 0 })
  })

  it('lists only the numbers that changed, signed', () => {
    const before = { dps: 36, armor: 0, maxHp: 100, regen: 0 }
    expect(summaryChanges(before, before)).toEqual([])
    expect(summaryChanges(before, { dps: 48, armor: 0, maxHp: 100, regen: 0.5 })).toEqual([
      { label: '피해/초 +12', better: true },
      { label: '회복 +0.5', better: true },
    ])
    expect(summaryChanges(before, { dps: 30, armor: 2, maxHp: 100, regen: 0 })).toEqual([
      { label: '피해/초 -6', better: false },
      { label: '방어 +2', better: true },
    ])
  })
})
