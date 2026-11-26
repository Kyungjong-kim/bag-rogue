import type { DangerZone } from './autopilot'
import type { Point } from './geometry'

/** Big demon (hell boss, hell spec §0): flame breath, lava fissure, leap, imp summon. Engine-free; `bossAi` reads the timings. */

export const BIG_DEMON_TIMING = {
  flameBreathTelegraph: 0.7,
  flameBreathTelegraphEnraged: 0.5,
  /** The breath burns for this long (the `act` phase; the demon stands). */
  flameBreath: 1.5,
  lavaFissureTelegraph: 0.8,
  /** Leap: warning with the landing circle locked on the player; he crouches, then is in the air for the last `leapAir` s. */
  leapTelegraph: 0.9,
  leapAir: 0.6,
  /** Standing after the landing (an opening). */
  leapRecover: 0.8,
  impSummonTelegraph: 1.0,
} as const

// ---------------------------------------------------------------- flame breath

/** A circle this far in front of the demon (locked toward the player), burning for `flameBreath` s, hitting every tick. */
export const BREATH_OFFSET = 60
export const BREATH_RADIUS = 56
export const BREATH_TICK = 0.3
export const BREATH_DAMAGE = 0.5

export function breathArea(origin: Point, dir: Point): { x: number; y: number; r: number } {
  return { x: origin.x + dir.x * BREATH_OFFSET, y: origin.y + dir.y * BREATH_OFFSET, r: BREATH_RADIUS }
}

/** Hit checks due `t` s into the breath: one at once, then one every BREATH_TICK while it lasts. */
export function breathTicks(t: number): number {
  if (t < 0) return 0
  const last = Math.ceil(BIG_DEMON_TIMING.flameBreath / BREATH_TICK - 1e-9)
  return Math.min(last, Math.floor(t / BREATH_TICK + 1e-9) + 1)
}

export const inCircle = (c: { x: number; y: number; r: number }, p: Point, targetRadius: number): boolean => Math.hypot(p.x - c.x, p.y - c.y) <= c.r + targetRadius

// ---------------------------------------------------------------- lava fissure

/** Cells in the line, spacing (the first one gap out from the feet), cell radius, seconds between cells, damage × contact. */
export const FISSURE_CELLS = 10
export const FISSURE_GAP = 18
export const FISSURE_RADIUS = 14
export const FISSURE_DELAY = 0.05
export const FISSURE_DAMAGE = 1.0
/** Erupted cells stay burning ground this long: feet inside set the player alight (§1 crack burn). */
export const FISSURE_BURN_TIME = 2
export const FISSURE_GROUND_BURN = { dps: 4, duration: 2 } as const
/** The demon stands through the whole eruption. */
export const FISSURE_ERUPTION = (FISSURE_CELLS - 1) * FISSURE_DELAY + 0.1

export function fissureCells(origin: Point, dir: Point): Point[] {
  return Array.from({ length: FISSURE_CELLS }, (_, i) => {
    const d = (i + 1) * FISSURE_GAP
    return { x: origin.x + dir.x * d, y: origin.y + dir.y * d }
  })
}

/** How many cells have erupted `t` s after the attack fired. */
export function fissureSchedule(t: number): number {
  if (t < 0) return 0
  return Math.min(FISSURE_CELLS, Math.floor(t / FISSURE_DELAY + 1e-9) + 1)
}

export function fissureZones(cells: readonly Point[], from: number, playerRadius: number): DangerZone[] {
  return cells.slice(from).map((c) => ({ x: c.x, y: c.y, r: FISSURE_RADIUS + playerRadius }))
}

// ---------------------------------------------------------------- leap

/** Landing circle (locked on the player at the warning), damage × contact, and the push. */
export const LEAP_RADIUS = 60
export const LEAP_DAMAGE = 1.2
export const LEAP_KNOCK = 5

// ---------------------------------------------------------------- imp summon

/** Flame circles round the demon: imps stand up there when the warning ends. */
export const IMP_SUMMON_RADIUS = 80
export const IMP_SUMMONS = 5
export const IMP_FLAME_RADIUS = 10

export function impPoints(center: Point, turn: number): Point[] {
  return Array.from({ length: IMP_SUMMONS }, (_, i) => {
    const a = turn + (i / IMP_SUMMONS) * Math.PI * 2
    return { x: center.x + Math.cos(a) * IMP_SUMMON_RADIUS, y: center.y + Math.sin(a) * IMP_SUMMON_RADIUS }
  })
}
