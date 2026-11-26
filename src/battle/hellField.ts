import { createRandom, hashSeed } from '../core/rng'
import { FIELD_CHUNK } from './fieldGrid'
import type { Point } from './geometry'
import type { Obstacle, RectObstacle } from './obstacles'

/**
 * Hell gimmick placement (hell spec §1-§3). PROVISIONAL: the map design session owns the final layout and replaces these
 * bodies; the shapes of what they return (the interface the battle reads) stay. For now one chunk (FIELD_CHUNK) is cut
 * into four quarters and each gimmick kind gets its own quarter (seeded), so they never overlap: a lava pool or short
 * river (an obstacle), a lava crack, a fire vent, a demon altar, each with its chance and its distance from the start.
 */

export interface LavaPool {
  key: string
  x: number
  y: number
  /** Blocks the player and enemies, by its shape (a pool is an ellipse, a river stretch a rectangle). */
  collider: Obstacle
}

export interface LavaCrack {
  key: string
  /** The crack's line (a few points), walkable. */
  points: Point[]
}

export interface FireVent {
  key: string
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

/** Chance per chunk and how far from the start each kind keeps (world px). */
export const HELL_FIELD = {
  pool: { chance: 0.25, safe: 140 },
  crack: { chance: 0.35, safe: 100 },
  vent: { chance: 0.2, safe: 150 },
  altar: { chance: 0.2, safe: 200 },
} as const
/** Altar footprint from its pivot (provisional, until the art exists). */
export const ALTAR_COLLIDER = { dx: 0, dy: -5, hw: 10, hh: 5 } as const

type Kind = keyof typeof HELL_FIELD
const KINDS: readonly Kind[] = ['pool', 'crack', 'vent', 'altar']

/** The chunk's quarter for each kind and its seeded spot in it (the quarter centre ± 28 px), or null when absent. */
function spotOf(cx: number, cy: number, seed: number, kind: Kind): Point | null {
  const r = createRandom(hashSeed(seed, cx, cy, 0x4e11))
  const order = [...KINDS]
  for (let i = order.length - 1; i > 0; i--) {
    const j = Math.floor(r() * (i + 1))
    ;[order[i], order[j]] = [order[j] as Kind, order[i] as Kind]
  }
  const q = order.indexOf(kind)
  const kr = createRandom(hashSeed(seed, cx, cy, 0x4e12 + q))
  if (kr() >= HELL_FIELD[kind].chance) return null
  const half = FIELD_CHUNK / 2
  const x = Math.round(cx * FIELD_CHUNK + (q % 2) * half + half / 2 + (kr() - 0.5) * 56)
  const y = Math.round(cy * FIELD_CHUNK + Math.floor(q / 2) * half + half / 2 + (kr() - 0.5) * 56)
  if (Math.hypot(x, y) < HELL_FIELD[kind].safe) return null
  return { x, y }
}

function eachChunk<T>(rect: { x: number; y: number; w: number; h: number }, make: (cx: number, cy: number) => T | null): T[] {
  const out: T[] = []
  for (let cy = Math.floor((rect.y - 64) / FIELD_CHUNK); cy <= Math.floor((rect.y + rect.h + 64) / FIELD_CHUNK); cy++) {
    for (let cx = Math.floor((rect.x - 64) / FIELD_CHUNK); cx <= Math.floor((rect.x + rect.w + 64) / FIELD_CHUNK); cx++) {
      const v = make(cx, cy)
      if (v) out.push(v)
    }
  }
  return out
}

const near = (p: Point, rect: { x: number; y: number; w: number; h: number }, pad: number): boolean =>
  p.x >= rect.x - pad && p.x <= rect.x + rect.w + pad && p.y >= rect.y - pad && p.y <= rect.y + rect.h + pad

/** Lava pools and river stretches around `rect`. */
export function lavaIn(rect: { x: number; y: number; w: number; h: number }, seed: number): LavaPool[] {
  return eachChunk(rect, (cx, cy): LavaPool | null => {
    const p = spotOf(cx, cy, seed, 'pool')
    if (!p || !near(p, rect, 48)) return null
    const river = createRandom(hashSeed(seed, cx, cy, 0x4e20))() < 0.35
    const collider: Obstacle = river ? { kind: 'rect', x: p.x, y: p.y, hw: 40, hh: 8 } : { x: p.x, y: p.y, r: 26, ry: 13 }
    return { key: `${cx},${cy}`, x: p.x, y: p.y, collider }
  })
}

/** Lava cracks around `rect`: a zigzag of 4 points about 80 px long, at a seeded angle. */
export function cracksIn(rect: { x: number; y: number; w: number; h: number }, seed: number): LavaCrack[] {
  return eachChunk(rect, (cx, cy): LavaCrack | null => {
    const p = spotOf(cx, cy, seed, 'crack')
    if (!p || !near(p, rect, 64)) return null
    const r = createRandom(hashSeed(seed, cx, cy, 0x4e30))
    const a = r() * Math.PI
    const ux = Math.cos(a)
    const uy = Math.sin(a) * 0.6
    const points = [-1.5, -0.5, 0.5, 1.5].map((s, i) => ({ x: Math.round(p.x + ux * s * 26 + (i % 2 ? 4 : -4) * -uy), y: Math.round(p.y + uy * s * 26 + (i % 2 ? 4 : -4) * ux) }))
    return { key: `${cx},${cy}`, points }
  })
}

export function ventsIn(rect: { x: number; y: number; w: number; h: number }, seed: number): FireVent[] {
  return eachChunk(rect, (cx, cy): FireVent | null => {
    const p = spotOf(cx, cy, seed, 'vent')
    return p && near(p, rect, 32) ? { key: `${cx},${cy}`, x: p.x, y: p.y } : null
  })
}

export function altarsIn(rect: { x: number; y: number; w: number; h: number }, seed: number): DemonAltar[] {
  return eachChunk(rect, (cx, cy): DemonAltar | null => {
    const p = spotOf(cx, cy, seed, 'altar')
    if (!p || !near(p, rect, 32)) return null
    const c = ALTAR_COLLIDER
    return { key: `${cx},${cy}`, x: p.x, y: p.y, collider: { kind: 'rect', x: p.x + c.dx, y: p.y + c.dy, hw: c.hw, hh: c.hh } }
  })
}
