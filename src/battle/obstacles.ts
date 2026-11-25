import type { Point } from './geometry'

/** A round obstacle in world px. */
export interface Circle {
  x: number
  y: number
  r: number
}

const PASSES = 3

/**
 * Moves a circle (centre `p`, radius `r`) out of every obstacle it overlaps and returns the new centre.
 * Pushing along the contact normal turns a head-on step into a slide along the obstacle; a few passes settle
 * a spot squeezed between two obstacles.
 */
export function pushOut(p: Point, r: number, colliders: readonly Circle[]): Point {
  let x = p.x
  let y = p.y
  for (let pass = 0; pass < PASSES; pass++) {
    let moved = false
    for (const c of colliders) {
      const dx = x - c.x
      const dy = y - c.y
      const min = r + c.r
      const d2 = dx * dx + dy * dy
      if (d2 >= min * min) continue
      moved = true
      if (d2 < 1e-9) {
        x = c.x + min
        continue
      }
      const d = Math.sqrt(d2)
      x = c.x + (dx / d) * min
      y = c.y + (dy / d) * min
    }
    if (!moved) break
  }
  return { x, y }
}

/** Is a circle (centre `p`, radius `r`) touching any obstacle? */
export function blockedBy(p: Point, r: number, colliders: readonly Circle[]): boolean {
  return colliders.some((c) => (p.x - c.x) ** 2 + (p.y - c.y) ** 2 < (r + c.r) ** 2)
}
