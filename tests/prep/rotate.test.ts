import { describe, expect, it } from 'vitest'
import { createMeta } from '../../src/core/meta'
import { applyRun, createRun } from '../../src/core/run'
import type { RunState } from '../../src/core/types'
import { ROTATE_KICKS, attachedPieceAt, pieceBlocked, rotateInBag, rotatePiece } from '../../src/prep/rotate'
import { atOrigin } from '../core/helpers'

/** Squire bag is 4×3 with the longsword (1×2) standing at (0,0). */
const prep = (): RunState => {
  const run = atOrigin(createRun({ seed: 7, characterId: 'squire', stageId: 'forest', meta: createMeta() }))
  return { ...applyRun(run, { type: 'waveEnded', coins: 0, alive: true }).state, coins: 60, shop: { offers: ['spear', 'dagger', 'great-hammer', 'bag-piece'], rerolls: 0 } }
}
const sword = (run: RunState) => run.bag.items.find((i) => i.itemId === 'longsword')

describe('rotateInBag', () => {
  it('tries the own spot first, then the nearest nudges', () => {
    expect(ROTATE_KICKS[0]).toEqual({ x: 0, y: 0 })
    expect(ROTATE_KICKS.slice(1, 5).every((k) => Math.abs(k.x) + Math.abs(k.y) === 1)).toBe(true)
  })

  it('rotates in place when the turned shape fits', () => {
    const run = prep()
    expect(rotateInBag(run, sword(run)?.uid ?? '')).toEqual({ kind: 'place', x: 0, y: 0, rot: 1 })
  })

  it('nudges the item when the turned shape would stick out of the bag', () => {
    let run = prep()
    const uid = sword(run)?.uid ?? ''
    run = applyRun(run, { type: 'place', uid, x: 3, y: 0, rot: 0 }).state // right edge column
    expect(sword(run)).toMatchObject({ x: 3, y: 0 })
    expect(rotateInBag(run, uid)).toEqual({ kind: 'place', x: 2, y: 0, rot: 1 })
  })

  it('turns an item parked in the workspace where it stands', () => {
    let run = prep()
    const uid = sword(run)?.uid ?? ''
    run = applyRun(run, { type: 'place', uid, x: 4, y: 0, rot: 0 }).state // outside the 4-wide bag
    expect(sword(run)).toMatchObject({ x: 4, y: 0 })
    expect(rotateInBag(run, uid)).toEqual({ kind: 'place', x: 4, y: 0, rot: 1 })
  })

  it('falls back to staging when no nearby spot fits, and gives up when staging is full', () => {
    let run = prep()
    // a 1×3 spear standing in the 3-tall bag cannot lie down once every other cell is taken
    run = applyRun(run, { type: 'buy', slot: 0 }).state
    const spear = run.staging.find((s) => s?.itemId === 'spear')?.uid ?? ''
    run = applyRun(run, { type: 'place', uid: spear, x: 1, y: 0, rot: 0 }).state
    expect(run.bag.items.find((i) => i.uid === spear)).toMatchObject({ x: 1, y: 0 })
    // fill every other cell of the 4×3 bag with daggers
    const free = [[0, 2], [2, 0], [3, 0], [2, 1], [3, 1], [2, 2], [3, 2]]
    const daggers = free.map(([x, y], i) => ({ uid: `x${i}`, itemId: 'dagger' as const, star: 1 as const, paid: 0, x: x ?? 0, y: y ?? 0, rot: 0 as const }))
    run = { ...run, bag: { ...run.bag, items: [...run.bag.items, ...daggers] } }
    expect(rotateInBag(run, spear)).toEqual({ kind: 'staging', rot: 1 })
    const full = { ...run, staging: run.staging.map((s, i) => s ?? { uid: `s${i}`, itemId: 'dagger' as const, star: 1 as const, paid: 0 }) }
    expect(rotateInBag(full, spear)).toEqual({ kind: 'none' })
  })
})

describe('rotatePiece', () => {
  const withPiece = (): RunState => {
    const run = prep()
    const staged = { ...run, staging: [{ uid: 'p', itemId: 'bag-piece' as const, star: 1 as const, paid: 6 }, ...run.staging.slice(1)] }
    return applyRun(staged, { type: 'place', uid: 'p', x: 4, y: 0, rot: 0 }).state
  }

  it('finds the attached piece under a cell', () => {
    expect(attachedPieceAt(withPiece(), 4, 1)?.uid).toBe('p')
    expect(attachedPieceAt(withPiece(), 0, 0)).toBeNull()
  })

  it('turns an attached piece in place when the turned piece still touches the bag', () => {
    expect(rotatePiece(withPiece(), 'p')).toEqual({ kind: 'place', x: 4, y: 0, rot: 1 })
  })

  it('says why when the piece cannot be lifted', () => {
    const run = withPiece()
    const covered = { ...run, bag: { ...run.bag, items: [...run.bag.items, { uid: 'd', itemId: 'dagger' as const, star: 1 as const, paid: 6, x: 4, y: 0, rot: 0 as const }] } }
    expect(rotatePiece(covered, 'p')).toEqual({ kind: 'none', reason: 'pieceHoldsItems' })
  })

  it('stays put (never back to staging) when it fits neither in place nor one cell aside', () => {
    const run = prep()
    const staged = { ...run, staging: [{ uid: 'q', itemId: 'bag-piece-4' as const, star: 1 as const, paid: 12 }, ...run.staging.slice(1)] }
    const long = applyRun(staged, { type: 'place', uid: 'q', x: 4, y: 0, rot: 0 }).state
    expect(long.pieces).toHaveLength(1)
    expect(rotatePiece(long, 'q')).toEqual({ kind: 'none' })
  })

  it('knows when an item sits on the piece', () => {
    const run = withPiece()
    expect(pieceBlocked(run, run.pieces[0]!)).toBe(false)
    const covered = { ...run, bag: { ...run.bag, items: [...run.bag.items, { uid: 'd', itemId: 'dagger' as const, star: 1 as const, paid: 6, x: 4, y: 1, rot: 0 as const }] } }
    expect(pieceBlocked(covered, covered.pieces[0]!)).toBe(true)
  })
})
