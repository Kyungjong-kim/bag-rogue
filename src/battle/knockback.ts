import type { Point } from './geometry'

/** Knockback (engine-free): a hit pushes an enemy away from the hit source with a velocity that decays fast. */

/** Push speed (world px/s) for a strength-1 hit. */
export const KNOCKBACK_SPEED = 90
/** Exponential decay rate (1/s): most of the push is spent within ~0.15 s. */
export const KNOCKBACK_DECAY = 14
/** Speed cap so a burst of hits cannot fling an enemy away. */
export const KNOCKBACK_MAX = 180
/** Bosses only get a nudge. */
export const BOSS_KNOCKBACK = 0.15

export interface Knock {
  vx: number
  vy: number
}

export const NO_KNOCK: Knock = { vx: 0, vy: 0 }

/** The push a hit from `from` gives an enemy at `to`; a hit from the exact same spot pushes straight down. */
export function knockFrom(from: Point, to: Point, strength: number, boss: boolean): Knock {
  const dx = to.x - from.x
  const dy = to.y - from.y
  const d = Math.hypot(dx, dy)
  const speed = KNOCKBACK_SPEED * strength * (boss ? BOSS_KNOCKBACK : 1)
  return d === 0 ? { vx: 0, vy: speed } : { vx: (dx / d) * speed, vy: (dy / d) * speed }
}

export function addKnock(a: Knock, b: Knock): Knock {
  const vx = a.vx + b.vx
  const vy = a.vy + b.vy
  const s = Math.hypot(vx, vy)
  return s > KNOCKBACK_MAX ? { vx: (vx / s) * KNOCKBACK_MAX, vy: (vy / s) * KNOCKBACK_MAX } : { vx, vy }
}

/** Moves by the current push for `dt` seconds and decays it; returns the displacement and the next push. */
export function stepKnock(k: Knock, dt: number): { dx: number; dy: number; knock: Knock } {
  if (k.vx === 0 && k.vy === 0) return { dx: 0, dy: 0, knock: k }
  const f = Math.exp(-KNOCKBACK_DECAY * dt)
  const next = { vx: k.vx * f, vy: k.vy * f }
  const done = Math.hypot(next.vx, next.vy) < 2
  return { dx: k.vx * dt, dy: k.vy * dt, knock: done ? NO_KNOCK : next }
}
