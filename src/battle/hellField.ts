import { createRandom, hashSeed } from '../core/rng'
import { FIELD_CHUNK } from './fieldGrid'
import { CRACK_HALF_WIDTH, VENT_RADIUS, onCrack } from './hellGimmicks'
import type { Point } from './geometry'
import type { Obstacle, RectObstacle } from './obstacles'

/**
 * Hell gimmick placement (hell spec §1-§3, the map's shared rules):
 * - every gimmick keeps a full `GAP` (20 px) of free floor from every other one, its footprint (pool body, river band,
 *   vent hit circle, altar footprint with its sigil, crack line) grown by half the gap and kept inside its chunk, so
 *   two chunks never crowd each other either;
 * - each kind keeps its distance from the start (`safe`);
 * - pools and rivers are short, separate bodies with that gap between them, so the walkable floor always stays one
 *   connected piece (no pocket can be closed off: every gap is wider than a unit).
 * Order per chunk: altar, vent, lava (0-2 pools or one river stretch), crack; each tries a few seeded spots and drops
 * out if none fits.
 */
export const GAP = 20

export const HELL_FIELD = {
  altar: { chance: 0.2, safe: 200 },
  vent: { chance: 0.2, safe: 150 },
  /** Weights of 0, 1 and 2 lava bodies per chunk; a body is a river stretch with `river` chance, else a pool. */
  lava: { count: [0.45, 0.4, 0.15], river: 0.25, safe: 140 },
  /** The same distance for every lava body, under the name the battle used for pools. */
  pool: { safe: 140 },
  crack: { chance: 0.35, safe: 100 },
} as const

/** Lava pool water bodies by art size (the hit ellipse, from `HELL_POOLS` in the art file) and the river band. */
export const POOL_BODIES = {
  s: { rx: 13, ry: 5, weight: 3 },
  m: { rx: 21, ry: 9, weight: 3 },
  l: { rx: 29, ry: 12, weight: 2 },
} as const
/**
 * River stretches (v2 art hell-river-m/l: a meandering band with rounded, tapering ends): the obstacle is an ellipse
 * over the band's core (its thin tapering tips stay walkable-looking lava edges inside the ellipse's box).
 */
export const RIVER_BODIES = {
  m: { size: [80, 30], rx: 36, ry: 9, weight: 2 },
  l: { size: [120, 34], rx: 56, ry: 10, weight: 1 },
} as const
/**
 * The walkable cracks' lines (pivot = art centre), the same as `CRACK_LINES` in pixelfx `_hell.js`
 * (hell-crack-line-a/b): one long gently wavy split; the burn follows `trunk`, the short branches are only drawn.
 */
export const CRACK_LINES = {
  a: { size: [84, 18], trunk: [[-39, 0], [-26, 2], [-12, -1], [2, 1], [16, -2], [30, 1], [39, -1]] },
  b: { size: [64, 16], trunk: [[-29, 1], [-17, -1], [-4, 2], [9, -1], [20, 1], [29, -1]] },
} as const
/** Altar footprint from its pivot (matches `HELL_ALTAR.collider` in the art file) and its floor sigil's radius. */
export const ALTAR_FOOT = { dx: 0, dy: -5, hw: 18, hh: 3, sigil: 44 } as const

/** Which lava art a body uses (`HELL_LAVA` in the art file): a pool size or a river stretch length. */
export type PoolArt = 's' | 'm' | 'l' | 'river_m' | 'river_l'

export interface LavaPool {
  key: string
  /** Centre of the art and of its body, world px. */
  x: number
  y: number
  art: PoolArt
  /** Blocks the player and enemies: the lava body's ellipse. */
  collider: Obstacle
}

export interface LavaCrack {
  key: string
  /** Which crack art (`HELL_CRACK_LINES`), centred on `x`, `y`. */
  art: 'a' | 'b'
  x: number
  y: number
  /** The burn line (world px): the art's trunk moved to `x`, `y`; walkable. */
  points: Point[]
}

export interface FireVent {
  key: string
  /** The fissure's centre (the art's pivot), world px. */
  x: number
  y: number
}

export interface DemonAltar {
  key: string
  /** Pivot: bottom centre of the art. */
  x: number
  y: number
  collider: RectObstacle
}

interface Box {
  x0: number
  y0: number
  x1: number
  y1: number
}

const grow = (b: Box, d: number): Box => ({ x0: b.x0 - d, y0: b.y0 - d, x1: b.x1 + d, y1: b.y1 + d })
const overlap = (a: Box, b: Box): boolean => a.x0 < b.x1 && b.x0 < a.x1 && a.y0 < b.y1 && b.y0 < a.y1

interface ChunkGimmicks {
  altars: DemonAltar[]
  vents: FireVent[]
  lava: LavaPool[]
  cracks: LavaCrack[]
}

function weighted(r: () => number, weights: readonly number[]): number {
  let t = r() * weights.reduce((a, b) => a + b, 0)
  for (let i = 0; i < weights.length; i++) {
    t -= weights[i] ?? 0
    if (t < 0) return i
  }
  return weights.length - 1
}

const cache = new Map<string, ChunkGimmicks>()

/** The gimmicks of chunk (cx, cy), each kept a half gap inside the chunk and a full gap from the others. */
export function chunkGimmicks(cx: number, cy: number, seed: number): ChunkGimmicks {
  const key = `${seed},${cx},${cy}`
  const hit = cache.get(key)
  if (hit) return hit
  const r = createRandom(hashSeed(seed, cx, cy, 0x4e50))
  const ox = cx * FIELD_CHUNK
  const oy = cy * FIELD_CHUNK
  const taken: Box[] = []
  const inChunk = (b: Box): boolean => b.x0 >= ox + GAP / 2 && b.y0 >= oy + GAP / 2 && b.x1 <= ox + FIELD_CHUNK - GAP / 2 && b.y1 <= oy + FIELD_CHUNK - GAP / 2
  /** Tries a few seeded spots for a footprint `box(p)`; keeps the first that fits and is `safe` px off the start. */
  const place = (box: (p: Point) => Box, safe: number): Point | null => {
    for (let k = 0; k < 8; k++) {
      const p = { x: Math.round(ox + 16 + r() * (FIELD_CHUNK - 32)), y: Math.round(oy + 16 + r() * (FIELD_CHUNK - 32)) }
      const b = box(p)
      if (!inChunk(b) || Math.hypot(p.x, p.y) < safe || taken.some((t) => overlap(grow(t, GAP), b))) continue
      taken.push(b)
      return p
    }
    return null
  }
  const out: ChunkGimmicks = { altars: [], vents: [], lava: [], cracks: [] }
  const F = HELL_FIELD
  if (r() < F.altar.chance) {
    const a = ALTAR_FOOT
    // the footprint with its sigil (drawn on the floor round it), so nothing else stands in the ring
    const p = place((q) => ({ x0: q.x - a.sigil, y0: q.y + a.dy - a.sigil, x1: q.x + a.sigil, y1: q.y + a.dy + a.sigil }), F.altar.safe)
    if (p) out.altars.push({ key: `${cx},${cy}`, x: p.x, y: p.y, collider: { kind: 'rect', x: p.x + a.dx, y: p.y + a.dy, hw: a.hw, hh: a.hh } })
  }
  if (r() < F.vent.chance) {
    const p = place((q) => ({ x0: q.x - VENT_RADIUS, y0: q.y - VENT_RADIUS, x1: q.x + VENT_RADIUS, y1: q.y + VENT_RADIUS }), F.vent.safe)
    if (p) out.vents.push({ key: `${cx},${cy}`, x: p.x, y: p.y })
  }
  const bodies = weighted(r, F.lava.count)
  for (let i = 0; i < bodies; i++) {
    if (r() < F.lava.river) {
      const which = r() < RIVER_BODIES.m.weight / (RIVER_BODIES.m.weight + RIVER_BODIES.l.weight) ? 'm' : 'l'
      const { rx, ry } = RIVER_BODIES[which]
      const p = place((q) => ({ x0: q.x - rx, y0: q.y - ry, x1: q.x + rx, y1: q.y + ry }), F.lava.safe)
      if (p) out.lava.push({ key: `${cx},${cy},${i}`, x: p.x, y: p.y, art: `river_${which}`, collider: { x: p.x, y: p.y, r: rx, ry } })
      continue
    }
    const sizes = Object.keys(POOL_BODIES) as ('s' | 'm' | 'l')[]
    const art = sizes[weighted(r, sizes.map((s) => POOL_BODIES[s].weight))] ?? 'm'
    const { rx, ry } = POOL_BODIES[art]
    const p = place((q) => ({ x0: q.x - rx, y0: q.y - ry, x1: q.x + rx, y1: q.y + ry }), F.lava.safe)
    if (p) out.lava.push({ key: `${cx},${cy},${i}`, x: p.x, y: p.y, art, collider: { x: p.x, y: p.y, r: rx, ry } })
  }
  if (r() < F.crack.chance) {
    // one of the two linear cracks, its burn line moved to the spot (the art is drawn centred there)
    const art = r() < 0.5 ? 'a' : 'b'
    const c = CRACK_LINES[art]
    const [w, h] = c.size
    const p = place((q) => ({ x0: q.x - w / 2, y0: q.y - h / 2, x1: q.x + w / 2, y1: q.y + h / 2 }), F.crack.safe)
    if (p) out.cracks.push({ key: `${cx},${cy}`, art, x: p.x, y: p.y, points: c.trunk.map(([dx, dy]) => ({ x: p.x + dx, y: p.y + dy })) })
  }
  if (cache.size > 256) cache.clear()
  cache.set(key, out)
  return out
}

/** The same calls as `hellField.ts` (pass the battle's seed). */
export const lavaIn = (rect: { x: number; y: number; w: number; h: number }, seed: number): LavaPool[] =>
  eachChunkSeeded(rect, seed, (g) => g.lava)
export const cracksIn = (rect: { x: number; y: number; w: number; h: number }, seed: number): LavaCrack[] =>
  eachChunkSeeded(rect, seed, (g) => g.cracks)
export const ventsIn = (rect: { x: number; y: number; w: number; h: number }, seed: number): FireVent[] =>
  eachChunkSeeded(rect, seed, (g) => g.vents)
export const altarsIn = (rect: { x: number; y: number; w: number; h: number }, seed: number): DemonAltar[] =>
  eachChunkSeeded(rect, seed, (g) => g.altars)

function eachChunkSeeded<T>(rect: { x: number; y: number; w: number; h: number }, seed: number, pick: (g: ChunkGimmicks) => T[]): T[] {
  const out: T[] = []
  for (let cy = Math.floor((rect.y - 64) / FIELD_CHUNK); cy <= Math.floor((rect.y + rect.h + 64) / FIELD_CHUNK); cy++) {
    for (let cx = Math.floor((rect.x - 64) / FIELD_CHUNK); cx <= Math.floor((rect.x + rect.w + 64) / FIELD_CHUNK); cx++) out.push(...pick(chunkGimmicks(cx, cy, seed)))
  }
  return out
}

/**
 * Is there a hell hazard within `r` of `p` (world px): a walkable crack's line, a vent's eruption circle, a lava
 * body or an altar's floor sigil? Things that must not stand on a hazard (the stage gate) keep off these. `altars`:
 * false in the boss round, which places none (hell spec §3).
 */
export function hellHazardNear(p: Point, r: number, seed: number, altars = true): boolean {
  const rect = { x: p.x - r, y: p.y - r, w: 2 * r, h: 2 * r }
  if (cracksIn(rect, seed).some((c) => onCrack(p, c.points, CRACK_HALF_WIDTH + r))) return true
  if (ventsIn(rect, seed).some((v) => Math.hypot(p.x - v.x, p.y - v.y) <= VENT_RADIUS + r)) return true
  if (altars && altarsIn(rect, seed).some((a) => Math.hypot(p.x - a.collider.x, p.y - a.collider.y) <= ALTAR_FOOT.sigil + r)) return true
  return lavaIn(rect, seed).some(({ collider: c }) => {
    if (c.kind === 'rect') return Math.abs(p.x - c.x) <= c.hw + r && Math.abs(p.y - c.y) <= c.hh + r
    const dx = (p.x - c.x) / (c.r + r)
    const dy = (p.y - c.y) / ((c.ry ?? c.r) + r)
    return dx * dx + dy * dy <= 1
  })
}
