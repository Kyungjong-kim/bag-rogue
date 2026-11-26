/** Field grid and obstacle spacing shared by the floor layout (`fieldDeco`) and the camp's tents and fires (`camp`). */

/** The floor is cut into FIELD_CHUNK squares; each chunk's decoration comes from seeded pure functions. */
export const FIELD_CHUNK = 256
export const FIELD_TILE = 16
export const FIELD_TILES = FIELD_CHUNK / FIELD_TILE
/** No prop reaches within this distance of the world origin, so the start is clear. */
export const PROP_SAFE_RADIUS = 96
/** Props are obstacles: free space kept between two colliders (the player is a 6 px circle). */
export const PROP_GAP = 20
/** Minimum distance between two props' pivots. */
export const PROP_SPACING = 40

/** Integer lattice hash → [0, 1) for (ix, iy), seed and salt. */
export function latticeHash(ix: number, iy: number, seed: number, salt: number): number {
  let h = (Math.imul(ix, 0x27d4eb2d) ^ Math.imul(iy, 0x165667b1) ^ Math.imul(seed + salt * 0x9e3779b9, 0x85ebca6b)) >>> 0
  h = Math.imul(h ^ (h >>> 15), 0x2c1b3c6d) >>> 0
  h = Math.imul(h ^ (h >>> 12), 0x297a2d39) >>> 0
  return ((h ^ (h >>> 15)) >>> 0) / 4294967296
}

/** The 8 chunks round a chunk, as offsets. */
export const NEIGHBOURS: readonly (readonly [number, number])[] = [[-1, -1], [0, -1], [1, -1], [-1, 0], [1, 0], [-1, 1], [0, 1], [1, 1]]

/**
 * Structures of two neighbouring chunks that come too close: the one in the chunk that outranks the other stays. A
 * seeded hash per chunk (ties by position), so the outcome is the same from either side and needs no recursion.
 */
export function chunkOutranks(ax: number, ay: number, bx: number, by: number, seed: number, salt: number): boolean {
  const a = latticeHash(ax, ay, seed, salt)
  const b = latticeHash(bx, by, seed, salt)
  return a !== b ? a > b : ay !== by ? ay < by : ax < bx
}

/** Memoises a pure per-chunk function of (cx, cy, seed); the cache is dropped when it grows past `max` entries. */
export function chunkMemo<T>(fn: (cx: number, cy: number, seed: number) => T, max = 512): (cx: number, cy: number, seed: number) => T {
  const cache = new Map<string, T>()
  return (cx, cy, seed) => {
    const key = `${seed},${cx},${cy}`
    const hit = cache.get(key)
    if (hit !== undefined) return hit
    const v = fn(cx, cy, seed)
    if (cache.size >= max) cache.clear()
    cache.set(key, v)
    return v
  }
}

/** An axis-aligned ellipse (a circle when rx = ry). */
export interface Ellipse {
  x: number
  y: number
  rx: number
  ry: number
}

/** Do two ellipses come closer than `gap` px? (each grown by the other's radii plus the gap, per axis) */
export function ellipsesClash(a: Ellipse, b: Ellipse, gap: number): boolean {
  return ((a.x - b.x) / (a.rx + b.rx + gap)) ** 2 + ((a.y - b.y) / (a.ry + b.ry + gap)) ** 2 < 1
}

/** A footprint for the layout rules: an `Ellipse`, or with `rect` an axis-aligned box `rx` × `ry` either side of its centre. */
export interface Shape extends Ellipse {
  rect?: boolean
}

/**
 * Do two footprints come closer than `gap` px? Box to box and box to circle are exact; a box against an ellipse
 * measures to the ellipse's bounding box (never closer than the real gap); two round shapes use `ellipsesClash`.
 */
export function shapesClash(a: Shape, b: Shape, gap: number): boolean {
  if (!a.rect && !b.rect) return ellipsesClash(a, b, gap)
  const round = a.rect ? (b.rect ? null : b) : a
  const box = a.rect ? a : b
  if (round && round.rx === round.ry) {
    return Math.hypot(Math.max(0, Math.abs(round.x - box.x) - box.rx), Math.max(0, Math.abs(round.y - box.y) - box.ry)) < round.rx + gap
  }
  return Math.hypot(Math.max(0, Math.abs(a.x - b.x) - a.rx - b.rx), Math.max(0, Math.abs(a.y - b.y) - a.ry - b.ry)) < gap
}

/** Distance from (x, y) to a footprint's edge: exact for boxes and circles, a lower bound for ellipses (0 or less inside). */
export function shapeDistance(s: Shape, x: number, y: number): number {
  if (s.rect) return Math.hypot(Math.max(0, Math.abs(x - s.x) - s.rx), Math.max(0, Math.abs(y - s.y) - s.ry))
  return Math.hypot(x - s.x, y - s.y) - Math.max(s.rx, s.ry)
}

/** Is (x, y) inside a footprint grown by `grow` px on each axis? */
export function inShape(s: Shape, x: number, y: number, grow = 0): boolean {
  if (s.rect) return Math.abs(x - s.x) < s.rx + grow && Math.abs(y - s.y) < s.ry + grow
  return ((x - s.x) / (s.rx + grow)) ** 2 + ((y - s.y) / (s.ry + grow)) ** 2 < 1
}
