import type { Point } from './geometry'

/**
 * A round obstacle in world px. With `ry` set it is an axis-aligned ellipse: `r` is then the horizontal radius and
 * `ry` the vertical one (pools, tents); without it, a circle (rocks, trunks).
 */
export interface RoundObstacle {
  kind?: undefined
  x: number
  y: number
  r: number
  ry?: number
}

/** A boxy obstacle in world px: an axis-aligned rectangle `hw` either side of `x` and `hh` either side of `y` (fences, racks). */
export interface RectObstacle {
  kind: 'rect'
  x: number
  y: number
  hw: number
  hh: number
}

/** An obstacle's footprint: round things are circles or ellipses, straight and boxy things rectangles. */
export type Obstacle = RoundObstacle | RectObstacle

/** Half-width and half-height of an obstacle's bounding box. */
export function obstacleExtent(c: Obstacle): { hx: number; hy: number } {
  return c.kind === 'rect' ? { hx: c.hw, hy: c.hh } : { hx: c.r, hy: c.ry ?? c.r }
}

const PASSES = 3
/** Pushed a hair past the edge, so rounding never leaves the centre just inside. */
const OUT = 1 + 1e-9

/**
 * Moves a circle (centre `p`, radius `r`) out of every obstacle it overlaps and returns the new centre; a few passes
 * settle a spot squeezed between two obstacles.
 *
 * - Round: the obstacle is grown by `r` on both axes and the centre pushed radially (in the grown shape's own scale)
 *   onto its edge: for a circle that is the contact normal, so a head-on step turns into a slide round it.
 * - Rect: the circle against the box's closest point. Off a face the push is straight out of that face, so walking
 *   square into a fence stops dead and only the step's part along the face survives; off a corner it is radial from
 *   the corner point (a sharp corner). A centre already inside leaves through the nearest face.
 */
export function pushOut(p: Point, r: number, colliders: readonly Obstacle[]): Point {
  let x = p.x
  let y = p.y
  for (let pass = 0; pass < PASSES; pass++) {
    let moved = false
    for (const c of colliders) {
      const dx = x - c.x
      const dy = y - c.y
      if (c.kind === 'rect') {
        const qx = Math.min(Math.max(dx, -c.hw), c.hw)
        const qy = Math.min(Math.max(dy, -c.hh), c.hh)
        const ex = dx - qx
        const ey = dy - qy
        const d2 = ex * ex + ey * ey
        if (d2 >= r * r) continue
        moved = true
        if (d2 > 1e-12) {
          const k = (r / Math.sqrt(d2)) * OUT
          x = c.x + qx + ex * k
          y = c.y + qy + ey * k
        } else if (c.hw - Math.abs(dx) < c.hh - Math.abs(dy)) {
          x = c.x + (dx < 0 ? -1 : 1) * (c.hw + r * OUT)
        } else {
          y = c.y + (dy < 0 ? -1 : 1) * (c.hh + r * OUT)
        }
        continue
      }
      const rx = c.r + r
      const ry = (c.ry ?? c.r) + r
      const d2 = (dx / rx) ** 2 + (dy / ry) ** 2
      if (d2 >= 1) continue
      moved = true
      if (d2 < 1e-12) {
        x = c.x + rx
        continue
      }
      const d = Math.sqrt(d2) / OUT
      x = c.x + dx / d
      y = c.y + dy / d
    }
    if (!moved) break
  }
  return { x, y }
}

/** Is a circle (centre `p`, radius `r`) touching any obstacle? */
export function blockedBy(p: Point, r: number, colliders: readonly Obstacle[]): boolean {
  return colliders.some((c) => {
    if (c.kind !== 'rect') return ((p.x - c.x) / (c.r + r)) ** 2 + ((p.y - c.y) / ((c.ry ?? c.r) + r)) ** 2 < 1
    const ex = Math.max(0, Math.abs(p.x - c.x) - c.hw)
    const ey = Math.max(0, Math.abs(p.y - c.y) - c.hh)
    return ex * ex + ey * ey < r * r
  })
}
