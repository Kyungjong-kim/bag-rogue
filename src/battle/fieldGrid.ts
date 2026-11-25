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
