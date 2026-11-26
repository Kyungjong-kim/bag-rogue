import type { AttachedPiece, Cell, RejectReason, Rotation, RunState } from '../core/types'
import { footprint } from '../core/bag/grid'
import { applyRun } from '../core/run'
import { fitsInBag, isInBag } from '../core/bag/grid'
import { previewDrop } from './preview'

/** Where a rotated bag item goes: in place or nudged nearby, else back to staging (rotated), else nowhere. */
export type RotateResult = { kind: 'place'; x: number; y: number; rot: Rotation } | { kind: 'staging'; rot: Rotation } | { kind: 'none'; reason?: RejectReason }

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

/** The bag piece attached in this prep that covers board cell (x, y), if any (it can still be turned or moved). */
export function attachedPieceAt(run: RunState, x: number, y: number): AttachedPiece | null {
  return run.pieces.find((p) => footprint(p.itemId, p.x, p.y, p.rot).some((c) => c.x === x && c.y === y)) ?? null
}

/**
 * Turning a bag piece attached in this prep, like a placed item: in place, else the nearest spot where the turned
 * piece attaches (the core's own move rule decides), else back to staging (turned); none with the core's reason when it
 * cannot be lifted at all (an item on it, or the bag would split).
 */
export function rotatePiece(run: RunState, uid: string): RotateResult {
  const piece = run.pieces.find((p) => p.uid === uid)
  if (!piece) return { kind: 'none' }
  const rot = nextRotation(piece.rot)
  let reason: RejectReason | undefined
  for (const k of ROTATE_KICKS) {
    const x = piece.x + k.x
    const y = piece.y + k.y
    const ev = applyRun(run, { type: 'place', uid, x, y, rot }).events
    if (ev.some((e) => e.type === 'bagExpanded')) return { kind: 'place', x, y, rot }
    const r = ev.find((e) => e.type === 'rejected')
    if (r?.type === 'rejected' && (r.reason === 'pieceHoldsItems' || r.reason === 'bagWouldSplit')) return { kind: 'none', reason: r.reason }
    if (r?.type === 'rejected') reason ??= r.reason
  }
  const back = applyRun(run, { type: 'unplace', uid }).events.find((e) => e.type === 'rejected')
  if (!back) return { kind: 'staging', rot }
  return { kind: 'none', reason: back.type === 'rejected' ? back.reason : reason }
}
