import type { Point } from './geometry'

/**
 * Hell gimmick rules (hell spec §1-§3), pure: the lava crack's burn, the fire vent's cycle (a ground fissure that
 * cracks, erupts and cools), the demon altar's imp clock. Placement: `hellField.ts`; battle wiring: `game/combat/hell.ts`.
 * The altar's HP and coins go through the shared structure rules (`STRUCTURE_HP.altar`, `STRUCTURE_COINS.altar`).
 */

/** FNV-1a of a key mixed with the seed, in [0, 1). */
function keyUnit(key: string, seed: number): number {
  let h = (0x811c9dc5 ^ seed) >>> 0
  for (let i = 0; i < key.length; i++) h = Math.imul(h ^ key.charCodeAt(i), 0x01000193) >>> 0
  return h / 4294967296
}

// ---------------------------------------------------------------- lava cracks (§1)

/** Feet within this distance of a crack's line burn: CRACK_BURN a second, lasting CRACK_BURN.duration s after stepping off. Enemies are not hurt. */
export const CRACK_HALF_WIDTH = 4
export const CRACK_BURN = { dps: 4, duration: 2 } as const

/** Are the feet on the crack (a polyline)? `halfWidth`: how far off the line still counts. */
export function onCrack(feet: Point, points: readonly Point[], halfWidth: number = CRACK_HALF_WIDTH): boolean {
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1]
    const b = points[i]
    if (!a || !b) continue
    const lx = b.x - a.x
    const ly = b.y - a.y
    const len2 = lx * lx + ly * ly
    const t = len2 > 0 ? Math.max(0, Math.min(1, ((feet.x - a.x) * lx + (feet.y - a.y) * ly) / len2)) : 0
    if (Math.hypot(feet.x - (a.x + lx * t), feet.y - (a.y + ly * t)) <= halfWidth) return true
  }
  return false
}

// ---------------------------------------------------------------- fire vents (§2)

/**
 * A vent's 5 s cycle (2026-11-26 user: a ground fissure, not a hole): idle (a healed scar), a 1.0 s warning in which the
 * fissure cracks open in 3 steps (light leaking, the spot shaking), a 0.6 s eruption (radius VENT_RADIUS: the player
 * and enemies inside take VENT_DAMAGE, fixed), then 0.5 s cooling back to the scar.
 */
export const VENT_EVERY = 5
export const VENT_WARN = 1.0
export const VENT_ERUPT = 0.6
export const VENT_COOL = 0.5
export const VENT_RADIUS = 22
export const VENT_DAMAGE = 12

export type VentPhase = 'idle' | 'crack1' | 'crack2' | 'crack3' | 'erupt' | 'cool'

/** The vent's phase `t` s into its cycle (any t; it wraps), and how far through that phase it is (0..1). */
export function fissureVent(t: number): { phase: VentPhase; k: number } {
  const c = ((t % VENT_EVERY) + VENT_EVERY) % VENT_EVERY
  const warnAt = VENT_EVERY - VENT_COOL - VENT_ERUPT - VENT_WARN
  if (c < warnAt) return { phase: 'idle', k: c / warnAt }
  if (c < warnAt + VENT_WARN) {
    const step = (c - warnAt) / (VENT_WARN / 3)
    const n = Math.min(2, Math.floor(step))
    return { phase: (['crack1', 'crack2', 'crack3'] as const)[n] ?? 'crack3', k: step - n }
  }
  const eruptAt = warnAt + VENT_WARN
  if (c < eruptAt + VENT_ERUPT) return { phase: 'erupt', k: (c - eruptAt) / VENT_ERUPT }
  return { phase: 'cool', k: (c - eruptAt - VENT_ERUPT) / VENT_COOL }
}

/** Seconds a vent's cycle is ahead of the round clock (from its key and the seed), so vents do not erupt together. */
export const ventOffset = (key: string, seed: number): number => keyUnit(key, seed ^ 0x5e17) * VENT_EVERY

/** Which eruption a vent is in at round time `t` (counts whole cycles), so each target is hit once per eruption. */
export const ventCycle = (t: number, offset: number): number => Math.floor((t + offset) / VENT_EVERY)

// ---------------------------------------------------------------- demon altars (§3)

/** A standing altar summons while the player is this close (world px), ALTAR_SUMMONS imps every ALTAR_EVERY s after an ALTAR_WARN s glow. */
export const ALTAR_RANGE = 200
export const ALTAR_EVERY = 7
export const ALTAR_WARN = 0.6
/** The first summon comes this long after the player first comes in range. */
export const ALTAR_FIRST = 2
export const ALTAR_SUMMONS = 2
/** Imps one altar has summoned that may be alive at once. */
export const ALTAR_MAX_ALIVE = 4

/** Where the altar's `i`-th imp of a summon stands up (pivot = the altar art's bottom centre): left, right, left… */
export function altarSummonPoint(altar: Point, i: number): Point {
  return { x: altar.x + (i % 2 === 0 ? -14 : 14), y: altar.y + 6 }
}

/**
 * The mark an altar's imp stands up on (QA 22: the big fire burst with its smoke covered the altar and read as an
 * explosion): the big demon's small summon ring (IMP_FLAME_RADIUS, orange disc, bright rim) flashing and fading over `ms`.
 */
export const ALTAR_SUMMON_MARK = { ms: 350 } as const

export interface AltarClock {
  timer: number
  warning: boolean
}

export const ALTAR_CLOCK: AltarClock = { timer: ALTAR_EVERY - ALTAR_FIRST, warning: false }

/**
 * Altar clock, like the tomb's: runs while the player is near and the altar has room for more imps; once the glow has
 * started it runs on. `summon` is how many imps stand up this step (up to the room left).
 */
export function stepAltar(clock: AltarClock, dt: number, near: boolean, alive: number): { clock: AltarClock; warn: boolean; summon: number } {
  if (!clock.warning && (!near || alive >= ALTAR_MAX_ALIVE)) return { clock, warn: false, summon: 0 }
  const timer = clock.timer + dt
  if (!clock.warning) {
    const warn = timer >= ALTAR_EVERY - ALTAR_WARN
    return { clock: { timer, warning: warn }, warn, summon: 0 }
  }
  if (timer >= ALTAR_EVERY) return { clock: { timer: timer - ALTAR_EVERY, warning: false }, warn: false, summon: Math.max(0, Math.min(ALTAR_SUMMONS, ALTAR_MAX_ALIVE - alive)) }
  return { clock: { timer, warning: true }, warn: false, summon: 0 }
}
