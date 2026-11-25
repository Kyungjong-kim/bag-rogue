import { createRandom } from '../../../core/rng'
import type { Palette, Sprite } from '../grid'
import { PALETTE_0X72 as C } from '../gen/0x72'

/**
 * 숲길 (meadow) floor, drawn in layers (spec §8), 0x72 palette only:
 * 1. base: near-plain 16×16 grass tiles laid at random (seamless: every mark stays 1 px inside its tile)
 * 2. patches: lush-grass swards (under) and bare-earth shapes (paths), edges dissolving in ordered dither; a path's
 *    `_fill` is its solid middle, drawn after all patches so overlapping paths merge instead of showing rims
 * 3. decals: small tufts, sprouts, flowers, pebbles, a twig and a leaf
 * 4. props: tree, stump and rock with the #222222 outline, lit from the top left; pivot = bottom centre
 *
 * a outline · d grass (base) · b grass dark · h grass muted light · g/l/m grass greens · q/n/o/e earth ·
 * y/w/r/k/f flower colours · z/A/t/u/v wood · j/s/c/x stone
 */
const P: Palette = {
  a: C.a, d: C.Z, b: C.W, h: C.Y, g: C.Q, l: C.l, m: C.m,
  q: C.q, n: C.n, o: C.o, e: C.D,
  y: C.b, w: C.c, r: C.j, k: C.C, f: C.B,
  z: C.z, A: C.A, t: C['%'], u: C.N, v: C['$'],
  j: C['#'], s: C.P, c: C.S, x: C.d,
}

type Rand = () => number

class Grid {
  readonly px: string[][]
  constructor(readonly w: number, readonly h: number, fill = '.') {
    this.px = Array.from({ length: h }, () => Array<string>(w).fill(fill))
  }
  get(x: number, y: number): string {
    return this.px[y]?.[x] ?? '.'
  }
  set(x: number, y: number, ch: string): void {
    const row = this.px[y]
    if (row && x >= 0 && x < this.w) row[x] = ch
  }
  rows(): string[] {
    return this.px.map((r) => r.join(''))
  }
}

const int = (r: Rand, lo: number, hi: number): number => lo + Math.floor(r() * (hi - lo + 1))

/** Boolean mask helpers. */
type Mask = boolean[][]
const maskOf = (w: number, h: number, inside: (x: number, y: number) => boolean): Mask =>
  Array.from({ length: h }, (_, y) => Array.from({ length: w }, (_, x) => inside(x, y)))
const at = (m: Mask, x: number, y: number): boolean => m[y]?.[x] ?? false
const n4 = (m: Mask, x: number, y: number): number => +at(m, x - 1, y) + +at(m, x + 1, y) + +at(m, x, y - 1) + +at(m, x, y + 1)

/** Drops lone pixels and fills single-pixel notches so edges stay soft but not noisy. */
function tidy(m: Mask, passes = 2): Mask {
  let cur = m
  for (let p = 0; p < passes; p++) {
    const src = cur
    cur = src.map((row, y) => row.map((v, x) => (v ? n4(src, x, y) >= 2 : n4(src, x, y) >= 3)))
  }
  return cur
}

/** Smooth value noise in [-1, 1] on a `cell`-px lattice. */
function valueNoise(r: Rand, w: number, h: number, cell: number): (x: number, y: number) => number {
  const gw = Math.ceil(w / cell) + 2
  const gh = Math.ceil(h / cell) + 2
  const v = Array.from({ length: gw * gh }, () => r() * 2 - 1)
  const g = (i: number, j: number): number => v[j * gw + i] ?? 0
  const s = (t: number): number => t * t * (3 - 2 * t)
  return (x, y) => {
    const fx = x / cell
    const fy = y / cell
    const i = Math.floor(fx)
    const j = Math.floor(fy)
    const tx = s(fx - i)
    const ty = s(fy - j)
    const top = g(i, j) * (1 - tx) + g(i + 1, j) * tx
    const bot = g(i, j + 1) * (1 - tx) + g(i + 1, j + 1) * tx
    return top * (1 - ty) + bot * ty
  }
}

// ---------------------------------------------------------------- layer 1: base grass

/** Tiny marks on the base: muted light blades over a dark root, or a single dark speck. */
const BASE_MARKS: readonly (readonly string[])[] = [['h', 'b'], ['h.', '.b'], ['.h', 'b.'], ['b'], ['h']]

function baseTile(n: number): Sprite {
  const r = createRandom(0x9a55 + n * 7919)
  const g = new Grid(16, 16, 'd')
  const marks = [3, 2, 2, 1][n] ?? 2
  const used: [number, number][] = []
  for (let i = 0, tries = 0; i < marks && tries < 60; tries++) {
    const art = BASE_MARKS[int(r, 0, BASE_MARKS.length - 1)] ?? ['b']
    const w = art[0]?.length ?? 1
    const x = int(r, 1, 15 - w)
    const y = int(r, 1, 15 - art.length)
    if (used.some(([ux, uy]) => Math.abs(ux - x) < 4 && Math.abs(uy - y) < 4)) continue
    used.push([x, y])
    art.forEach((row, dy) => [...row].forEach((ch, dx) => ch !== '.' && g.set(x + dx, y + dy, ch)))
    i++
  }
  return { palette: P, rows: g.rows() }
}

// ---------------------------------------------------------------- layer 2: earth patches

/** Patch kinds and their sizes (must match `FLOOR_SETS.meadow.patches` in battle/fieldDeco). */
export const MEADOW_PATCH_SIZES = { dirt_s: [24, 16], dirt_m: [36, 22], dirt_l: [48, 30], dirt_xl: [64, 40] } as const
export const MEADOW_LUSH_SIZES = { lush_m: [56, 32], lush_l: [80, 44], lush_xl: [104, 56] } as const

/** 4×4 ordered-dither thresholds in [0, 1): edges dissolve in the chunky checker steps pixel art uses. */
const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5].map((v) => (v + 0.5) / 16)
const bayer = (x: number, y: number): number => BAYER[(y % 4) * 4 + (x % 4)] ?? 0.5

/** Distance field of a lumpy flattened blob: 1 at its soft outer edge, which stays inside the box (minus margin). */
function patchField(r: Rand, w: number, h: number, margin: number): (x: number, y: number) => number {
  const W = w / 2 - margin
  const H = h / 2 - margin
  const lobes: [number, number, number, number][] = [[w / 2, h / 2, W * 0.92, H * 0.9]]
  const extra = int(r, 2, 4)
  for (let i = 0; i < extra; i++) {
    const rx = W * (0.45 + r() * 0.25)
    const ry = H * (0.5 + r() * 0.25)
    lobes.push([margin + rx + r() * (w - 2 * margin - 2 * rx), margin + ry + r() * (h - 2 * margin - 2 * ry), rx, ry])
  }
  const noise = valueNoise(r, w, h, Math.max(4, Math.round(w / 8)))
  return (x, y) => {
    const d = Math.min(...lobes.map(([cx, cy, rx, ry]) => Math.hypot((x + 0.5 - cx) / rx, (y + 0.5 - cy) / ry)))
    return d * (1 + noise(x, y) * 0.12) + 0.12
  }
}

/** Core (solid) and edge (dithered) masks of a patch: the edge band spans field values [inner, outer). */
function patchMasks(f: (x: number, y: number) => number, w: number, h: number, inner: number, outer: number): { core: Mask; all: Mask } {
  const core = tidy(maskOf(w, h, (x, y) => f(x, y) < inner))
  const all = maskOf(w, h, (x, y) => at(core, x, y) || (f(x, y) < outer && bayer(x, y) < (outer - f(x, y)) / (outer - inner)))
  return { core, all }
}

/** Bare earth: solid trodden middle, edge crumbling into the grass in dither steps, shaded far lip, a few stones. */
function earthPatch(kind: keyof typeof MEADOW_PATCH_SIZES, seed: number): { full: Sprite; fill: Sprite } {
  const [w, h] = MEADOW_PATCH_SIZES[kind]
  const r = createRandom(seed)
  const f = patchField(r, w, h, 1)
  const { core, all } = patchMasks(f, w, h, 0.82, 1)
  const tone = valueNoise(r, w, h, 6)
  const g = new Grid(w, h)
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if (!at(all, x, y)) continue
      let ch = 'n'
      if (at(core, x, y) && !at(core, x, y - 1)) ch = 'q'
      else if (!at(core, x, y)) ch = r() < 0.3 ? 'q' : 'n'
      else if (tone(x, y) > 0.3 && r() < 0.12) ch = 'o'
      else if (r() < 0.025) ch = 'q'
      g.set(x, y, ch)
    }
  }
  // stones: light top, dark underside
  const stones = Math.round((w * h) / 450)
  for (let i = 0; i < stones; i++) {
    const x = int(r, 2, w - 3)
    const y = int(r, 2, h - 3)
    if (n4(core, x, y) < 4 || n4(core, x, y + 1) < 4) continue
    g.set(x, y, r() < 0.5 ? 'e' : 'o')
    g.set(x, y + 1, 'q')
  }
  const fill = new Grid(w, h)
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (at(core, x, y) && n4(core, x, y) === 4 && at(core, x, y - 2)) fill.set(x, y, g.get(x, y))
  return { full: { palette: P, rows: g.rows() }, fill: { palette: P, rows: fill.rows() } }
}

/** Lush grass: a lighter sward that thins out into the base in dither steps, blade marks inside. */
function lushPatch(kind: keyof typeof MEADOW_LUSH_SIZES, seed: number): Sprite {
  const [w, h] = MEADOW_LUSH_SIZES[kind]
  const r = createRandom(seed)
  const f = patchField(r, w, h, 2)
  const { core, all } = patchMasks(f, w, h, 0.6, 1)
  const g = new Grid(w, h)
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if (!at(all, x, y)) continue
      g.set(x, y, at(core, x, y) && r() < 0.08 ? 'g' : 'h')
    }
  }
  // blades: a light tip over a dark root, here and there inside the sward
  for (let i = 0; i < (w * h) / 60; i++) {
    const x = int(r, 1, w - 2)
    const y = int(r, 2, h - 2)
    if (!at(core, x, y) || !at(core, x, y - 1)) continue
    g.set(x, y - 1, 'l')
    g.set(x, y, 'g')
  }
  return { palette: P, rows: g.rows() }
}

// ---------------------------------------------------------------- layer 3: decals

/** Small scattered sprites; sizes are read from the grids by battle/fieldDeco's tests. */
const DECALS: Readonly<Record<string, readonly string[]>> = {
  tuft_a: [
    '.m...',
    '.l.m.',
    'gl.l.',
    'bglgb',
  ],
  tuft_b: [
    '..m..m.',
    'm.l.ml.',
    'l.gl.lm',
    '.lgggl.',
    'bbbbbbb',
  ],
  tuft_c: [
    'l..',
    '.gl',
    'bgb',
  ],
  sprout_a: [
    'mm.mm',
    '.lml.',
    '..g..',
    '.bbb.',
  ],
  sprout_b: [
    '.mm',
    'ml.',
    '.g.',
    'bb.',
  ],
  flower_y: [
    '.y...',
    'yfy.y',
    '.yg.l',
    '.lgb.',
  ],
  flower_w: [
    '.w..',
    'wyw.',
    '.w.w',
    '.l.g',
    '.bb.',
  ],
  flower_r: [
    '...r.',
    '.r.l.',
    'ryr.l',
    '.l.lb',
    '.bb..',
  ],
  pebble_a: [
    '.aa.',
    'acsa',
    'asja',
    '.aa.',
  ],
  pebble_b: [
    '.aa....',
    'axsa.a.',
    'assjaca',
    '.aaa.a.',
  ],
  twig: [
    '.....aa',
    'aaaaauA',
    'auAzza.',
    '.aaaa..',
  ],
  leaf: [
    '.aa.',
    'afAa',
    'aAza',
    '.aa.',
  ],
}

// ---------------------------------------------------------------- layer 4: props

type Lobe = readonly [cx: number, cy: number, rx: number, ry: number]

/** The lobe a pixel sits deepest in, and its normalised offset from that lobe's centre. */
function deepest(lobes: readonly Lobe[], x: number, y: number): { d: number; nx: number; ny: number } {
  let best = { d: Infinity, nx: 0, ny: 0 }
  for (const [cx, cy, rx, ry] of lobes) {
    const nx = (x + 0.5 - cx) / rx
    const ny = (y + 0.5 - cy) / ry
    const d = nx * nx + ny * ny
    if (d < best.d) best = { d, nx, ny }
  }
  return best
}

/** Paints a shaded, outlined blob: `ramp` light → dark by how much each pixel faces the top-left light. */
function shadedBlob(g: Grid, lobes: readonly Lobe[], ramp: readonly string[], cuts: readonly number[], tilt = 0, clip?: (x: number, y: number) => boolean): void {
  const m = tidy(maskOf(g.w, g.h, (x, y) => (clip ? clip(x, y) : true) && deepest(lobes, x, y).d < 1), 1)
  for (let y = 0; y < g.h; y++) {
    for (let x = 0; x < g.w; x++) {
      if (!at(m, x, y)) continue
      const { nx, ny } = deepest(lobes, x, y)
      const v = -(nx * 0.55 + ny * 0.85) - tilt * (y / g.h - 0.5) + (bayer(x, y) - 0.5) * 0.3
      const i = cuts.findIndex((c) => v > c)
      g.set(x, y, ramp[i === -1 ? ramp.length - 1 : i] ?? 'a')
    }
  }
  for (let y = 0; y < g.h; y++) for (let x = 0; x < g.w; x++) if (!at(m, x, y) && n4(m, x, y) > 0) g.set(x, y, 'a')
}

function ellipse(g: Grid, cx: number, cy: number, rx: number, ry: number, ch: string): void {
  for (let y = 0; y < g.h; y++) for (let x = 0; x < g.w; x++) if (((x + 0.5 - cx) / rx) ** 2 + ((y + 0.5 - cy) / ry) ** 2 < 1) g.set(x, y, ch)
}

function tree(): Sprite {
  const g = new Grid(32, 40)
  ellipse(g, 16, 37.5, 11, 2.6, 'b')
  // trunk with a root flare, lit on the left
  const trunk = maskOf(32, 40, (x, y) => (y >= 24 && y <= 37 && x >= 14 && x <= 18) || (y >= 35 && y <= 37 && x >= 13 && x <= 19) || (y === 37 && (x === 12 || x === 20)))
  for (let y = 0; y < 40; y++) {
    for (let x = 0; x < 32; x++) {
      if (at(trunk, x, y)) g.set(x, y, x <= 14 ? 'A' : x >= 18 ? 'q' : (x + y * 3) % 7 === 0 ? 'q' : 'z')
      else if (n4(trunk, x, y) > 0) g.set(x, y, 'a')
    }
  }
  const lobes: Lobe[] = [[16, 14, 11, 9.5], [8.5, 18, 6.5, 6], [23.5, 18, 6.5, 6], [11.5, 8.5, 7, 6.5], [20.5, 8, 7, 6.5], [16, 21.5, 8, 5]]
  shadedBlob(g, lobes, ['m', 'l', 'g', 'd'], [0.75, 0.15, -0.5], 1.1, (x, y) => x >= 1 && x <= 30 && y >= 1 && y <= 28)
  return { palette: P, rows: g.rows() }
}

const ROCK = [
  '................',
  '.....aaaaa......',
  '....acccxsaa....',
  '...acxccsssaa...',
  '..acccssssssja..',
  '.acssssssjsssja.',
  '.acsssssjjssjja.',
  '.asssssjjjsjjja.',
  '.ajsssjjjjjjjja.',
  '..ajjjjjjjjjja..',
  '.bbaaaaaaaaaabb.',
  '..bbbbbbbbbbbb..',
]

function rock(): Sprite {
  return { palette: P, rows: ROCK }
}

const STUMP = [
  '...aaaaaaaa...',
  '..auuuuuuuua..',
  '.auttttttttua.',
  '.autuuuuuutua.',
  '.avuuuuuuuuqa.',
  '.avvzzzzzzqqa.',
  '.avzzzqzzzzqa.',
  'avvzzzzzqzzqqa',
  'avzaazzzzaazqa',
  '.aa..aaaa..aa.',
]

function stump(): Sprite {
  return { palette: P, rows: STUMP }
}

// ---------------------------------------------------------------- set

const PATCHES = Object.fromEntries(
  (Object.keys(MEADOW_PATCH_SIZES) as (keyof typeof MEADOW_PATCH_SIZES)[]).flatMap((kind, i) => {
    const { full, fill } = earthPatch(kind, 0xd147 + i * 104729)
    return [[`meadow_patch_${kind}`, full], [`meadow_patch_${kind}_fill`, fill]] as [string, Sprite][]
  }),
)

const LUSH = Object.fromEntries(
  (Object.keys(MEADOW_LUSH_SIZES) as (keyof typeof MEADOW_LUSH_SIZES)[]).map((kind, i) => [`meadow_patch_${kind}`, lushPatch(kind, 0x1a5 + i * 7177)]),
)

/** Texture keys: `meadow_base_{0..3}`, `meadow_patch_{kind}[_fill]`, `meadow_decal_{kind}`, `meadow_prop_{kind}`. */
export const SPRITES_FOREST: Readonly<Record<string, Sprite>> = {
  ...Object.fromEntries([0, 1, 2, 3].map((n) => [`meadow_base_${n}`, baseTile(n)])),
  ...LUSH,
  ...PATCHES,
  ...Object.fromEntries(Object.entries(DECALS).map(([k, rows]) => [`meadow_decal_${k}`, { palette: P, rows: [...rows] }])),
  meadow_prop_tree: tree(),
  meadow_prop_stump: stump(),
  meadow_prop_rock: rock(),
}
