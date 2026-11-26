import { createRandom, hashSeed } from '../core/rng'
import { FORTRESS_TOWER } from '../game/art/custom/fortress'
import { FIELD_CHUNK, NEIGHBOURS, PROP_GAP, chunkMemo, chunkOutranks, ellipsesClash, latticeHash, shapesClash, type Ellipse, type Shape } from './fieldGrid'
import type { Point } from './geometry'

/**
 * Fortress gimmick placement (fortress spec §4.1-4.2), pure and seeded: arrow towers per floor chunk, spike trap
 * groups per field cell. Spikes come first (nothing else decides them); towers and the floor's props keep off them.
 * The battle reads both (towers: structures with colliders; spikes: a floor hazard).
 */

// ---------------------------------------------------------------- spike traps

/** The field is cut into SPIKE_CELL squares; a seeded hash decides each cell's spike group (like the swamp mud). */
export const SPIKE_CELL = 160
export const SPIKE_CHANCE = 0.25
/** A plate is a SPIKE_PLATE square (its hit square); matches `FORTRESS_SPIKES.plate` in the art file. */
export const SPIKE_PLATE = 32
/** No plate comes within this distance of the start. */
export const SPIKE_SAFE_RADIUS = 96
/** A group keeps this far inside its cell, so groups of neighbouring cells never touch. */
const SPIKE_PAD = 8

/** Group shapes, in plate units: rows of 2-4, columns of 2-3, an L, a 2×2 block, a step. */
const SPIKE_SHAPES: readonly (readonly (readonly [number, number])[])[] = [
  [[0, 0], [1, 0]],
  [[0, 0], [1, 0], [2, 0]],
  [[0, 0], [1, 0], [2, 0], [3, 0]],
  [[0, 0], [0, 1]],
  [[0, 0], [0, 1], [0, 2]],
  [[0, 0], [1, 0], [0, 1]],
  [[0, 0], [1, 0], [0, 1], [1, 1]],
  [[0, 0], [1, 0], [1, 1], [2, 1]],
]

export interface SpikePlate {
  /** Stable id: cell and index in its group. */
  key: string
  /** The group's cell key; plates of one group share it. */
  group: string
  /** Plate centre (the sprite's pivot), world px. */
  x: number
  y: number
}

/** A plate's hit square as a layout footprint. */
export const plateShape = (p: Point): Shape => ({ x: p.x, y: p.y, rx: SPIKE_PLATE / 2, ry: SPIKE_PLATE / 2, rect: true })

function spikeGroup(cx: number, cy: number, seed: number): SpikePlate[] {
  if (latticeHash(cx, cy, seed, 40) >= SPIKE_CHANCE) return []
  const shape = SPIKE_SHAPES[Math.floor(latticeHash(cx, cy, seed, 41) * SPIKE_SHAPES.length)] ?? SPIKE_SHAPES[0] ?? []
  const w = Math.max(...shape.map(([i]) => i)) + 1
  const h = Math.max(...shape.map(([, j]) => j)) + 1
  const x0 = Math.round(cx * SPIKE_CELL + SPIKE_PAD + latticeHash(cx, cy, seed, 42) * (SPIKE_CELL - 2 * SPIKE_PAD - w * SPIKE_PLATE))
  const y0 = Math.round(cy * SPIKE_CELL + SPIKE_PAD + latticeHash(cx, cy, seed, 43) * (SPIKE_CELL - 2 * SPIKE_PAD - h * SPIKE_PLATE))
  const group = `${cx},${cy}`
  const plates = shape.map(([i, j], n) => ({ key: `${group},${n}`, group, x: x0 + (i + 0.5) * SPIKE_PLATE, y: y0 + (j + 0.5) * SPIKE_PLATE }))
  // the start stays clear: no plate's square within the safe radius
  const near = (p: SpikePlate): boolean =>
    Math.hypot(Math.max(0, Math.abs(p.x) - SPIKE_PLATE / 2), Math.max(0, Math.abs(p.y) - SPIKE_PLATE / 2)) < SPIKE_SAFE_RADIUS
  return plates.some(near) ? [] : plates
}

/** Spike plates whose square overlaps `rect` (world px). */
export function spikesIn(rect: { x: number; y: number; w: number; h: number }, seed: number): SpikePlate[] {
  const out: SpikePlate[] = []
  const half = SPIKE_PLATE / 2
  for (let cy = Math.floor(rect.y / SPIKE_CELL); cy <= Math.floor((rect.y + rect.h) / SPIKE_CELL); cy++) {
    for (let cx = Math.floor(rect.x / SPIKE_CELL); cx <= Math.floor((rect.x + rect.w) / SPIKE_CELL); cx++) {
      for (const p of spikeGroup(cx, cy, seed)) {
        if (p.x + half >= rect.x && p.x - half <= rect.x + rect.w && p.y + half >= rect.y && p.y - half <= rect.y + rect.h) out.push(p)
      }
    }
  }
  return out
}

// ---------------------------------------------------------------- arrow towers

/** Tower footprint collider and muzzle relative to its pivot (bottom centre), read from the art (`FORTRESS_TOWER`). */
export const TOWER_COLLIDER = FORTRESS_TOWER.collider
export const TOWER_MUZZLE = FORTRESS_TOWER.muzzle
/** The tower's stone drum in its art, rows from the top and half width (the hit chips land on it). */
export const TOWER_DRUM = { top: 17, base: 43, rx: 10 } as const
/** Heights on the drum the chips land at, hit after hit, so repeated hits do not stack on one spot. */
const HIT_ROWS = [0.35, 0.7, 0.5, 0.85, 0.2] as const

/**
 * Where hit `n` on the tower at `pivot` (art bottom centre) shows its stone chips: on the drum's side facing `from`
 * (the front when straight below), at a height that steps along HIT_ROWS.
 */
export function towerHitPoint(pivot: Point, from: Point, n: number): Point {
  const [, h] = FORTRESS_TOWER.intact.size
  const dx = from.x - pivot.x
  const side = Math.abs(dx) < TOWER_DRUM.rx ? 0 : Math.sign(dx)
  const row = TOWER_DRUM.top + (TOWER_DRUM.base - TOWER_DRUM.top) * (HIT_ROWS[n % HIT_ROWS.length] ?? 0.5)
  return { x: pivot.x + side * (TOWER_DRUM.rx - 2), y: pivot.y - h + Math.round(row) }
}
/** No tower collider reaches within this distance of the start. */
export const TOWER_SAFE_RADIUS = 250
/** Weights of 0, 1, 2 towers per chunk: 0.3 per chunk on average. */
export const TOWER_COUNT = [17, 5, 1] as const
/** Two towers in one chunk keep this much more than the prop gap between their colliders. */
const TOWER_APART = 60

export interface Tower {
  /** Stable id: chunk and index. */
  key: string
  /** Pivot (bottom centre of the sprite), world px. */
  x: number
  y: number
  collider: Ellipse
  /** Where arrows leave (the crossbow on the parapet). */
  muzzle: Point
}

function weighted(r: () => number, weights: readonly number[]): number {
  let t = r() * weights.reduce((a, b) => a + b, 0)
  for (let i = 0; i < weights.length; i++) {
    t -= weights[i] ?? 0
    if (t < 0) return i
  }
  return weights.length - 1
}

/** Tower candidates of floor chunk (cx, cy), world px: collider (with half the prop gap) inside the chunk, clear of the start and the spike plates. */
function rawTowers(cx: number, cy: number, seed: number): Tower[] {
  const r = createRandom(hashSeed(seed, cx, cy, 0x70e7))
  const want = weighted(r, TOWER_COUNT)
  const out: Tower[] = []
  if (want === 0) return out
  const x0 = cx * FIELD_CHUNK
  const y0 = cy * FIELD_CHUNK
  const m = PROP_GAP / 2
  const plates = spikesIn({ x: x0 - 32, y: y0 - 32, w: FIELD_CHUNK + 64, h: FIELD_CHUNK + 64 }, seed).map(plateShape)
  for (let attempts = 0; out.length < want && attempts < 12; attempts++) {
    const x = Math.round(x0 + 20 + r() * (FIELD_CHUNK - 40))
    const y = Math.round(y0 + 24 + r() * (FIELD_CHUNK - 32))
    const c = { x: x + TOWER_COLLIDER.dx, y: y + TOWER_COLLIDER.dy, rx: TOWER_COLLIDER.rx, ry: TOWER_COLLIDER.ry }
    if (c.x - c.rx - m < x0 || c.x + c.rx + m > x0 + FIELD_CHUNK || c.y - c.ry - m < y0 || c.y + c.ry + m > y0 + FIELD_CHUNK) continue
    if (Math.hypot(c.x, c.y) - c.rx < TOWER_SAFE_RADIUS) continue
    if (out.some((t) => ellipsesClash(t.collider, c, PROP_GAP + TOWER_APART))) continue
    if (plates.some((p) => shapesClash(p, c, PROP_GAP))) continue
    out.push({ key: `${cx},${cy},${out.length}`, x, y, collider: c, muzzle: { x: x + TOWER_MUZZLE.dx, y: y + TOWER_MUZZLE.dy } })
  }
  return out
}

/** Towers of floor chunk (cx, cy): the candidates, less any too close to a tower of an outranking neighbour chunk. */
export const chunkTowers = chunkMemo((cx: number, cy: number, seed: number): Tower[] =>
  rawTowers(cx, cy, seed).filter(
    (t) =>
      !NEIGHBOURS.some(
        ([dx, dy]) => chunkOutranks(cx + dx, cy + dy, cx, cy, seed, 32) && rawTowers(cx + dx, cy + dy, seed).some((o) => ellipsesClash(o.collider, t.collider, PROP_GAP + TOWER_APART)),
      ),
  ),
)

/** Towers whose collider overlaps `rect` (world px). */
export function towersIn(rect: { x: number; y: number; w: number; h: number }, seed: number): Tower[] {
  const out: Tower[] = []
  for (let cy = Math.floor(rect.y / FIELD_CHUNK); cy <= Math.floor((rect.y + rect.h) / FIELD_CHUNK); cy++) {
    for (let cx = Math.floor(rect.x / FIELD_CHUNK); cx <= Math.floor((rect.x + rect.w) / FIELD_CHUNK); cx++) {
      for (const t of chunkTowers(cx, cy, seed)) {
        const c = t.collider
        if (c.x + c.rx >= rect.x && c.x - c.rx <= rect.x + rect.w && c.y + c.ry >= rect.y && c.y - c.ry <= rect.y + rect.h) out.push(t)
      }
    }
  }
  return out
}
