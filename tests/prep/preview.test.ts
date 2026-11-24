import { describe, expect, it } from 'vitest'
import { createMeta } from '../../src/core/meta'
import { applyRun, createRun } from '../../src/core/run'
import type { ItemId, RunState } from '../../src/core/types'
import { canSwap, linkedWeapons, previewDrop } from '../../src/prep/preview'
import { atOrigin } from '../core/helpers'

/** Squire run in prep 1 (longsword i1 at 0,0 vertical) with the given items bought into staging. */
function prepWith(...items: ItemId[]): RunState {
  let run = atOrigin(createRun({ seed: 1, characterId: 'squire', stageId: 'forest', meta: createMeta() }))
  run = applyRun(run, { type: 'waveEnded', coins: 0, alive: true }).state
  run = { ...run, coins: 999, shop: { offers: [...items, ...Array(4).fill(null)].slice(0, 4), rerolls: 0 } }
  items.forEach((_, slot) => (run = applyRun(run, { type: 'buy', slot }).state))
  return run
}
const staged = (run: RunState, i: number): string => run.staging[i]?.uid ?? ''

describe('previewDrop', () => {
  it('previews a normal placement with its footprint', () => {
    const run = prepWith('great-hammer')
    expect(previewDrop(run, staged(run, 0), 1, 0, 1)).toMatchObject({ kind: 'place', cells: [{ x: 1, y: 0 }, { x: 2, y: 0 }, { x: 3, y: 0 }] })
  })

  it('previews a swap onto a same-shaped bag item, highlighting its cells', () => {
    const run = prepWith('bow', 'dagger')
    expect(previewDrop(run, staged(run, 0), 0, 0, 0)).toMatchObject({ kind: 'swap', cells: [{ x: 0, y: 0 }, { x: 0, y: 1 }] })
    expect(canSwap(run, 'i1', staged(run, 0), 0)).toBe(true)
    expect(canSwap(run, 'i1', staged(run, 1), 0)).toBe(false)
  })

  it('previews rejections with the reducer reason', () => {
    const run = prepWith('great-hammer')
    expect(previewDrop(run, staged(run, 0), 0, 0, 0)).toMatchObject({ kind: 'reject', reason: 'blocked' })
    expect(previewDrop(run, staged(run, 0), 3, 1, 0)).toMatchObject({ kind: 'place', outside: true })
    expect(previewDrop(run, staged(run, 0), 5, 3, 0)).toMatchObject({ kind: 'reject', reason: 'outOfBoard' })
    expect(previewDrop(run, 'nope', 0, 0, 0)).toMatchObject({ kind: 'reject', reason: 'unknownItem' })
  })

  it('previews a merge with the resulting star and the target cells', () => {
    const run = prepWith('longsword')
    expect(previewDrop(run, staged(run, 0), 0, 1, 0)).toMatchObject({ kind: 'merge', star: 2, cells: [{ x: 0, y: 0 }, { x: 0, y: 1 }] })
  })

  it('previews a bag expansion', () => {
    const run = prepWith('bag-piece')
    expect(previewDrop(run, staged(run, 0), 4, 0, 0)).toMatchObject({ kind: 'expand', cells: [{ x: 4, y: 0 }, { x: 4, y: 1 }] })
  })

  it('lists weapons an adjacent accessory would boost', () => {
    const run = prepWith('whetstone', 'life-ring')
    expect(previewDrop(run, staged(run, 0), 1, 1, 0).links).toEqual(['i1'])
    expect(previewDrop(run, staged(run, 0), 2, 2, 0).links).toEqual([])
    expect(previewDrop(run, staged(run, 1), 1, 0, 0).links).toEqual([])
  })

  it('does not change the run it previews', () => {
    const run = prepWith('dagger')
    const before = structuredClone(run)
    previewDrop(run, staged(run, 0), 1, 0, 0)
    expect(run).toEqual(before)
  })
})

describe('linkedWeapons', () => {
  it('is empty for items not in the bag', () => {
    const run = prepWith('whetstone')
    expect(linkedWeapons(run, staged(run, 0))).toEqual([])
  })
})
