import { createRandom, hashSeed } from '../core/rng'

/** The floor is cut into FIELD_CHUNK squares; each chunk's decoration comes from a seeded pure function. */
export const FIELD_CHUNK = 256
export const FIELD_TILE = 16
export const FIELD_TILES = FIELD_CHUNK / FIELD_TILE
/** No prop reaches within this distance of the world origin, so the start is clear. */
export const PROP_SAFE_RADIUS = 96
/** Props are obstacles: free space kept between two colliders (the player is a 6 px circle). */
export const PROP_GAP = 20
/** Minimum distance between two props' pivots. */
export const PROP_SPACING = 40

export type FloorSet = 'meadow'

type Size = readonly [w: number, h: number]
export type PatchGroup = 'under' | 'paths'

/** A circle relative to a prop's pivot (bottom centre). */
export interface Collider {
  dx: number
  dy: number
  r: number
}

export interface FloorSetDef {
  /** Relative weights of the base tiles `${set}_base_{i}`. */
  base: readonly number[]
  /**
   * Patch groups in draw order. `under` patches (lush grass) only break up the base; `paths` (bare earth) come in
   * overlapping pairs, thin out the decals, and have a `_fill` texture drawn after every patch so pairs merge.
   * Texture `${set}_patch_${kind}`.
   */
  patches: Readonly<Record<PatchGroup, { kinds: Readonly<Record<string, { size: Size; weight: number }>>; count: readonly number[] }>>
  /** Decal kinds → sprite size. Texture `${set}_decal_${kind}`. */
  decals: Readonly<Record<string, Size>>
  /** Decal clusters: kinds drawn from, how many, and how often the cluster type is picked. */
  clusters: readonly { kinds: readonly string[]; count: readonly [number, number]; weight: number; onPatch: number }[]
  /** Prop kinds → sprite size, weight and footprint collider. Texture `${set}_prop_${kind}`; the pivot is the bottom centre. */
  props: Readonly<Record<string, { size: Size; weight: number; collider: Collider }>>
  decalCount: readonly [number, number]
  /** Weights of 0, 1, 2… props per chunk. */
  propCount: readonly number[]
}

export const FLOOR_SETS: Readonly<Record<FloorSet, FloorSetDef>> = {
  meadow: {
    base: [5, 3, 2, 2],
    patches: {
      under: {
        kinds: { lush_m: { size: [56, 32], weight: 2 }, lush_l: { size: [80, 44], weight: 2 }, lush_xl: { size: [104, 56], weight: 1 } },
        count: [1, 3, 3, 1],
      },
      paths: {
        kinds: {
          dirt_s: { size: [24, 16], weight: 2 },
          dirt_m: { size: [36, 22], weight: 3 },
          dirt_l: { size: [48, 30], weight: 3 },
          dirt_xl: { size: [64, 40], weight: 3 },
        },
        count: [3, 4, 3],
      },
    },
    decals: {
      tuft_a: [5, 4], tuft_b: [7, 5], tuft_c: [3, 3], sprout_a: [5, 4], sprout_b: [3, 4],
      flower_y: [5, 4], flower_w: [4, 5], flower_r: [5, 5], pebble_a: [4, 4], pebble_b: [7, 4], twig: [7, 4], leaf: [4, 4],
    },
    clusters: [
      { kinds: ['tuft_a', 'tuft_b', 'tuft_c', 'tuft_c', 'sprout_a', 'sprout_b'], count: [2, 5], weight: 6, onPatch: 0.15 },
      { kinds: ['flower_y'], count: [2, 4], weight: 1, onPatch: 0.1 },
      { kinds: ['flower_w'], count: [2, 4], weight: 1, onPatch: 0.1 },
      { kinds: ['flower_r'], count: [1, 3], weight: 1, onPatch: 0.1 },
      { kinds: ['pebble_a', 'pebble_b', 'twig', 'leaf'], count: [1, 2], weight: 2, onPatch: 0.7 },
    ],
    props: {
      tree: { size: [32, 40], weight: 5, collider: { dx: 0, dy: -4, r: 5 } },
      rock: { size: [16, 12], weight: 3, collider: { dx: 0, dy: -6, r: 7 } },
      stump: { size: [14, 10], weight: 2, collider: { dx: 0, dy: -4, r: 6 } },
    },
    decalCount: [28, 42],
    propCount: [5, 6, 1],
  },
}

/** Patches and decals are placed by their top-left corner; props by their pivot (bottom centre). Chunk-local px. */
export interface Placed {
  kind: string
  x: number
  y: number
  flip: boolean
}

export interface PlacedPatch extends Placed {
  group: PatchGroup
}

export interface ChunkLayout {
  /** FIELD_TILES × FIELD_TILES base tile indices, row-major. */
  base: number[]
  /** Draw order: every patch's texture in array order, then the `_fill` of each `paths` patch. */
  patches: PlacedPatch[]
  decals: Placed[]
  props: PlacedProp[]
}

export interface PlacedProp {
  kind: string
  x: number
  y: number
  collider: Collider
}

/** A prop collider in world px. */
export interface WorldCollider {
  x: number
  y: number
  r: number
}

type Rand = () => number
const int = (r: Rand, lo: number, hi: number): number => lo + Math.floor(r() * (hi - lo + 1))

function weighted(r: Rand, weights: readonly number[]): number {
  let t = r() * weights.reduce((a, b) => a + b, 0)
  for (let i = 0; i < weights.length; i++) {
    t -= weights[i] ?? 0
    if (t < 0) return i
  }
  return weights.length - 1
}

const pick = <T>(r: Rand, items: readonly T[]): T => items[Math.floor(r() * items.length)] as T

/** Inside the ellipse inscribed in a patch's box? */
function onPatch(p: Placed, size: Size, x: number, y: number): boolean {
  const [w, h] = size
  return ((x - p.x - w / 2) / (w / 2)) ** 2 + ((y - p.y - h / 2) / (h / 2)) ** 2 < 0.8
}

/** Decoration of chunk (cx, cy): deterministic for the same set, chunk and seed. */
export function chunkLayout(set: FloorSet, cx: number, cy: number, seed: number): ChunkLayout {
  const def = FLOOR_SETS[set]
  const r = createRandom(hashSeed(seed, cx, cy, 0xf1e1d))
  const base = Array.from({ length: FIELD_TILES * FIELD_TILES }, () => weighted(r, def.base))

  const patches: PlacedPatch[] = []
  const sizeOf = (p: PlacedPatch): Size => def.patches[p.group].kinds[p.kind]?.size ?? [0, 0]
  for (const group of ['under', 'paths'] as const) {
    const { kinds, count } = def.patches[group]
    const names = Object.keys(kinds)
    const n = weighted(r, count)
    let prev: PlacedPatch | undefined
    for (let i = 0; i < n; i++) {
      const kind = names[weighted(r, names.map((k) => kinds[k]?.weight ?? 0))] ?? names[0] ?? ''
      const [w, h] = kinds[kind]?.size ?? [0, 0]
      let x: number
      let y: number
      if (prev && group === 'paths') {
        // the second path patch overlaps the first, so the pair reads as a short path or a wider clearing
        const [pw, ph] = sizeOf(prev)
        x = prev.x + pw / 2 + (r() < 0.5 ? -1 : 1) * pw * (0.35 + r() * 0.3) - w / 2
        y = prev.y + ph / 2 + (r() - 0.5) * ph * 0.9 - h / 2
      } else {
        x = int(r, 2, FIELD_CHUNK - w - 2)
        y = int(r, 2, FIELD_CHUNK - h - 2)
      }
      const placed: PlacedPatch = {
        kind,
        group,
        x: Math.round(Math.min(Math.max(x, 2), FIELD_CHUNK - w - 2)),
        y: Math.round(Math.min(Math.max(y, 2), FIELD_CHUNK - h - 2)),
        flip: r() < 0.5,
      }
      patches.push(placed)
      prev = placed
    }
  }
  const covered = (x: number, y: number): boolean => patches.some((p) => p.group === 'paths' && onPatch(p, sizeOf(p), x, y))

  const decals: Placed[] = []
  const target = int(r, def.decalCount[0], def.decalCount[1])
  const boxes: [number, number, number, number][] = []
  const free = (x: number, y: number, w: number, h: number): boolean => boxes.every(([bx, by, bw, bh]) => x > bx + bw || bx > x + w || y > by + bh || by > y + h)
  for (let attempts = 0; decals.length < target && attempts < 80; attempts++) {
    const cluster = def.clusters[weighted(r, def.clusters.map((c) => c.weight))]
    if (!cluster) break
    const ccx = int(r, 10, FIELD_CHUNK - 10)
    const ccy = int(r, 10, FIELD_CHUNK - 10)
    const n = int(r, cluster.count[0], cluster.count[1])
    for (let k = 0; k < n && decals.length < target; k++) {
      const kind = pick(r, cluster.kinds)
      const [w, h] = def.decals[kind] ?? [0, 0]
      const spread = 6 + n * 3
      const x = Math.round(Math.min(Math.max(ccx + (r() + r() - 1) * spread - w / 2, 0), FIELD_CHUNK - w))
      const y = Math.round(Math.min(Math.max(ccy + (r() + r() - 1) * spread * 0.7 - h / 2, 0), FIELD_CHUNK - h))
      if (covered(x + w / 2, y + h / 2) && r() > cluster.onPatch) continue
      if (!free(x, y, w, h)) continue
      boxes.push([x, y, w, h])
      decals.push({ kind, x, y, flip: r() < 0.5 })
    }
  }

  const props: PlacedProp[] = []
  const kinds = Object.keys(def.props)
  const nProps = weighted(r, def.propCount)
  for (let attempts = 0; props.length < nProps && attempts < 12; attempts++) {
    const kind = kinds[weighted(r, kinds.map((k) => def.props[k]?.weight ?? 0))] ?? 'rock'
    const spec = def.props[kind]
    if (!spec) continue
    const { collider } = spec
    // the collider plus half the gap stays inside this chunk, so colliders of neighbouring chunks keep the gap too
    const m = collider.r + PROP_GAP / 2
    const x = int(r, Math.ceil(m - collider.dx), Math.floor(FIELD_CHUNK - m - collider.dx))
    const y = int(r, Math.ceil(m - collider.dy), Math.floor(FIELD_CHUNK - m - collider.dy))
    const ox = cx * FIELD_CHUNK + x + collider.dx
    const oy = cy * FIELD_CHUNK + y + collider.dy
    if (Math.hypot(ox, oy) - collider.r < PROP_SAFE_RADIUS) continue
    const clear = props.every((p) => {
      const dist = Math.hypot(p.x + p.collider.dx - x - collider.dx, p.y + p.collider.dy - y - collider.dy)
      return Math.hypot(p.x - x, p.y - y) >= PROP_SPACING && dist - p.collider.r - collider.r >= PROP_GAP
    })
    if (clear) props.push({ kind, x, y, collider })
  }
  return { base, patches, decals, props }
}

/** Prop colliders of chunk (cx, cy) in world px. */
export function propColliders(set: FloorSet, cx: number, cy: number, seed: number): WorldCollider[] {
  return chunkLayout(set, cx, cy, seed).props.map((p) => ({
    x: cx * FIELD_CHUNK + p.x + p.collider.dx,
    y: cy * FIELD_CHUNK + p.y + p.collider.dy,
    r: p.collider.r,
  }))
}
