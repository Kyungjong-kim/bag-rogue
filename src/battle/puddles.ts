import type { Point } from './geometry'

/** Swamp mud: the field is cut into PUDDLE_CELL squares; a seeded hash decides each cell's puddle. */
export const PUDDLE_CELL = 160
export const PUDDLE_CHANCE = 0.35
/** Player speed multiplier while standing in mud (overlapping puddles count once). */
export const MUD_SLOW = 0.6
/** No puddle reaches within this distance of the start. */
export const PUDDLE_SAFE_RADIUS = 48
/** Ellipse half-axes of the three puddle sprites (24×12, 32×16, 48×24). */
export const PUDDLE_SIZES = [{ rx: 12, ry: 6 }, { rx: 16, ry: 8 }, { rx: 24, ry: 12 }] as const

export interface Puddle {
  key: string
  x: number
  y: number
  rx: number
  ry: number
  variant: 0 | 1 | 2
}

/** Integer hash → [0, 1) for cell (cx, cy), seed and salt. */
function hash(cx: number, cy: number, seed: number, salt: number): number {
  let h = (Math.imul(cx, 0x27d4eb2d) ^ Math.imul(cy, 0x165667b1) ^ Math.imul(seed + salt * 0x9e3779b9, 0x85ebca6b)) >>> 0
  h = Math.imul(h ^ (h >>> 15), 0x2c1b3c6d) >>> 0
  h = Math.imul(h ^ (h >>> 12), 0x297a2d39) >>> 0
  return ((h ^ (h >>> 15)) >>> 0) / 4294967296
}

function puddleOf(cx: number, cy: number, seed: number): Puddle | null {
  if (hash(cx, cy, seed, 0) >= PUDDLE_CHANCE) return null
  const variant = Math.min(2, Math.floor(hash(cx, cy, seed, 1) * 3)) as 0 | 1 | 2
  const { rx, ry } = PUDDLE_SIZES[variant]
  const x = cx * PUDDLE_CELL + rx + hash(cx, cy, seed, 2) * (PUDDLE_CELL - 2 * rx)
  const y = cy * PUDDLE_CELL + ry + hash(cx, cy, seed, 3) * (PUDDLE_CELL - 2 * ry)
  if (Math.hypot(x, y) < PUDDLE_SAFE_RADIUS + rx) return null
  return { key: `${cx},${cy}`, x: Math.round(x), y: Math.round(y), rx, ry, variant }
}

/** Puddles whose ellipse overlaps `rect` (world px). */
export function puddlesIn(rect: { x: number; y: number; w: number; h: number }, seed: number): Puddle[] {
  const out: Puddle[] = []
  const x0 = Math.floor(rect.x / PUDDLE_CELL)
  const y0 = Math.floor(rect.y / PUDDLE_CELL)
  const x1 = Math.floor((rect.x + rect.w) / PUDDLE_CELL)
  const y1 = Math.floor((rect.y + rect.h) / PUDDLE_CELL)
  for (let cy = y0; cy <= y1; cy++) {
    for (let cx = x0; cx <= x1; cx++) {
      const p = puddleOf(cx, cy, seed)
      if (p && p.x + p.rx >= rect.x && p.x - p.rx <= rect.x + rect.w && p.y + p.ry >= rect.y && p.y - p.ry <= rect.y + rect.h) out.push(p)
    }
  }
  return out
}

/** Is `p` inside any of the ellipses (puddles, mud pools)? */
export function inPuddle(p: Point, puddles: readonly { x: number; y: number; rx: number; ry: number }[]): boolean {
  return puddles.some((q) => ((p.x - q.x) / q.rx) ** 2 + ((p.y - q.y) / q.ry) ** 2 <= 1)
}
