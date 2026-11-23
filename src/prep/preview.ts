import { areAdjacent, footprint, itemCells } from '../core/bag/grid'
import { ITEMS } from '../core/data/items'
import { applyRun } from '../core/run'
import type { Cell, OwnedItem, RejectReason, Rotation, RunState, Star } from '../core/types'

export interface DropPreview {
  kind: 'place' | 'merge' | 'expand' | 'reject'
  reason: RejectReason | null
  /** Cells to highlight: the footprint, or the merge target's cells. */
  cells: Cell[]
  /** Star after a merge. */
  star: Star | null
  /** Weapons an adjacent-effect accessory would touch at this spot. */
  links: string[]
}

export function findOwned(run: RunState, uid: string): OwnedItem | null {
  return run.staging.find((s) => s?.uid === uid) ?? run.bag.items.find((i) => i.uid === uid) ?? null
}

/** What dropping `uid` with its top-left at (x, y) would do, decided by running the real reducer. */
export function previewDrop(run: RunState, uid: string, x: number, y: number, rot: Rotation): DropPreview {
  const owned = findOwned(run, uid)
  if (!owned) return { kind: 'reject', reason: 'unknownItem', cells: [], star: null, links: [] }
  const cells = footprint(owned.itemId, x, y, rot)
  const { state, events } = applyRun(run, { type: 'place', uid, x, y, rot })
  for (const e of events) {
    if (e.type === 'rejected') return { kind: 'reject', reason: e.reason, cells, star: null, links: [] }
    if (e.type === 'merged') {
      const target = state.bag.items.find((i) => i.uid === e.uid)
      return { kind: 'merge', reason: null, cells: target ? itemCells(target) : cells, star: e.star, links: [] }
    }
    if (e.type === 'bagExpanded') return { kind: 'expand', reason: null, cells: e.cells, star: null, links: [] }
  }
  return { kind: 'place', reason: null, cells, star: null, links: linkedWeapons(state, uid) }
}

/** Uids of weapons adjacent to `uid` when it is an adjacent-effect accessory placed in `run`'s bag. */
export function linkedWeapons(run: RunState, uid: string): string[] {
  const item = run.bag.items.find((i) => i.uid === uid)
  if (!item) return []
  const def = ITEMS[item.itemId]
  if (def.kind !== 'accessory' || def.effect.scope !== 'adjacent') return []
  return run.bag.items.filter((o) => ITEMS[o.itemId].kind === 'weapon' && areAdjacent(item, o)).map((o) => o.uid)
}
