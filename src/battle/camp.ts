import { createRandom, hashSeed } from '../core/rng'
import { FIELD_CHUNK, PROP_GAP, ellipsesClash, latticeHash, type Ellipse } from './fieldGrid'
import type { Point } from './geometry'

/**
 * Camp gimmick placement (camp spec §4.1-4.3), pure and seeded: tents and war drums per floor chunk, campfires per
 * field cell. The floor layout keeps its props off all three; the battle reads tents and drums (gimmicks, later) and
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

/** Tents of floor chunk (cx, cy), world px: collider (with half the prop gap) inside the chunk, clear of the start. */
export function chunkTents(cx: number, cy: number, seed: number): Tent[] {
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

export interface Drum {
  key: string
  x: number
  y: number
  collider: Ellipse
}

/** War drums of floor chunk (cx, cy), world px: like tents (inside the chunk, clear of the start), kept off the tents. */
export function chunkDrums(cx: number, cy: number, seed: number): Drum[] {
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
    out.push({ key: `${cx},${cy},d${out.length}`, x, y, collider: c })
  }
  return out
}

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
