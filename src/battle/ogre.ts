import type { DangerZone } from './autopilot'
import type { Point } from './geometry'
import type { RoundObstacle } from './obstacles'

/** Ogre boss skills (fortress spec §3), engine-free geometry and schedules; timings live in `BOSS_TIMING`. */

// ---------------------------------------------------------------- quake

/** Outer radius of each quake band, inner → outer (band i spans QUAKE_BANDS[i-1]..QUAKE_BANDS[i]). */
export const QUAKE_BANDS = [32, 64, 96] as const
/** The bands are ground ellipses: vertical radius = horizontal × this (like the slam area). */
export const QUAKE_SQUASH = 0.5
/** Seconds between two bands detonating (the innermost goes off when the quake fires). */
export const QUAKE_GAP = 0.3
/** Damage of a detonating band relative to the boss's contact damage. */
export const QUAKE_DAMAGE = 1.0

/** The band (0 = innermost) the ground point `p` lies in, for a quake centred at `center`; null outside all bands. */
export function quakeBandAt(center: Point, p: Point): number | null {
  const d = Math.hypot(p.x - center.x, (p.y - center.y) / QUAKE_SQUASH)
  const i = QUAKE_BANDS.findIndex((r) => d <= r)
  return i < 0 ? null : i
}

/** How many bands have detonated `t` seconds after the quake fired (0 before it fires, all once the last is due). */
export function quakeSchedule(t: number): number {
  if (t < 0) return 0
  return Math.min(QUAKE_BANDS.length, Math.floor(t / QUAKE_GAP + 1e-9) + 1)
}

/** Inner and outer radius of band `i`. */
export function quakeBand(i: number): { inner: number; outer: number } {
  return { inner: i > 0 ? (QUAKE_BANDS[i - 1] ?? 0) : 0, outer: QUAKE_BANDS[i] ?? 0 }
}

/** Danger circles (for the dev bot) covering the bands from `from` outward: circles along each band's middle ellipse. */
export function quakeZones(center: Point, from: number, playerRadius: number): DangerZone[] {
  const zones: DangerZone[] = []
  for (let i = from; i < QUAKE_BANDS.length; i++) {
    const { inner, outer } = quakeBand(i)
    const half = (outer - inner) / 2
    const mid = inner + half
    if (mid <= half) {
      zones.push({ x: center.x, y: center.y, r: outer + playerRadius })
      continue
    }
    const steps = Math.max(6, Math.ceil((2 * Math.PI * mid) / half))
    for (let k = 0; k < steps; k++) {
      const a = (k / steps) * Math.PI * 2
      zones.push({ x: center.x + Math.cos(a) * mid, y: center.y + Math.sin(a) * mid * QUAKE_SQUASH, r: half * QUAKE_SQUASH + playerRadius })
    }
  }
  return zones
}

// ---------------------------------------------------------------- hammer swing

/** Hammer swing: the circle around the ogre it sweeps. */
export const HAMMER_SWING_RADIUS = 80
/** Damage relative to the boss's contact damage. */
export const HAMMER_SWING_DAMAGE = 1.3
/** Knockback strength on the player (`knockFrom`: × KNOCKBACK_SPEED px/s, decaying). */
export const HAMMER_SWING_KNOCK = 5
/** After release: the swing frame, then the follow-through frame, each held this long (they fill the 0.4 s recovery). */
export const HAMMER_SWING_HOLD = 0.2

/** Does a target circle (centre `p`, radius `targetRadius`) touch the swing circle around `center`? */
export function hammerSwingHits(center: Point, p: Point, targetRadius: number): boolean {
  return Math.hypot(p.x - center.x, p.y - center.y) <= HAMMER_SWING_RADIUS + targetRadius
}

// ---------------------------------------------------------------- boulder

/** Landing circle of the thrown boulder (locked on the player when the warning starts). */
export const BOULDER_RADIUS = 36
/** Damage on landing relative to the boss's contact damage. */
export const BOULDER_DAMAGE = 1.0
/** The boulder stays this long as an obstacle, with this collider radius. */
export const BOULDER_LIFE = 6
export const BOULDER_COLLIDER = 12
/** Seconds the boulder flies from the ogre's hands to its landing circle after the warning (the circle stays drawn). */
export const BOULDER_FLIGHT = 0.3

export function boulderHits(at: Point, p: Point, targetRadius: number): boolean {
  return Math.hypot(p.x - at.x, p.y - at.y) <= BOULDER_RADIUS + targetRadius
}

/** A landed boulder: a round obstacle that runs out after BOULDER_LIFE s. */
export interface Boulder {
  x: number
  y: number
  left: number
}

export const landBoulder = (at: Point): Boulder => ({ x: at.x, y: at.y, left: BOULDER_LIFE })

/** Ages the boulders and drops the expired ones. */
export function tickBoulders(boulders: readonly Boulder[], dt: number): Boulder[] {
  return boulders.map((b) => ({ ...b, left: b.left - dt })).filter((b) => b.left > 0)
}

/** Boulders within `range` of a point, as obstacles. */
export function bouldersNear(boulders: readonly Boulder[], x: number, y: number, range: number): RoundObstacle[] {
  return boulders
    .filter((b) => Math.hypot(b.x - x, b.y - y) <= range + BOULDER_COLLIDER)
    .map((b) => ({ x: b.x, y: b.y, r: BOULDER_COLLIDER }))
}
