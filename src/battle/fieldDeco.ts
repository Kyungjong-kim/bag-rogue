import { createRandom, hashSeed } from '../core/rng'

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
/** The dirt mask carries a 1 px apron around the chunk, so a painter can see its neighbours' edge pixels. */
export const DIRT_SPAN = FIELD_CHUNK + 2

export type FloorSet = 'meadow'

type Size = readonly [w: number, h: number]

/** A circle relative to a prop's pivot (bottom centre). */
export interface Collider {
  dx: number
  dy: number
  r: number
}

export interface FloorSetDef {
  /** Relative weights of the base tiles `${set}_base_{i}`. */
  base: readonly number[]
  /** Lush grass patches under everything else. Texture `${set}_patch_${kind}`. */
  patches: { kinds: Readonly<Record<string, { size: Size; weight: number }>>; count: readonly number[] }
  /** Winding dirt trails in world space: contour of noise on a `cell` lattice, gated on/off by a coarser noise. */
  trails: { cell: number; gateCell: number; halfWidth: readonly [number, number] }
  /** Occasional bare clearings inside one chunk (weights of 0, 1… per chunk, radius ranges in px). */
  clearings: { count: readonly number[]; rx: readonly [number, number]; ry: readonly [number, number] }
  /** Decal kinds → sprite size. Texture `${set}_decal_${kind}`. */
  decals: Readonly<Record<string, Size>>
  /** Decal clusters: kinds drawn from, how many, how often the type is picked, and the keep chance on dirt. */
  clusters: readonly { kinds: readonly string[]; count: readonly [number, number]; weight: number; onDirt: number }[]
  decalCount: readonly [number, number]
  /** Prop kinds → sprite size and footprint collider. Texture `${set}_prop_${kind}`; the pivot is the bottom centre. */
  props: Readonly<Record<string, { size: Size; collider: Collider }>>
  /** A grove: `trees` of kind `kind` around one spot, with this chance per chunk. */
  grove: { kind: string; chance: number; trees: readonly [number, number] }
  /** Single props: kind weights, and weights of 0, 1, 2… per chunk. */
  scatter: { kinds: Readonly<Record<string, number>>; count: readonly number[] }
}

export const FLOOR_SETS: Readonly<Record<FloorSet, FloorSetDef>> = {
  meadow: {
    base: [5, 3, 2, 2],
    patches: {
      kinds: { lush_m: { size: [56, 32], weight: 2 }, lush_l: { size: [80, 44], weight: 2 }, lush_xl: { size: [104, 56], weight: 1 } },
      count: [1, 3, 3, 1],
    },
    trails: { cell: 300, gateCell: 520, halfWidth: [6, 10] },
    clearings: { count: [3, 2], rx: [22, 38], ry: [14, 24] },
    decals: {
      tuft_a: [6, 5], tuft_c: [4, 4], tuft_big: [9, 6], bush_a: [12, 8], bush_b: [10, 7],
      sprout_a: [5, 4], sprout_clump: [8, 4],
      flower_y: [5, 4], flower_w: [4, 5], flower_r: [5, 5], flowers_y: [9, 6], flowers_w: [8, 6], flowers_r: [7, 5],
      mushroom_r: [6, 6], mushrooms_b: [7, 5],
      pebble_a: [4, 3], pebble_b: [7, 4], twig: [7, 3], leaf: [4, 3], log: [14, 6],
    },
    clusters: [
      { kinds: ['tuft_a', 'tuft_c', 'tuft_big', 'tuft_a', 'sprout_a', 'sprout_clump'], count: [3, 7], weight: 6, onDirt: 0.15 },
      { kinds: ['bush_a', 'bush_b', 'tuft_big', 'tuft_a'], count: [2, 4], weight: 3, onDirt: 0.05 },
      { kinds: ['flowers_y', 'flower_y', 'flower_y', 'tuft_c'], count: [2, 5], weight: 1.5, onDirt: 0.1 },
      { kinds: ['flowers_w', 'flower_w', 'flower_w', 'tuft_c'], count: [2, 5], weight: 1.5, onDirt: 0.1 },
      { kinds: ['flowers_r', 'flower_r', 'tuft_c'], count: [2, 4], weight: 1, onDirt: 0.1 },
      { kinds: ['mushroom_r', 'mushrooms_b', 'tuft_c'], count: [1, 3], weight: 1, onDirt: 0.1 },
      { kinds: ['pebble_a', 'pebble_b', 'twig', 'leaf', 'log'], count: [1, 3], weight: 2, onDirt: 0.6 },
    ],
    decalCount: [55, 85],
    props: {
      tree: { size: [32, 40], collider: { dx: 0, dy: -4, r: 5 } },
      rock: { size: [16, 12], collider: { dx: 0, dy: -6, r: 7 } },
      stump: { size: [14, 10], collider: { dx: 0, dy: -4, r: 6 } },
    },
    grove: { kind: 'tree', chance: 0.5, trees: [2, 4] },
    scatter: { kinds: { rock: 3, stump: 2, tree: 1 }, count: [2, 4, 3, 1] },
  },
}

/** Patches and decals are placed by their top-left corner; props by their pivot (bottom centre). Chunk-local px. */
export interface Placed {
  kind: string
  x: number
  y: number
  flip: boolean
}

export interface PlacedProp {
  kind: string
  x: number
  y: number
  collider: Collider
}

/** A bare clearing: up to three overlapping ellipses (chunk-local px), always inside the chunk. */
export interface Clearing {
  lobes: { x: number; y: number; rx: number; ry: number }[]
}

export interface ChunkLayout {
  /** FIELD_TILES × FIELD_TILES base tile indices, row-major. */
  base: number[]
  /** Lush grass, drawn on the base. The dirt layer (dirtMask) goes on top of these, then decals, then props. */
  patches: Placed[]
  clearings: Clearing[]
  decals: Placed[]
  props: PlacedProp[]
}

/** A prop collider in world px. */
export interface WorldCollider {
  x: number
  y: number
  r: number
}

type Rand = () => number
const int = (r: Rand, lo: number, hi: number): number => lo + Math.floor(r() * (hi - lo + 1))
const clamp = (v: number, lo: number, hi: number): number => Math.min(Math.max(v, lo), hi)

function weighted(r: Rand, weights: readonly number[]): number {
  let t = r() * weights.reduce((a, b) => a + b, 0)
  for (let i = 0; i < weights.length; i++) {
    t -= weights[i] ?? 0
    if (t < 0) return i
  }
  return weights.length - 1
}

const pick = <T>(r: Rand, items: readonly T[]): T => items[Math.floor(r() * items.length)] as T

/** Integer lattice hash → [0, 1). */
function hash(ix: number, iy: number, seed: number, salt: number): number {
  let h = (Math.imul(ix, 0x27d4eb2d) ^ Math.imul(iy, 0x165667b1) ^ Math.imul(seed + salt * 0x9e3779b9, 0x85ebca6b)) >>> 0
  h = Math.imul(h ^ (h >>> 15), 0x2c1b3c6d) >>> 0
  h = Math.imul(h ^ (h >>> 12), 0x297a2d39) >>> 0
  return ((h ^ (h >>> 15)) >>> 0) / 4294967296
}

/** Smooth value noise in [-1, 1] over world px, on a `cell` lattice. */
function noise(x: number, y: number, cell: number, seed: number, salt: number): number {
  const fx = x / cell
  const fy = y / cell
  const ix = Math.floor(fx)
  const iy = Math.floor(fy)
  const tx = fx - ix
  const ty = fy - iy
  const sx = tx * tx * (3 - 2 * tx)
  const sy = ty * ty * (3 - 2 * ty)
  const a = hash(ix, iy, seed, salt)
  const b = hash(ix + 1, iy, seed, salt)
  const c = hash(ix, iy + 1, seed, salt)
  const d = hash(ix + 1, iy + 1, seed, salt)
  return ((a * (1 - sx) + b * sx) * (1 - sy) + (c * (1 - sx) + d * sx) * sy) * 2 - 1
}

/** Signed distance (px) to the nearest trail edge at a world point: negative on the trail. */
function trailDistance(def: FloorSetDef, wx: number, wy: number, seed: number): number {
  const { cell, gateCell, halfWidth } = def.trails
  // a little domain warp so the contours wander instead of following the lattice
  const warp = (x: number, y: number): number =>
    noise(x + noise(x, y, cell / 2, seed, 11) * cell * 0.18, y + noise(x, y, cell / 2, seed, 12) * cell * 0.18, cell, seed, 10)
  const n = warp(wx, wy)
  const gx = (warp(wx + 1.5, wy) - warp(wx - 1.5, wy)) / 3
  const gy = (warp(wx, wy + 1.5) - warp(wx, wy - 1.5)) / 3
  const dist = Math.abs(n) / Math.max(Math.hypot(gx, gy), 0.7 / cell)
  // the gate fades trails in and out, so they end in the grass instead of crossing the whole field
  const on = clamp((noise(wx, wy, gateCell, seed, 13) + 0.05) / 0.35, 0, 1)
  const hw = on * (halfWidth[0] + (halfWidth[1] - halfWidth[0]) * (noise(wx, wy, 90, seed, 14) * 0.5 + 0.5))
  return dist - hw + (1 - on) * 4
}

function clearingDistance(clearings: readonly Clearing[], x: number, y: number): number {
  let best = Infinity
  for (const c of clearings) {
    for (const l of c.lobes) best = Math.min(best, (Math.hypot((x - l.x) / l.rx, (y - l.y) / l.ry) - 1) * Math.min(l.rx, l.ry))
  }
  return best
}

/** Signed distance to dirt (trails and this chunk's clearings) at a chunk-local point. */
function dirtDistance(def: FloorSetDef, cx: number, cy: number, seed: number, clearings: readonly Clearing[], x: number, y: number): number {
  return Math.min(trailDistance(def, cx * FIELD_CHUNK + x, cy * FIELD_CHUNK + y, seed), clearingDistance(clearings, x, y))
}

const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5]

/**
 * The dirt layer of chunk (cx, cy) as DIRT_SPAN² cells (1 px apron on every side; index (y + 1) * DIRT_SPAN + x + 1):
 * 0 grass · 1 edge · 2 dirt · 3 trodden middle. Trails are a world-space field, so they continue across chunks.
 */
export function dirtMask(set: FloorSet, cx: number, cy: number, seed: number): Uint8Array {
  const def = FLOOR_SETS[set]
  const { clearings } = chunkLayout(set, cx, cy, seed)
  // the trail field is smooth: sample it every 4 px and interpolate
  const STEP = 4
  const n = Math.ceil(DIRT_SPAN / STEP) + 1
  const lattice = new Float32Array(n * n)
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) lattice[j * n + i] = trailDistance(def, cx * FIELD_CHUNK - 1 + i * STEP, cy * FIELD_CHUNK - 1 + j * STEP, seed)
  const out = new Uint8Array(DIRT_SPAN * DIRT_SPAN)
  for (let j = 0; j < DIRT_SPAN; j++) {
    for (let i = 0; i < DIRT_SPAN; i++) {
      const fi = i / STEP
      const fj = j / STEP
      const i0 = Math.floor(fi)
      const j0 = Math.floor(fj)
      const tx = fi - i0
      const ty = fj - j0
      const v = (a: number, b: number): number => lattice[b * n + a] ?? 99
      const trail = (v(i0, j0) * (1 - tx) + v(i0 + 1, j0) * tx) * (1 - ty) + (v(i0, j0 + 1) * (1 - tx) + v(i0 + 1, j0 + 1) * tx) * ty
      const x = i - 1
      const y = j - 1
      const wx = cx * FIELD_CHUNK + x
      const wy = cy * FIELD_CHUNK + y
      const s = Math.min(trail, clearingDistance(clearings, x, y)) + noise(wx, wy, 5, seed, 15) * 1.2 + noise(wx, wy, 14, seed, 16) * 2.5
      const crumb = (BAYER[(((wy % 4) + 4) % 4) * 4 + (((wx % 4) + 4) % 4)] ?? 0) / 16
      out[j * DIRT_SPAN + i] = s < -5 ? 3 : s < -0.8 ? 2 : s < 0 || (s < 0.8 && crumb < 0.25) ? 1 : 0
    }
  }
  return out
}

/** Decoration of chunk (cx, cy): deterministic for the same set, chunk and seed. */
export function chunkLayout(set: FloorSet, cx: number, cy: number, seed: number): ChunkLayout {
  const def = FLOOR_SETS[set]
  const r = createRandom(hashSeed(seed, cx, cy, 0xf1e1d))
  const base = Array.from({ length: FIELD_TILES * FIELD_TILES }, () => weighted(r, def.base))

  const patches: Placed[] = []
  const kinds = Object.keys(def.patches.kinds)
  const nPatches = weighted(r, def.patches.count)
  for (let i = 0; i < nPatches; i++) {
    const kind = kinds[weighted(r, kinds.map((k) => def.patches.kinds[k]?.weight ?? 0))] ?? kinds[0] ?? ''
    const [w, h] = def.patches.kinds[kind]?.size ?? [0, 0]
    patches.push({ kind, x: int(r, 0, FIELD_CHUNK - w), y: int(r, 0, FIELD_CHUNK - h), flip: r() < 0.5 })
  }

  const clearings: Clearing[] = []
  const nClearings = weighted(r, def.clearings.count)
  for (let i = 0; i < nClearings; i++) {
    const rx = int(r, def.clearings.rx[0], def.clearings.rx[1])
    const ry = int(r, def.clearings.ry[0], def.clearings.ry[1])
    const x = int(r, rx + 12, FIELD_CHUNK - rx - 12)
    const y = int(r, ry + 12, FIELD_CHUNK - ry - 12)
    const lobes = [{ x, y, rx, ry }]
    for (let k = int(r, 1, 2); k > 0; k--) {
      const lrx = Math.round(rx * (0.45 + r() * 0.3))
      const lry = Math.round(ry * (0.45 + r() * 0.3))
      lobes.push({ x: x + Math.round((r() - 0.5) * (rx - lrx) * 2), y: y + Math.round((r() - 0.5) * (ry - lry) * 2), rx: lrx, ry: lry })
    }
    clearings.push({ lobes })
  }
  const dirt = (x: number, y: number): number => dirtDistance(def, cx, cy, seed, clearings, x, y)

  // props first, so decals can keep off their footprints
  const props: PlacedProp[] = []
  const tryProp = (kind: string, x: number, y: number): boolean => {
    const spec = def.props[kind]
    if (!spec) return false
    const { collider } = spec
    const px = Math.round(x)
    const py = Math.round(y)
    const fx = px + collider.dx
    const fy = py + collider.dy
    // the collider plus half the gap stays inside this chunk, so colliders of neighbouring chunks keep the gap too
    const m = collider.r + PROP_GAP / 2
    if (fx < m || fy < m || fx > FIELD_CHUNK - m || fy > FIELD_CHUNK - m) return false
    if (Math.hypot(cx * FIELD_CHUNK + fx, cy * FIELD_CHUNK + fy) - collider.r < PROP_SAFE_RADIUS) return false
    if (dirt(fx, fy) < collider.r + 3) return false
    const clear = props.every((p) => {
      const gap = Math.hypot(p.x + p.collider.dx - fx, p.y + p.collider.dy - fy) - p.collider.r - collider.r
      return Math.hypot(p.x - px, p.y - py) >= PROP_SPACING && gap >= PROP_GAP
    })
    if (clear) props.push({ kind, x: px, y: py, collider })
    return clear
  }
  if (r() < def.grove.chance) {
    const gx = int(r, 40, FIELD_CHUNK - 40)
    const gy = int(r, 50, FIELD_CHUNK - 20)
    const want = int(r, def.grove.trees[0], def.grove.trees[1])
    const first = props.length
    tryProp(def.grove.kind, gx, gy)
    // each new tree grows next to a random tree already in the grove, so groves clump instead of lining up
    for (let attempts = 0; props.length - first < want && attempts < 40; attempts++) {
      const at = props[first + Math.floor(r() * Math.max(1, props.length - first))] ?? { x: gx, y: gy }
      const a = r() * Math.PI * 2
      const d = PROP_SPACING + r() * 8
      tryProp(def.grove.kind, at.x + Math.cos(a) * d, at.y + Math.sin(a) * d * 0.75)
    }
  }
  const scatterKinds = Object.keys(def.scatter.kinds)
  const nScatter = weighted(r, def.scatter.count)
  for (let i = 0, attempts = 0; i < nScatter && attempts < 20; attempts++) {
    const kind = scatterKinds[weighted(r, scatterKinds.map((k) => def.scatter.kinds[k] ?? 0))] ?? 'rock'
    if (tryProp(kind, int(r, 16, FIELD_CHUNK - 16), int(r, 20, FIELD_CHUNK - 4))) i++
  }

  const decals: Placed[] = []
  const target = int(r, def.decalCount[0], def.decalCount[1])
  const boxes: [number, number, number, number][] = []
  const free = (x: number, y: number, w: number, h: number): boolean =>
    boxes.every(([bx, by, bw, bh]) => x > bx + bw || bx > x + w || y > by + bh || by > y + h) &&
    props.every((p) => Math.hypot(p.x + p.collider.dx - x - w / 2, p.y + p.collider.dy - y - h / 2) > p.collider.r + Math.max(w, h) / 2 + 2)
  for (let attempts = 0; decals.length < target && attempts < 160; attempts++) {
    const cluster = def.clusters[weighted(r, def.clusters.map((c) => c.weight))]
    if (!cluster) break
    const ccx = int(r, 10, FIELD_CHUNK - 10)
    const ccy = int(r, 10, FIELD_CHUNK - 10)
    const n = int(r, cluster.count[0], cluster.count[1])
    for (let k = 0; k < n && decals.length < target; k++) {
      const kind = pick(r, cluster.kinds)
      const [w, h] = def.decals[kind] ?? [0, 0]
      const spread = 8 + n * 3
      const x = Math.round(clamp(ccx + (r() + r() - 1) * spread - w / 2, 0, FIELD_CHUNK - w))
      const y = Math.round(clamp(ccy + (r() + r() - 1) * spread * 0.7 - h / 2, 0, FIELD_CHUNK - h))
      const s = dirt(x + w / 2, y + h / 2)
      // on dirt: kept now and then, and half as often down the trodden middle
      if (s < 2 && r() > cluster.onDirt * (s < -4 ? 0.5 : 1)) continue
      if (!free(x, y, w, h)) continue
      boxes.push([x, y, w, h])
      decals.push({ kind, x, y, flip: r() < 0.5 })
    }
  }
  return { base, patches, clearings, decals, props }
}

/** Prop colliders of chunk (cx, cy) in world px. */
export function propColliders(set: FloorSet, cx: number, cy: number, seed: number): WorldCollider[] {
  return chunkLayout(set, cx, cy, seed).props.map((p) => ({
    x: cx * FIELD_CHUNK + p.x + p.collider.dx,
    y: cy * FIELD_CHUNK + p.y + p.collider.dy,
    r: p.collider.r,
  }))
}

/** Is a chunk-local point on dirt (trail or clearing)? For tests and later gameplay hints. */
export function onDirt(set: FloorSet, cx: number, cy: number, seed: number, x: number, y: number): boolean {
  const def = FLOOR_SETS[set]
  return dirtDistance(def, cx, cy, seed, chunkLayout(set, cx, cy, seed).clearings, x, y) < 0
}
