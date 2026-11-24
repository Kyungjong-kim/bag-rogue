import type { Point } from '../../battle/geometry'

/** Pixels per bolt segment and the farthest a kink strays sideways (no Phaser import, unit-tested). */
const SEGMENT = 16
const MAX_JITTER = 5
/** Smallest kink, as a share of MAX_JITTER, so the bolt never runs nearly straight. */
const MIN_KINK = 0.4

/**
 * A jagged lightning path from `a` to `b`: evenly spaced kinks thrown to alternating sides by
 * 40–100% of MAX_JITTER (`rand` in [0, 1)), so it reads as a sharp zigzag; ends pinned on the two points.
 */
export function boltPoints(a: Point, b: Point, rand: () => number): Point[] {
  const dx = b.x - a.x
  const dy = b.y - a.y
  const len = Math.hypot(dx, dy)
  const steps = Math.max(2, Math.round(len / SEGMENT))
  const nx = len > 0 ? -dy / len : 0
  const ny = len > 0 ? dx / len : 0
  const pts: Point[] = [{ x: a.x, y: a.y }]
  for (let i = 1; i < steps; i++) {
    // Uneven spacing (±30% of a segment, so kinks stay in order) keeps it from reading as a spring.
    const t = (i + (rand() - 0.5) * 0.6) / steps
    const side = i % 2 === 0 ? 1 : -1
    const off = side * (MIN_KINK + (1 - MIN_KINK) * rand()) * MAX_JITTER
    pts.push({ x: a.x + dx * t + nx * off, y: a.y + dy * t + ny * off })
  }
  pts.push({ x: b.x, y: b.y })
  return pts
}
