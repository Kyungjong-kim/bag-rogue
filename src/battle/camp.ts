import { createRandom, hashSeed } from '../core/rng'
import { FIELD_CHUNK, NEIGHBOURS, PROP_GAP, chunkMemo, chunkOutranks, ellipsesClash, latticeHash, type Ellipse } from './fieldGrid'
import type { Point } from './geometry'
import { WARCRY_HASTE } from './bossAi'
import type { Round } from './enemies'
import { WAVE_COUNT } from '../core/constants'
import { stageDef } from '../core/data/stages'
import type { StageId } from '../core/types'

/**
 * Camp gimmick placement (camp spec §4.1-4.3), pure and seeded: tents and war drums per floor chunk, campfires per
 * field cell. The floor layout keeps its props off all three; the battle reads tents and drums (gimmick structures) and
 * fires (hazard, bot zones).
 */

/** Tent footprint collider and doorway relative to its pivot (bottom centre); matches `CAMP_TENT` in the art file. */
export const TENT_COLLIDER = { dx: 0, dy: -6, rx: 16, ry: 5 } as const
export const TENT_ENTRANCE = { dx: 1, dy: 3 } as const
/** No tent collider reaches within this distance of the start. */
export const TENT_SAFE_RADIUS = 200
/** Weights of 0, 1, 2 tents per chunk: 0.4 per chunk on average. */
export const TENT_COUNT = [13, 6, 1] as const
/** Two tents in one chunk keep this much more than the prop gap between their colliders. */
const TENT_APART = 40

export interface Tent {
  /** Stable id: chunk and index. */
  key: string
  /** Pivot (bottom centre of the sprite), world px. */
  x: number
  y: number
  collider: Ellipse
  /** Where goblins step out. */
  entrance: Point
}

function weighted(r: () => number, weights: readonly number[]): number {
  let t = r() * weights.reduce((a, b) => a + b, 0)
  for (let i = 0; i < weights.length; i++) {
    t -= weights[i] ?? 0
    if (t < 0) return i
  }
  return weights.length - 1
}

/** Tent candidates of floor chunk (cx, cy), world px: collider (with half the prop gap) inside the chunk, clear of the start. */
function rawTents(cx: number, cy: number, seed: number): Tent[] {
  const r = createRandom(hashSeed(seed, cx, cy, 0x7e47))
  const want = weighted(r, TENT_COUNT)
  const out: Tent[] = []
  const x0 = cx * FIELD_CHUNK
  const y0 = cy * FIELD_CHUNK
  const m = PROP_GAP / 2
  for (let attempts = 0; out.length < want && attempts < 12; attempts++) {
    const x = Math.round(x0 + 24 + r() * (FIELD_CHUNK - 48))
    const y = Math.round(y0 + 30 + r() * (FIELD_CHUNK - 40))
    const c = { x: x + TENT_COLLIDER.dx, y: y + TENT_COLLIDER.dy, rx: TENT_COLLIDER.rx, ry: TENT_COLLIDER.ry }
    if (c.x - c.rx - m < x0 || c.x + c.rx + m > x0 + FIELD_CHUNK || c.y - c.ry - m < y0 || c.y + c.ry + m > y0 + FIELD_CHUNK) continue
    if (Math.hypot(c.x, c.y) - c.rx < TENT_SAFE_RADIUS) continue
    if (out.some((t) => ellipsesClash(t.collider, c, PROP_GAP + TENT_APART))) continue
    out.push({ key: `${cx},${cy},${out.length}`, x, y, collider: c, entrance: { x: x + TENT_ENTRANCE.dx, y: y + TENT_ENTRANCE.dy } })
  }
  return out
}

/** Tents of floor chunk (cx, cy): the candidates, less any too close to a tent of an outranking neighbour chunk. */
export const chunkTents = chunkMemo((cx: number, cy: number, seed: number): Tent[] =>
  rawTents(cx, cy, seed).filter(
    (t) =>
      !NEIGHBOURS.some(
        ([dx, dy]) => chunkOutranks(cx + dx, cy + dy, cx, cy, seed, 30) && rawTents(cx + dx, cy + dy, seed).some((o) => ellipsesClash(o.collider, t.collider, PROP_GAP + TENT_APART)),
      ),
  ),
)

/** Tents whose collider overlaps `rect` (world px). */
export function tentsIn(rect: { x: number; y: number; w: number; h: number }, seed: number): Tent[] {
  const out: Tent[] = []
  for (let cy = Math.floor(rect.y / FIELD_CHUNK); cy <= Math.floor((rect.y + rect.h) / FIELD_CHUNK); cy++) {
    for (let cx = Math.floor(rect.x / FIELD_CHUNK); cx <= Math.floor((rect.x + rect.w) / FIELD_CHUNK); cx++) {
      for (const t of chunkTents(cx, cy, seed)) {
        const c = t.collider
        if (c.x + c.rx >= rect.x && c.x - c.rx <= rect.x + rect.w && c.y + c.ry >= rect.y && c.y - c.ry <= rect.y + rect.h) out.push(t)
      }
    }
  }
  return out
}

/** War drum stand collider relative to its pivot (bottom centre); matches `CAMP_DRUM` in the art file. */
export const DRUM_COLLIDER = { dx: 0, dy: -5, rx: 9, ry: 4 } as const
/** No drum collider reaches within this distance of the start. */
export const DRUM_SAFE_RADIUS = 250
/** Weights of 0, 1, 2 drums per chunk: 0.25 per chunk on average. */
export const DRUM_COUNT = [16, 3, 1] as const
/** Two drums stand at least this far apart (pivots), in one chunk or across chunks. */
export const DRUM_APART = 120

export interface Drum {
  key: string
  x: number
  y: number
  collider: Ellipse
}

/** War drum candidates of floor chunk (cx, cy), world px: like tents (inside the chunk, clear of the start), kept off its tents. */
function rawDrums(cx: number, cy: number, seed: number): Drum[] {
  const r = createRandom(hashSeed(seed, cx, cy, 0xd2a3))
  const want = weighted(r, DRUM_COUNT)
  const tents = chunkTents(cx, cy, seed)
  const out: Drum[] = []
  const x0 = cx * FIELD_CHUNK
  const y0 = cy * FIELD_CHUNK
  const m = PROP_GAP / 2
  for (let attempts = 0; out.length < want && attempts < 12; attempts++) {
    const x = Math.round(x0 + 20 + r() * (FIELD_CHUNK - 40))
    const y = Math.round(y0 + 24 + r() * (FIELD_CHUNK - 32))
    const c = { x: x + DRUM_COLLIDER.dx, y: y + DRUM_COLLIDER.dy, rx: DRUM_COLLIDER.rx, ry: DRUM_COLLIDER.ry }
    if (c.x - c.rx - m < x0 || c.x + c.rx + m > x0 + FIELD_CHUNK || c.y - c.ry - m < y0 || c.y + c.ry + m > y0 + FIELD_CHUNK) continue
    if (Math.hypot(c.x, c.y) - c.rx < DRUM_SAFE_RADIUS) continue
    if ([...tents, ...out].some((t) => ellipsesClash(t.collider, c, PROP_GAP + TENT_APART))) continue
    if (out.some((d) => Math.hypot(d.x - x, d.y - y) < DRUM_APART)) continue
    out.push({ key: `${cx},${cy},d${out.length}`, x, y, collider: c })
  }
  return out
}

/**
 * War drums of floor chunk (cx, cy): the candidates, less any too close to a neighbour chunk's tent (tents always stay)
 * or to a drum of an outranking neighbour chunk (DRUM_APART between pivots).
 */
export const chunkDrums = chunkMemo((cx: number, cy: number, seed: number): Drum[] =>
  rawDrums(cx, cy, seed).filter(
    (d) =>
      !NEIGHBOURS.some(([dx, dy]) => {
        const [nx, ny] = [cx + dx, cy + dy]
        if (chunkTents(nx, ny, seed).some((t) => ellipsesClash(t.collider, d.collider, PROP_GAP + TENT_APART))) return true
        return chunkOutranks(nx, ny, cx, cy, seed, 31) && rawDrums(nx, ny, seed).some((o) => Math.hypot(o.x - d.x, o.y - d.y) < DRUM_APART || ellipsesClash(o.collider, d.collider, PROP_GAP + TENT_APART))
      }),
  ),
)

/** Drums whose collider overlaps `rect` (world px). */
export function drumsIn(rect: { x: number; y: number; w: number; h: number }, seed: number): Drum[] {
  const out: Drum[] = []
  for (let cy = Math.floor(rect.y / FIELD_CHUNK); cy <= Math.floor((rect.y + rect.h) / FIELD_CHUNK); cy++) {
    for (let cx = Math.floor(rect.x / FIELD_CHUNK); cx <= Math.floor((rect.x + rect.w) / FIELD_CHUNK); cx++) {
      for (const d of chunkDrums(cx, cy, seed)) {
        const c = d.collider
        if (c.x + c.rx >= rect.x && c.x - c.rx <= rect.x + rect.w && c.y + c.ry >= rect.y && c.y - c.ry <= rect.y + rect.h) out.push(d)
      }
    }
  }
  return out
}

/** Campfires: the field is cut into FIRE_CELL squares; a seeded hash decides each cell's fire (like the swamp mud). */
export const FIRE_CELL = 160
export const FIRE_CHANCE = 0.18
/** A fire whose centre lies this close to a tent's centre is FIRE_NEAR_TENT_MULT times as likely. */
export const FIRE_NEAR_TENT = 120
export const FIRE_NEAR_TENT_MULT = 2
/** No fire reaches within this distance of the start. */
export const FIRE_SAFE_RADIUS = 64
/** Hit ellipses of the two fire sprites (14×8, 20×10). */
export const FIRE_SIZES = [{ rx: 7, ry: 4 }, { rx: 10, ry: 5 }] as const

export interface Campfire {
  key: string
  x: number
  y: number
  rx: number
  ry: number
  variant: 0 | 1
}

function fireOf(cx: number, cy: number, seed: number): Campfire | null {
  const variant: 0 | 1 = latticeHash(cx, cy, seed, 21) < 0.5 ? 0 : 1
  const { rx, ry } = FIRE_SIZES[variant]
  const pad = 12
  const x = Math.round(cx * FIRE_CELL + rx + pad + latticeHash(cx, cy, seed, 22) * (FIRE_CELL - 2 * (rx + pad)))
  const y = Math.round(cy * FIRE_CELL + ry + pad + latticeHash(cx, cy, seed, 23) * (FIRE_CELL - 2 * (ry + pad)))
  const tents = tentsIn({ x: x - FIRE_NEAR_TENT, y: y - FIRE_NEAR_TENT, w: 2 * FIRE_NEAR_TENT, h: 2 * FIRE_NEAR_TENT }, seed)
  const near = tents.some((t) => Math.hypot(t.collider.x - x, t.collider.y - y) < FIRE_NEAR_TENT)
  if (latticeHash(cx, cy, seed, 20) >= FIRE_CHANCE * (near ? FIRE_NEAR_TENT_MULT : 1)) return null
  if (Math.hypot(x, y) - rx < FIRE_SAFE_RADIUS) return null
  // never on a tent or a drum: the full prop gap between the fire and their footprints
  const drums = drumsIn({ x: x - 40, y: y - 40, w: 80, h: 80 }, seed)
  if ([...tents, ...drums].some((t) => ellipsesClash(t.collider, { x, y, rx, ry }, PROP_GAP))) return null
  return { key: `${cx},${cy}`, x, y, rx, ry, variant }
}

/** Campfires whose hit ellipse overlaps `rect` (world px). */
export function firesIn(rect: { x: number; y: number; w: number; h: number }, seed: number): Campfire[] {
  const out: Campfire[] = []
  for (let cy = Math.floor(rect.y / FIRE_CELL); cy <= Math.floor((rect.y + rect.h) / FIRE_CELL); cy++) {
    for (let cx = Math.floor(rect.x / FIRE_CELL); cx <= Math.floor((rect.x + rect.w) / FIRE_CELL); cx++) {
      const f = fireOf(cx, cy, seed)
      if (f && f.x + f.rx >= rect.x && f.x - f.rx <= rect.x + rect.w && f.y + f.ry >= rect.y && f.y - f.ry <= rect.y + rect.h) out.push(f)
    }
  }
  return out
}

// ---------------------------------------------------------------- gimmick rules (camp spec §4)

/**
 * Tents, war drums, the fortress's arrow towers and the dungeon's living tombs and cursed candelabrums fight as static
 * "structures": the battle puts them in its enemy list so weapons target them like enemies, but they never move, deal
 * no contact damage and do not count toward the spawn cap.
 */
export type StructureKind = 'tent' | 'drum' | 'tower' | 'tomb' | 'candelabrum' | 'altar'

/** Base HP before the wave's `hpMult` and the stage's `hpScale`. */
export const STRUCTURE_HP: Readonly<Record<StructureKind, number>> = { tent: 80, drum: 60, tower: 100, tomb: 70, candelabrum: 40, altar: 80 }
/** A structure's HP in a round: base × the wave's `hpMult` (boss round: the minions' multiplier) × the stage's `hpScale`. */
export function structureMaxHp(kind: StructureKind, stageId: StageId, round: Round): number {
  const stage = stageDef(stageId)
  const mult = round.kind === 'boss' ? stage.boss.minionHpMult : (stage.waves[Math.min(round.index, WAVE_COUNT) - 1]?.hpMult ?? 1)
  return Math.round(STRUCTURE_HP[kind] * mult * stage.hpScale)
}

/** Coins dropped when destroyed. */
export const STRUCTURE_COINS: Readonly<Record<StructureKind, number>> = { tent: 3, drum: 2, tower: 3, tomb: 2, candelabrum: 1, altar: 2 }

/** Tents send out goblins while the player is this close (world px, from the tent's collider centre). */
export const TENT_SPAWN_RANGE = 140
export const TENT_SPAWN_EVERY = 5
export const TENT_SPAWN_COUNT = 2
/** Goblins one tent has sent out that may be alive at once. */
export const TENT_MAX_ALIVE = 6

/** Tent spawn clock: runs only while the player is near; how many goblins step out this step (capped by the alive limit). */
export function stepTentSpawn(timer: number, dt: number, near: boolean, alive: number): { timer: number; spawn: number } {
  if (!near) return { timer, spawn: 0 }
  const t = timer + dt
  if (t < TENT_SPAWN_EVERY) return { timer: t, spawn: 0 }
  return { timer: t - TENT_SPAWN_EVERY, spawn: Math.max(0, Math.min(TENT_SPAWN_COUNT, TENT_MAX_ALIVE - alive)) }
}

/** War drum: beats every DRUM_EVERY s after a DRUM_WARN s warning; enemies within DRUM_RADIUS get DRUM_HASTE for DRUM_HASTE_TIME s. */
export const DRUM_EVERY = 18
export const DRUM_WARN = 1.2
export const DRUM_RADIUS = 220
export const DRUM_HASTE = 1.35
export const DRUM_HASTE_TIME = 4

/** Seconds a drum's beat clock is ahead of the round clock, from its key and the seed: the first beat comes 2.2-18 s into the round. */
export function drumOffset(key: string, seed: number): number {
  let h = (0x811c9dc5 ^ seed) >>> 0
  for (let i = 0; i < key.length; i++) h = Math.imul(h ^ key.charCodeAt(i), 0x01000193) >>> 0
  return (h / 4294967296) * (DRUM_EVERY - DRUM_WARN - 1)
}

/** Seconds of warning left before the drum's next beat at round time `t` (null outside the warning). */
export function drumWarnLeft(t: number, offset: number): number | null {
  const left = DRUM_EVERY - ((t + offset) % DRUM_EVERY)
  return left <= DRUM_WARN ? left : null
}

/** Did the drum beat between round times `prev` and `t`? */
export function drumBeat(prev: number, t: number, offset: number): boolean {
  return Math.floor((t + offset) / DRUM_EVERY) > Math.floor((prev + offset) / DRUM_EVERY)
}

/** Campfire burn: one tick every FIRE_TICK s while the player stands in a fire, FIRE_TICK_DAMAGE × the stage's hpScale each. */
export const FIRE_TICK = 0.5
export const FIRE_TICK_DAMAGE = 2

/** Burn tick timer, like poison: leaving resets it; the first tick comes FIRE_TICK s after stepping in. */
export function stepFireBurn(timer: number, dt: number, inside: boolean): { timer: number; ticks: number } {
  if (!inside) return { timer: 0, ticks: 0 }
  const total = timer + dt
  const ticks = Math.floor(total / FIRE_TICK + 1e-9)
  return { timer: Math.max(0, total - ticks * FIRE_TICK), ticks }
}

/** Speed buffs on an enemy: when each kind runs out (round seconds). The same kind refreshes, different kinds multiply. */
export interface Haste {
  warcry: number
  drum: number
}

export const NO_HASTE: Haste = { warcry: 0, drum: 0 }

export function hasteMult(haste: Haste, now: number): number {
  return (now < haste.warcry ? WARCRY_HASTE : 1) * (now < haste.drum ? DRUM_HASTE : 1)
}
