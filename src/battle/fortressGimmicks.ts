import type { Point } from './geometry'
import { SPIKE_PLATE } from './fortress'

/**
 * Fortress gimmick rules (fortress spec §4), pure: arrow tower firing clock, spike plate cycle and hits, boiling oil
 * timing, targets and puddles. Placement lives in `fortress.ts`; the battle wiring in `game/combat/fortress.ts`.
 * Tower HP and coins go through the shared structure rules (`STRUCTURE_HP.tower`, `STRUCTURE_COINS.tower` in `camp.ts`).
 */

/** FNV-1a of a key mixed with the seed, in [0, 1). */
function keyUnit(key: string, seed: number): number {
  let h = (0x811c9dc5 ^ seed) >>> 0
  for (let i = 0; i < key.length; i++) h = Math.imul(h ^ key.charCodeAt(i), 0x01000193) >>> 0
  return h / 4294967296
}

// ---------------------------------------------------------------- arrow towers (§4.1)

/** A standing tower shoots while the player is this close to its footprint centre (world px). */
export const TOWER_RANGE = 220
/** One shot every TOWER_EVERY s; the aim line shows for the last TOWER_AIM s before it (target locked when it starts). */
export const TOWER_EVERY = 2.5
export const TOWER_AIM = 0.6
export const TOWER_ARROW_SPEED = 260
/** Arrow damage before the stage's `hpScale`. */
export const TOWER_ARROW_DAMAGE = 6
/** How far an arrow flies before it drops (world px). */
export const TOWER_ARROW_RANGE = TOWER_RANGE + 100

export interface TowerClock {
  timer: number
  aiming: boolean
}

/** A fresh tower clock: the first aim starts 0-1 s after the player first comes in range (seeded per tower). */
export function towerClock(key: string, seed: number): TowerClock {
  return { timer: Math.max(0, TOWER_EVERY - TOWER_AIM - keyUnit(key, seed ^ 0x7a1)), aiming: false }
}

/**
 * Tower firing clock: runs while the player is in range; once the aim has started it runs on and fires regardless.
 * `aim`: the aim line starts this step (lock the target); `fire`: the arrow leaves this step.
 */
export function stepTower(clock: TowerClock, dt: number, inRange: boolean): { clock: TowerClock; aim: boolean; fire: boolean } {
  if (!clock.aiming && !inRange) return { clock, aim: false, fire: false }
  const timer = clock.timer + dt
  if (!clock.aiming) {
    const aim = timer >= TOWER_EVERY - TOWER_AIM
    return { clock: { timer, aiming: aim }, aim, fire: false }
  }
  if (timer >= TOWER_EVERY) return { clock: { timer: timer - TOWER_EVERY, aiming: false }, aim: false, fire: true }
  return { clock: { timer, aiming: true }, aim: false, fire: false }
}

// ---------------------------------------------------------------- spike traps (§4.2)

/** Plate cycle: retracted SPIKE_DOWN s → rattle warning SPIKE_RATTLE s → raised SPIKE_UP s. */
export const SPIKE_DOWN = 1.6
export const SPIKE_RATTLE = 0.6
export const SPIKE_UP = 0.8
export const SPIKE_CYCLE = SPIKE_DOWN + SPIKE_RATTLE + SPIKE_UP
/** Damage when the spikes catch the player, before the stage's `hpScale`. */
export const SPIKE_DAMAGE = 8

export type SpikePhase = 'down' | 'rattle' | 'up'

/** Seconds a spike group's cycle is ahead of the round clock (the plates of one group move together). */
export function spikeOffset(group: string, seed: number): number {
  return keyUnit(group, seed ^ 0x5b1e) * SPIKE_CYCLE
}

export function spikePhase(t: number, offset: number): SpikePhase {
  const p = (((t + offset) % SPIKE_CYCLE) + SPIKE_CYCLE) % SPIKE_CYCLE
  return p < SPIKE_DOWN ? 'down' : p < SPIKE_DOWN + SPIKE_RATTLE ? 'rattle' : 'up'
}

/** Is `p` on the plate centred on `plate` (its hit square)? */
export function onPlate(p: Point, plate: Point): boolean {
  return Math.abs(p.x - plate.x) <= SPIKE_PLATE / 2 && Math.abs(p.y - plate.y) <= SPIKE_PLATE / 2
}

/**
 * The spikes hit once per contact: when they rise under the player or the player steps onto raised spikes.
 * `was`: the player stood on a raised plate of the group last step; `now`: this step.
 */
export function spikeHits(was: boolean, now: boolean): boolean {
  return now && !was
}

/** Bot danger radius round a plate's centre while it rattles or is raised (the square's corners). */
export const SPIKE_ZONE_R = Math.ceil((SPIKE_PLATE / 2) * Math.SQRT2)

// ---------------------------------------------------------------- boiling oil (§4.3)

/** A pour comes every OIL_EVERY s of the round clock (first at OIL_EVERY s), 1 or 2 at once. */
export const OIL_EVERY = 12
/** Pours land at random points within OIL_SPREAD of the player. */
export const OIL_SPREAD = 120
/** Warning circle radius and time before the oil lands. */
export const OIL_RADIUS = 40
export const OIL_WARN = 1.0
/** Damage to a player inside the warning circle when the oil lands, before `hpScale`. */
export const OIL_POUR_DAMAGE = 5
/** The puddle: an ellipse OIL_POOL_RX × OIL_POOL_RY (40×20) that lasts OIL_POOL_TIME s from the pour. */
export const OIL_POOL_RX = 20
export const OIL_POOL_RY = 10
export const OIL_POOL_TIME = 6
/** On a puddle: burn OIL_TICK_DAMAGE × `hpScale` every 0.5 s (the campfire tick, `stepFireBurn`) and move × OIL_SLOW. */
export const OIL_TICK_DAMAGE = 1.5
export const OIL_SLOW = 0.8
/** A tower within this distance of a pour throws the glob (arc); otherwise the oil falls from above. */
export const OIL_TOWER_RANGE = 260

/** Did a pour come due between round times `prev` and `t`? */
export function oilDue(prev: number, t: number): boolean {
  return Math.floor(t / OIL_EVERY) > Math.floor(prev / OIL_EVERY)
}

/** Where the next pours land: 1 or 2 points, uniform in the disc of OIL_SPREAD round the player. */
export function oilTargets(player: Point, rand: () => number): Point[] {
  const count = rand() < 0.5 ? 1 : 2
  return Array.from({ length: count }, () => {
    const a = rand() * Math.PI * 2
    const d = Math.sqrt(rand()) * OIL_SPREAD
    return { x: Math.round(player.x + Math.cos(a) * d), y: Math.round(player.y + Math.sin(a) * d) }
  })
}

export interface OilPool {
  x: number
  y: number
  rx: number
  ry: number
  /** Round time the puddle dries up. */
  until: number
}

export function oilPool(at: Point, now: number): OilPool {
  return { x: at.x, y: at.y, rx: OIL_POOL_RX, ry: OIL_POOL_RY, until: now + OIL_POOL_TIME }
}

/** Is `p` inside the warning circle round `center` (the pour's hit)? */
export function inOilCircle(p: Point, center: Point): boolean {
  return Math.hypot(p.x - center.x, p.y - center.y) <= OIL_RADIUS
}

/**
 * Glob flight from a tower muzzle to the landing point at progress `t` in [0, 1]: a straight line lifted by a parabola
 * (peak OIL_ARC_HEIGHT above the line at the middle).
 */
export const OIL_ARC_HEIGHT = 36
export function oilArc(from: Point, to: Point, t: number): Point {
  return { x: from.x + (to.x - from.x) * t, y: from.y + (to.y - from.y) * t - 4 * OIL_ARC_HEIGHT * t * (1 - t) }
}
