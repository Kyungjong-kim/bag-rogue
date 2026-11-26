import type { Point } from './geometry'

/** The battlefield has no edges: enemies spawn just outside the camera view and catch up if left behind. */

export interface ViewRect {
  x: number
  y: number
  width: number
  height: number
}

/** 0 left, 1 right, 2 top, 3 bottom of the view. */
export type Side = 0 | 1 | 2 | 3

/** An enemy farther than this × the view diagonal from the view centre is moved ahead of the player. */
export const RELOCATE_FACTOR = 1

/** A point `margin` outside one side of the view; `t` in [0, 1) runs along that side. */
export function pointOutside(view: ViewRect, side: Side, t: number, margin: number): Point {
  if (side === 0) return { x: view.x - margin, y: view.y + t * view.height }
  if (side === 1) return { x: view.x + view.width + margin, y: view.y + t * view.height }
  if (side === 2) return { x: view.x + t * view.width, y: view.y - margin }
  return { x: view.x + t * view.width, y: view.y + view.height + margin }
}

/** The view side the player is heading toward (dominant axis), or null when standing still. */
export function sideAhead(heading: Point): Side | null {
  if (Math.hypot(heading.x, heading.y) < 0.1) return null
  if (Math.abs(heading.x) >= Math.abs(heading.y)) return heading.x < 0 ? 0 : 1
  return heading.y < 0 ? 2 : 3
}

export function isFarFromView(p: Point, view: ViewRect, factor = RELOCATE_FACTOR): boolean {
  const cx = view.x + view.width / 2
  const cy = view.y + view.height / 2
  return Math.hypot(p.x - cx, p.y - cy) > factor * Math.hypot(view.width, view.height)
}

/** An off-screen marker arrow (chests, the stage gate) sits this far inside the view edge (world px). */
export const EDGE_ARROW_INSET = 8

/**
 * Where an off-screen target's arrow sits: the point where the line from the view centre to `target` leaves the view
 * shrunk by `inset`, and the arrow's angle. Null when the target is inside the view.
 */
export function edgeArrow(view: { x: number; y: number; width: number; height: number }, target: Point, inset = EDGE_ARROW_INSET): { x: number; y: number; angle: number } | null {
  if (target.x >= view.x && target.x <= view.x + view.width && target.y >= view.y && target.y <= view.y + view.height) return null
  const cx = view.x + view.width / 2
  const cy = view.y + view.height / 2
  const dx = target.x - cx
  const dy = target.y - cy
  const hw = view.width / 2 - inset
  const hh = view.height / 2 - inset
  const k = Math.min(dx !== 0 ? hw / Math.abs(dx) : Infinity, dy !== 0 ? hh / Math.abs(dy) : Infinity)
  return { x: cx + dx * k, y: cy + dy * k, angle: Math.atan2(dy, dx) }
}
