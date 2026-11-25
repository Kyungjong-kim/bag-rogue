import type { DangerZone } from './autopilot'
import type { Point } from './geometry'
import type { EnemyId } from '../core/data/stages'

/** Skeleton king boss skills (dungeon spec §0), engine-free timings and geometry. `bossAi` reads the timings. */

export const SKELETON_KING_TIMING = {
  /** Bone spikes: the cell line is drawn on the ground (direction locked toward the player when this starts). */
  boneSpikesTelegraph: 0.8,
  boneSpikesTelegraphEnraged: 0.6,
  /** Spin slash: the greatsword raised (no enraged variant). */
  spinSlashTelegraph: 0.6,
  /** Spin slash: how long the king spins (the `act` phase) and staggers afterwards (its recover). */
  spinSlash: 2.5,
  spinStagger: 0.8,
  /** Legion: bone hands claw up round the king before the soldiers stand. */
  legionTelegraph: 1.0,
} as const

// ---------------------------------------------------------------- bone spikes

/** Cells in the line, spacing between cell centres (the first sits one gap out from the feet), cell radius. */
export const BONE_SPIKE_CELLS = 8
export const BONE_SPIKE_GAP = 18
export const BONE_SPIKE_RADIUS = 14
/** Seconds between two cells erupting, nearest first (the first goes off when the attack fires). */
export const BONE_SPIKE_DELAY = 0.06
/** Damage relative to the boss's contact damage; one cast hits at most once. */
export const BONE_SPIKE_DAMAGE = 1.0
/** Recover after the bone spikes fire: the whole line erupts while the king holds his planted-sword pose. */
export const BONE_SPIKE_ERUPTION = (BONE_SPIKE_CELLS - 1) * BONE_SPIKE_DELAY + 0.1
/** One spear's eruption (`bone_spikes_0..3`, played once per cell). */
export const BONE_SPIKE_FPS = 10

/** Cell centres from `origin` (the king's feet) along unit direction `dir`, nearest first. */
export function boneSpikeCells(origin: Point, dir: Point): Point[] {
  return Array.from({ length: BONE_SPIKE_CELLS }, (_, i) => {
    const d = (i + 1) * BONE_SPIKE_GAP
    return { x: origin.x + dir.x * d, y: origin.y + dir.y * d }
  })
}

/** How many cells have erupted `t` seconds after the attack fired (0 before it fires). */
export function boneSpikeSchedule(t: number): number {
  if (t < 0) return 0
  return Math.min(BONE_SPIKE_CELLS, Math.floor(t / BONE_SPIKE_DELAY + 1e-9) + 1)
}

/** Does a target circle (centre `p`, radius `targetRadius`) touch the cell at `cell`? */
export function boneSpikeHits(cell: Point, p: Point, targetRadius: number): boolean {
  return Math.hypot(p.x - cell.x, p.y - cell.y) <= BONE_SPIKE_RADIUS + targetRadius
}

/** Danger circles (dev bot) for the cells from index `from` on. */
export function boneSpikeZones(cells: readonly Point[], from: number, playerRadius: number): DangerZone[] {
  return cells.slice(from).map((c) => ({ x: c.x, y: c.y, r: BONE_SPIKE_RADIUS + playerRadius }))
}

// ---------------------------------------------------------------- spin slash

/** Spin slash: move speed toward the player (world px/s), hit circle round the king, hit interval, damage × contact. */
export const SPIN_SLASH_SPEED = 70
export const SPIN_SLASH_RADIUS = 40
export const SPIN_SLASH_TICK = 0.4
export const SPIN_SLASH_DAMAGE = 0.8
/** Spin frames per second (`skeleton_king_spin_0..7` loop). */
export const SPIN_SLASH_FPS = 20

/** Hit checks due `t` seconds into the spin: one at once, then one every SPIN_SLASH_TICK while it lasts. */
export function spinSlashTicks(t: number): number {
  if (t < 0) return 0
  const last = Math.ceil(SKELETON_KING_TIMING.spinSlash / SPIN_SLASH_TICK - 1e-9)
  return Math.min(last, Math.floor(t / SPIN_SLASH_TICK + 1e-9) + 1)
}

export function spinSlashHits(center: Point, p: Point, targetRadius: number): boolean {
  return Math.hypot(p.x - center.x, p.y - center.y) <= SPIN_SLASH_RADIUS + targetRadius
}

export function spinSlashZone(center: Point, playerRadius: number): DangerZone {
  return { x: center.x, y: center.y, r: SPIN_SLASH_RADIUS + playerRadius }
}

// ---------------------------------------------------------------- legion

/** Legion: soldiers raised on a circle of this radius round the king; from the second cast some are archers. */
export const LEGION_RADIUS = 90
export const LEGION_SUMMONS = 6
export const LEGION_ARCHERS = 2
/** Danger circle round each bone hand (a soldier stands there when the warning ends). */
export const LEGION_HAND_RADIUS = 10
/** Bone hands claw up (frames 0-2 once, about half the warning) and then wave (2-3) at this rate. */
export const BONE_HAND_FPS = 6

/** The summon points round `center`, evenly spaced starting at angle `turn`. */
export function legionPoints(center: Point, turn: number): Point[] {
  return Array.from({ length: LEGION_SUMMONS }, (_, i) => {
    const a = turn + (i / LEGION_SUMMONS) * Math.PI * 2
    return { x: center.x + Math.cos(a) * LEGION_RADIUS, y: center.y + Math.sin(a) * LEGION_RADIUS }
  })
}

/** Who stands at each point on the `cast`-th legion (0-based): all soldiers first, then LEGION_ARCHERS archers among them. */
export function legionRoster(cast: number): EnemyId[] {
  const archers = cast >= 1 ? LEGION_ARCHERS : 0
  // archers spread out: every third point
  return Array.from({ length: LEGION_SUMMONS }, (_, i): EnemyId => (i % 3 === 1 && Math.floor(i / 3) < archers ? 'skeleton-archer' : 'skeleton-soldier'))
}

export function legionZones(points: readonly Point[], playerRadius: number): DangerZone[] {
  return points.map((p) => ({ x: p.x, y: p.y, r: LEGION_HAND_RADIUS + playerRadius }))
}
