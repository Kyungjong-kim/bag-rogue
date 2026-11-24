import type { Point } from './geometry'

/** Giant frog mud spit (engine-free): a glob flies to a locked spot and leaves a boss-sized mud pool. */
export const SPIT_FLIGHT = 0.35
/** Highest the glob rises above the straight line between mouth and target (px). */
export const SPIT_LIFT = 24
/** Pool ellipse half-axes (px): about the boss's size. */
export const SPIT_POOL = { rx: 30, ry: 15 } as const
export const SPIT_POOL_LIFE = 8
/** A pool fades out over its last second. */
export const SPIT_POOL_FADE = 1
export const SPIT_POOL_MAX = 3
/** Damage relative to the boss's contact damage, if the player stands in the pool when it lands. */
export const SPIT_DAMAGE = 0.6

export interface MudPool {
  x: number
  y: number
  rx: number
  ry: number
  /** Seconds since it landed. */
  age: number
}

/** Glob position at flight progress t (0..1): straight line plus a parabolic lift peaking at t = 0.5. */
export function spitArc(from: Point, to: Point, t: number): Point {
  const k = Math.min(1, Math.max(0, t))
  return { x: from.x + (to.x - from.x) * k, y: from.y + (to.y - from.y) * k - SPIT_LIFT * 4 * k * (1 - k) }
}

/** A new pool at `at`; keeps the newest SPIT_POOL_MAX (oldest out first). */
export function addPool(pools: readonly MudPool[], at: Point): MudPool[] {
  return [...pools, { x: at.x, y: at.y, ...SPIT_POOL, age: 0 }].slice(-SPIT_POOL_MAX)
}

/** Ages the pools and drops the expired ones. */
export function tickPools(pools: readonly MudPool[], dt: number): MudPool[] {
  return pools.map((p) => ({ ...p, age: p.age + dt })).filter((p) => p.age < SPIT_POOL_LIFE)
}

/** 1 while the pool lasts, then a linear fade over the last SPIT_POOL_FADE seconds. */
export function poolAlpha(pool: Pick<MudPool, 'age'>): number {
  return Math.min(1, Math.max(0, (SPIT_POOL_LIFE - pool.age) / SPIT_POOL_FADE))
}
