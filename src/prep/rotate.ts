import type { Cell, Rotation, RunState } from '../core/types'
import { fitsInBag, isInBag } from '../core/bag/grid'
import { previewDrop } from './preview'

/** Where a rotated bag item goes: in place or nudged nearby, else back to staging (rotated), else nowhere. */
export type RotateResult = { kind: 'place'; x: number; y: number; rot: Rotation } | { kind: 'staging'; rot: Rotation } | { kind: 'none' }

/** Nudges tried after the item's own spot, nearest first (like a block puzzle's wall kicks), up to 2 cells. */
export const ROTATE_KICKS: readonly Cell[] = (() => {
  const kicks: Cell[] = []
  for (let y = -2; y <= 2; y++) for (let x = -2; x <= 2; x++) if (Math.abs(x) + Math.abs(y) <= 2) kicks.push({ x, y })
  return kicks.sort((a, b) => Math.abs(a.x) + Math.abs(a.y) - (Math.abs(b.x) + Math.abs(b.y)))
})()

export const nextRotation = (rot: Rotation): Rotation => ((rot + 1) % 4) as Rotation

/**
 * Rotating an item that sits on the board: keep its spot if the turned shape fits, otherwise the nearest spot
 * where it fits on its own (never a merge, which would be a surprise), otherwise send it to staging.
 */
export function rotateInBag(run: RunState, uid: string): RotateResult {
  const item = run.bag.items.find((i) => i.uid === uid)
  if (!item) return { kind: 'none' }
  const rot = nextRotation(item.rot)
  // An item parked in the workspace may turn anywhere on the board; an item in the bag stays in the bag.
  const parked = !isInBag(run.bag, item)
  for (const k of ROTATE_KICKS) {
    const x = item.x + k.x
    const y = item.y + k.y
    if ((parked || fitsInBag(run.bag, item.itemId, x, y, rot)) && previewDrop(run, uid, x, y, rot).kind === 'place') return { kind: 'place', x, y, rot }
  }
  return run.staging.some((s) => s === null) ? { kind: 'staging', rot } : { kind: 'none' }
}
