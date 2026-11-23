import { describe, expect, it } from 'vitest'
import { createMeta } from '../../src/core/meta'
import { applyRun, createRun } from '../../src/core/run'
import type { RunState } from '../../src/core/types'
import { firstAccessoryBought, showFirstPrepHint } from '../../src/prep/hints'

const prepRun = (): RunState => {
  const run = createRun({ seed: 7, characterId: 'squire', stageId: 'forest', meta: createMeta() })
  return { ...applyRun(run, { type: 'waveEnded', coins: 0, alive: true }).state, coins: 60, shop: { offers: ['dagger', 'whetstone', 'great-hammer', 'bag-piece'], rerolls: 0 } }
}

describe('first-run hints', () => {
  it('points at the bag while a bought item waits in staging, until seen', () => {
    const meta = createMeta()
    const run = prepRun()
    expect(showFirstPrepHint(run, meta)).toBe(false)
    const bought = applyRun(run, { type: 'buy', slot: 0 }).state
    expect(showFirstPrepHint(bought, meta)).toBe(true)
    expect(showFirstPrepHint(bought, { ...meta, tutorial: { firstPrep: true, firstAccessory: false } })).toBe(false)
  })

  it('fires the accessory bubble on the first accessory bought, once', () => {
    const meta = createMeta()
    const run = prepRun()
    expect(firstAccessoryBought(applyRun(run, { type: 'buy', slot: 0 }).events, meta)).toBe(false)
    const events = applyRun(run, { type: 'buy', slot: 1 }).events
    expect(firstAccessoryBought(events, meta)).toBe(true)
    expect(firstAccessoryBought(events, { ...meta, tutorial: { firstPrep: false, firstAccessory: true } })).toBe(false)
  })
})
