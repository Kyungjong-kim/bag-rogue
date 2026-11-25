import type { Point } from './geometry'

/**
 * A round obstacle in world px. With `ry` set it is an axis-aligned ellipse: `r` is then the horizontal radius and
 * `ry` the vertical one (pools); without it, a circle (props).
 */
export interface Circle {
  x: number
  y: number
  r: number
  ry?: number
}

const PASSES = 3

/**
 * Moves a circle (centre `p`, radius `r`) out of every obstacle it overlaps and returns the new centre.
 * The obstacle is grown by `r` on both axes and the centre pushed radially (in the grown shape's own scale) onto its
 * edge: for a circle that is the contact normal, so a head-on step turns into a slide; a few passes settle a spot
 * squeezed between two obstacles.
 */
export function pushOut(p: Point, r: number, colliders: readonly Circle[]): Point {
  let x = p.x
  let y = p.y
  for (let pass = 0; pass < PASSES; pass++) {
    let moved = false
    for (const c of colliders) {
      const rx = c.r + r
      const ry = (c.ry ?? c.r) + r
      const dx = x - c.x
      const dy = y - c.y
      const d2 = (dx / rx) ** 2 + (dy / ry) ** 2
      if (d2 >= 1) continue
      moved = true
      if (d2 < 1e-12) {
        x = c.x + rx
        continue
      }
      // onto the edge, a hair outside so rounding never leaves the centre just inside
      const d = Math.sqrt(d2) / (1 + 1e-9)
      x = c.x + dx / d
      y = c.y + dy / d
    }
    if (!moved) break
  }
  return { x, y }
}

/** Is a circle (centre `p`, radius `r`) touching any obstacle? */
export function blockedBy(p: Point, r: number, colliders: readonly Circle[]): boolean {
  return colliders.some((c) => ((p.x - c.x) / (c.r + r)) ** 2 + ((p.y - c.y) / ((c.ry ?? c.r) + r)) ** 2 < 1)
}
