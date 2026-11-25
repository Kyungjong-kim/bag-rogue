import { PLAYER_FOOT_OFFSET } from './constants'

export interface Point {
  x: number
  y: number
}

/** The player's feet (sprite bottom-centre) for a player position (sprite centre): what ground hazards test. */
export function footPoint(p: Point): Point {
  return { x: p.x, y: p.y + PLAYER_FOOT_OFFSET }
}

export function dist2(a: Point, b: Point): number {
  const dx = a.x - b.x
  const dy = a.y - b.y
  return dx * dx + dy * dy
}

/** Index of the closest point within `range` of `origin`, or -1. */
export function nearestIndex(origin: Point, points: readonly Point[], range: number): number {
  let best = -1
  let bestD = range * range
  points.forEach((p, i) => {
    const d = dist2(origin, p)
    if (d <= bestD) {
      best = i
      bestD = d
    }
  })
  return best
}

/** Indices of points within `radius` of `center`. */
export function withinRadius(center: Point, points: readonly Point[], radius: number): number[] {
  const r2 = radius * radius
  const out: number[] = []
  points.forEach((p, i) => {
    if (dist2(center, p) <= r2) out.push(i)
  })
  return out
}

/** Smallest absolute difference between two angles, in [0, PI]. */
export function angleDiff(a: number, b: number): number {
  const d = Math.abs(((a - b) % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI)
  return d > Math.PI ? 2 * Math.PI - d : d
}

/** Indices of points inside a circular sector (cone) facing `angle`. */
export function inCone(origin: Point, angle: number, halfAngle: number, range: number, points: readonly Point[]): number[] {
  const r2 = range * range
  const out: number[] = []
  points.forEach((p, i) => {
    const d = dist2(origin, p)
    if (d > r2) return
    if (d === 0 || angleDiff(Math.atan2(p.y - origin.y, p.x - origin.x), angle) <= halfAngle) out.push(i)
  })
  return out
}

/** Indices of points inside a rectangle starting at `origin`, `length` long along `angle`, `halfWidth` to each side. */
export function inLine(origin: Point, angle: number, length: number, halfWidth: number, points: readonly Point[]): number[] {
  const ux = Math.cos(angle)
  const uy = Math.sin(angle)
  const out: number[] = []
  points.forEach((p, i) => {
    const dx = p.x - origin.x
    const dy = p.y - origin.y
    const along = dx * ux + dy * uy
    const across = Math.abs(-dx * uy + dy * ux)
    if (along >= 0 && along <= length && across <= halfWidth) out.push(i)
  })
  return out
}

/**
 * Chain lightning: start at the point nearest `origin` within `range`, then repeatedly hop to the
 * nearest not-yet-hit point within `hopRange` of the last one. Returns indices in hit order.
 */
export function chainTargets(origin: Point, points: readonly Point[], range: number, hopRange: number, maxTargets: number): number[] {
  const first = nearestIndex(origin, points, range)
  if (first < 0) return []
  const hit = [first]
  const used = new Set(hit)
  while (hit.length < maxTargets) {
    const last = points[hit[hit.length - 1] ?? first]
    if (!last) break
    let next = -1
    let bestD = hopRange * hopRange
    points.forEach((p, i) => {
      if (used.has(i)) return
      const d = dist2(last, p)
      if (d <= bestD) {
        next = i
        bestD = d
      }
    })
    if (next < 0) break
    hit.push(next)
    used.add(next)
  }
  return hit
}

/** Evenly spaced angles for a radial volley, starting at `offset`. */
export function radialAngles(count: number, offset = 0): number[] {
  return Array.from({ length: count }, (_, i) => offset + (i * 2 * Math.PI) / count)
}

/** Moves `from` toward `to` by at most `step`; returns the new point. */
export function stepToward(from: Point, to: Point, step: number): Point {
  const dx = to.x - from.x
  const dy = to.y - from.y
  const d = Math.hypot(dx, dy)
  if (d <= step || d === 0) return { x: to.x, y: to.y }
  return { x: from.x + (dx / d) * step, y: from.y + (dy / d) * step }
}

export function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v))
}
