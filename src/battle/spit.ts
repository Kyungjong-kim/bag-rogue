import type { Point } from './geometry'
import { inPuddle } from './puddles'

/** Giant frog poison spit (engine-free): a glob flies to a locked spot and leaves a boss-sized poison pool (damage over time, no slow). */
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
/** Standing in a poison pool: one tick every POISON_TICK seconds, each hurting boss damage × POISON_TICK_DAMAGE. */
export const POISON_TICK = 0.5
export const POISON_TICK_DAMAGE = 0.2

export interface PoisonPool {
  x: number
  y: number
  rx: number
  ry: number
  /** Seconds since it landed. */
  age: number
  /** Damage per poison tick (the spitting boss's damage × POISON_TICK_DAMAGE, fixed at landing). */
  tickDamage: number
}

/** Glob position at flight progress t (0..1): straight line plus a parabolic lift peaking at t = 0.5. */
export function spitArc(from: Point, to: Point, t: number): Point {
  const k = Math.min(1, Math.max(0, t))
  return { x: from.x + (to.x - from.x) * k, y: from.y + (to.y - from.y) * k - SPIT_LIFT * 4 * k * (1 - k) }
}

/** A new pool at `at`; keeps the newest SPIT_POOL_MAX (oldest out first). */
export function addPool(pools: readonly PoisonPool[], at: Point, tickDamage = 0): PoisonPool[] {
  return [...pools, { x: at.x, y: at.y, ...SPIT_POOL, age: 0, tickDamage }].slice(-SPIT_POOL_MAX)
}

/** Ages the pools and drops the expired ones. */
export function tickPools(pools: readonly PoisonPool[], dt: number): PoisonPool[] {
  return pools.map((p) => ({ ...p, age: p.age + dt })).filter((p) => p.age < SPIT_POOL_LIFE)
}

/** 1 while the pool lasts, then a linear fade over the last SPIT_POOL_FADE seconds. */
export function poolAlpha(pool: Pick<PoisonPool, 'age'>): number {
  return Math.min(1, Math.max(0, (SPIT_POOL_LIFE - pool.age) / SPIT_POOL_FADE))
}

/** Per-tick damage of the strongest pool the point is in (overlapping pools count once), or 0 outside all pools. */
export function poisonDamageAt(p: Point, pools: readonly PoisonPool[]): number {
  return pools.reduce((best, pool) => (inPuddle(p, [pool]) ? Math.max(best, pool.tickDamage) : best), 0)
}

/** Poison tick timer: leaving the pool resets it; the first tick comes POISON_TICK s after entering; a big dt yields several ticks. */
export function stepPoison(timer: number, dt: number, inside: boolean): { timer: number; ticks: number } {
  if (!inside) return { timer: 0, ticks: 0 }
  const total = timer + dt
  const ticks = Math.floor(total / POISON_TICK + 1e-9)
  return { timer: Math.max(0, total - ticks * POISON_TICK), ticks }
}
