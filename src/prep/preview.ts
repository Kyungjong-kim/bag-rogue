import { areAdjacent, fitsInBag, footprint, isInBag, itemCells } from '../core/bag/grid'
import { ITEMS } from '../core/data/items'
import { applyRun } from '../core/run'
import type { Cell, OwnedItem, RejectReason, Rotation, RunState, Star } from '../core/types'

export interface DropPreview {
  kind: 'place' | 'merge' | 'swap' | 'expand' | 'reject'
  reason: RejectReason | null
  /** Cells to highlight: the footprint, or the merge / swap target's cells. */
  cells: Cell[]
  /** Star after a merge. */
  star: Star | null
  /** Weapons an adjacent-effect accessory would touch at this spot. */
  links: string[]
  /** A place in the workspace outside the bag: allowed, but it must move into the bag before the next wave. */
  outside: boolean
}

/** A staged or placed item, or a bag piece attached in this prep (as an owned ★1 piece). */
export function findOwned(run: RunState, uid: string): OwnedItem | null {
  const piece = run.pieces.find((p) => p.uid === uid)
  if (piece) return { uid, itemId: piece.itemId, star: 1, paid: piece.paid }
  return run.staging.find((s) => s?.uid === uid) ?? run.bag.items.find((i) => i.uid === uid) ?? null
}

/** What dropping `uid` with its top-left at (x, y) would do, decided by running the real reducer. */
export function previewDrop(run: RunState, uid: string, x: number, y: number, rot: Rotation): DropPreview {
  const owned = findOwned(run, uid)
  if (!owned) return { kind: 'reject', reason: 'unknownItem', cells: [], star: null, links: [], outside: false }
  const cells = footprint(owned.itemId, x, y, rot)
  const { state, events } = applyRun(run, { type: 'place', uid, x, y, rot })
  for (const e of events) {
    if (e.type === 'rejected') return { kind: 'reject', reason: e.reason, cells, star: null, links: [], outside: false }
    if (e.type === 'merged') {
      const target = state.bag.items.find((i) => i.uid === e.uid)
      return { kind: 'merge', reason: null, cells: target ? itemCells(target) : cells, star: e.star, links: [], outside: false }
    }
    if (e.type === 'bagExpanded') return { kind: 'expand', reason: null, cells: e.cells, star: null, links: [], outside: false }
    if (e.type === 'swapped') {
      const target = run.bag.items.find((i) => i.uid === e.targetUid)
      return { kind: 'swap', reason: null, cells: target ? itemCells(target) : cells, star: null, links: [], outside: false }
    }
  }
  return { kind: 'place', reason: null, cells, star: null, links: linkedWeapons(state, uid), outside: !fitsInBag(run.bag, owned.itemId, x, y, rot) }
}

/** Uids of weapons adjacent to `uid` when it is an adjacent-effect accessory placed in `run`'s bag. */
export function linkedWeapons(run: RunState, uid: string): string[] {
  const item = run.bag.items.find((i) => i.uid === uid)
  if (!item) return []
  const def = ITEMS[item.itemId]
  if (def.kind !== 'accessory' || def.effect.scope !== 'adjacent') return []
  if (!isInBag(run.bag, item)) return []
  return run.bag.items.filter((o) => ITEMS[o.itemId].kind === 'weapon' && isInBag(run.bag, o) && areAdjacent(item, o)).map((o) => o.uid)
}

/** True when the swap command would trade the places of `uid` and `targetUid`. */
export function canSwap(run: RunState, uid: string, targetUid: string, rot: Rotation): boolean {
  return applyRun(run, { type: 'swap', uid, targetUid, rot }).events.some((e) => e.type === 'swapped')
}
