import { createRandom, hashSeed } from '../core/rng'
import { DUNGEON_CANDLES, DUNGEON_CHEST } from '../game/art/custom/dungeon'
import { FIELD_CHUNK, PROP_GAP, latticeHash, shapesClash, type Shape } from './fieldGrid'
import type { Point } from './geometry'

/**
 * Dungeon gimmick placement (dungeon spec §1, §3), pure and seeded: cursed candle rings per field cell, treasure
 * chests per floor chunk. Rings come first (nothing else decides them); chests and the floor's props keep off them.
 * The living tombs are marked among the floor's own tombstones and coffins (`tombsIn` in `fieldDeco.ts`).
 */

type Rect = { x: number; y: number; w: number; h: number }

// ---------------------------------------------------------------- cursed candle rings

/** The field is cut into CANDLE_CELL squares; a seeded hash decides each cell's ring (like the fortress spikes). */
export const CANDLE_CELL = 160
export const CANDLE_CHANCE = 0.15
/** No ring's centre within this distance of the start. */
export const CANDLE_SAFE_RADIUS = 150
/** The ring's radius (floor candles stand on it) and the area kept clear of props round its centre. */
export const RING_RADIUS = DUNGEON_CANDLES.ringRadius
export const RING_CLEAR = RING_RADIUS + 8

export interface CandleRing {
  /** Stable id: the cell. */
  key: string
  /** Ring centre = the candelabrum's pivot (bottom centre), world px. */
  x: number
  y: number
  /** The candelabrum's footprint (a structure, an obstacle). */
  collider: { x: number; y: number; r: number }
  /** Floor candles on the ring (pivot = bottom centre), world px. */
  candles: Point[]
}

/** The area round a ring that props, chests and decals keep off, as a layout footprint. */
export const ringShape = (ring: Point): Shape => ({ x: ring.x, y: ring.y, rx: RING_CLEAR, ry: RING_CLEAR })

function cellRing(cx: number, cy: number, seed: number): CandleRing | null {
  if (latticeHash(cx, cy, seed, 60) >= CANDLE_CHANCE) return null
  const pad = RING_CLEAR + 4
  const x = Math.round(cx * CANDLE_CELL + pad + latticeHash(cx, cy, seed, 61) * (CANDLE_CELL - 2 * pad))
  const y = Math.round(cy * CANDLE_CELL + pad + latticeHash(cx, cy, seed, 62) * (CANDLE_CELL - 2 * pad))
  if (Math.hypot(x, y) < CANDLE_SAFE_RADIUS) return null
  const [lo, hi] = DUNGEON_CANDLES.candles
  const n = lo + Math.floor(latticeHash(cx, cy, seed, 63) * (hi - lo + 1))
  const turn = latticeHash(cx, cy, seed, 64) * Math.PI * 2
  const candles = Array.from({ length: n }, (_, i) => {
    const a = turn + (i / n) * Math.PI * 2
    return { x: Math.round(x + Math.cos(a) * RING_RADIUS), y: Math.round(y + Math.sin(a) * RING_RADIUS) }
  })
  const c = DUNGEON_CANDLES.candelabrum.collider
  return { key: `${cx},${cy}`, x, y, collider: { x: x + c.dx, y: y + c.dy, r: c.r }, candles }
}

/** Candle rings whose clear area overlaps `rect` (world px). */
export function candlesIn(rect: Rect, seed: number): CandleRing[] {
  const out: CandleRing[] = []
  for (let cy = Math.floor((rect.y - RING_CLEAR) / CANDLE_CELL); cy <= Math.floor((rect.y + rect.h + RING_CLEAR) / CANDLE_CELL); cy++) {
    for (let cx = Math.floor((rect.x - RING_CLEAR) / CANDLE_CELL); cx <= Math.floor((rect.x + rect.w + RING_CLEAR) / CANDLE_CELL); cx++) {
      const ring = cellRing(cx, cy, seed)
      if (!ring) continue
      if (ring.x + RING_CLEAR >= rect.x && ring.x - RING_CLEAR <= rect.x + rect.w && ring.y + RING_CLEAR >= rect.y && ring.y - RING_CLEAR <= rect.y + rect.h) out.push(ring)
    }
  }
  return out
}

// ---------------------------------------------------------------- treasure chests

/** Weights of 0 and 1 chest per chunk: 0.25 per chunk on average (spec §1; the battle spawns only the first few). */
export const CHEST_COUNT = [3, 1] as const
/** Chunks this close to the start (Chebyshev, in chunks) are where play happens first: weights 0.5 per chunk there. */
export const CHEST_NEAR_CHUNKS = 3
export const CHEST_COUNT_NEAR = [1, 1] as const
/** Props and decals keep off this circle round a chest's footprint centre, so it stands in open floor in plain sight. */
export const CHEST_CLEAR = 40
/** No chest collider within this distance of the start. */
export const CHEST_SAFE_RADIUS = 200
/** The chest's footprint, relative to its pivot (bottom centre), from the art (`DUNGEON_CHEST`). */
export const CHEST_COLLIDER = DUNGEON_CHEST.collider

export interface Chest {
  /** Stable id: chunk and index. */
  key: string
  /** Pivot (bottom centre of the 16×16 frame), world px. */
  x: number
  y: number
  collider: { kind: 'rect'; x: number; y: number; hw: number; hh: number }
}

/** Chests of floor chunk (cx, cy), world px: collider (with half the prop gap) inside the chunk, clear of the start and the candle rings. */
export function chunkChests(cx: number, cy: number, seed: number): Chest[] {
  const r = createRandom(hashSeed(seed, cx, cy, 0xc4e57))
  const [none, one] = Math.max(Math.abs(cx), Math.abs(cy)) <= CHEST_NEAR_CHUNKS ? CHEST_COUNT_NEAR : CHEST_COUNT
  const want = r() * (none + one) < none ? 0 : 1
  const out: Chest[] = []
  if (want === 0) return out
  const x0 = cx * FIELD_CHUNK
  const y0 = cy * FIELD_CHUNK
  const m = PROP_GAP / 2
  const { dx, dy, hw, hh } = CHEST_COLLIDER
  const rings = candlesIn({ x: x0, y: y0, w: FIELD_CHUNK, h: FIELD_CHUNK }, seed).map(ringShape)
  for (let attempts = 0; out.length < want && attempts < 12; attempts++) {
    const x = Math.round(x0 + 16 + r() * (FIELD_CHUNK - 32))
    const y = Math.round(y0 + 20 + r() * (FIELD_CHUNK - 28))
    const c = { kind: 'rect' as const, x: x + dx, y: y + dy, hw, hh }
    if (c.x - hw - m < x0 || c.x + hw + m > x0 + FIELD_CHUNK || c.y - hh - m < y0 || c.y + hh + m > y0 + FIELD_CHUNK) continue
    if (Math.hypot(Math.max(0, Math.abs(c.x) - hw), Math.max(0, Math.abs(c.y) - hh)) < CHEST_SAFE_RADIUS) continue
    const foot: Shape = { x: c.x, y: c.y, rx: hw, ry: hh, rect: true }
    if (rings.some((ring) => shapesClash(ring, foot, PROP_GAP))) continue
    out.push({ key: `${cx},${cy},${out.length}`, x, y, collider: c })
  }
  return out
}

/** The open floor kept round a chest, as a layout footprint (centre = the chest's footprint centre). */
export const chestClear = (c: Chest['collider'], ox = 0, oy = 0): Shape => ({ x: c.x - ox, y: c.y - oy, rx: CHEST_CLEAR, ry: CHEST_CLEAR })

/** Chests whose collider overlaps `rect` (world px). */
export function chestsIn(rect: Rect, seed: number): Chest[] {
  const out: Chest[] = []
  for (let cy = Math.floor(rect.y / FIELD_CHUNK); cy <= Math.floor((rect.y + rect.h) / FIELD_CHUNK); cy++) {
    for (let cx = Math.floor(rect.x / FIELD_CHUNK); cx <= Math.floor((rect.x + rect.w) / FIELD_CHUNK); cx++) {
      for (const c of chunkChests(cx, cy, seed)) {
        const k = c.collider
        if (k.x + k.hw >= rect.x && k.x - k.hw <= rect.x + rect.w && k.y + k.hh >= rect.y && k.y - k.hh <= rect.y + rect.h) out.push(c)
      }
    }
  }
  return out
}
