import { createRandom } from '../../../core/rng'
import type { Palette, Sprite } from '../grid'
import { PALETTE_0X72 as C } from '../gen/0x72'

/**
 * 숲길 (meadow) floor, drawn in layers (spec §8), 0x72 palette only:
 * 1. base: near-plain 16×16 grass tiles laid at random (seamless: every mark stays 1 px inside its tile)
 * 2. lush-grass patches with crisp rims, then the chunk's dirt (trails and clearings) painted from a world-space mask
 * 3. decals: tufts, bushes, sprouts, flower clusters, mushrooms, pebbles, twigs, a log (no #222222 outline: walkable)
 * 4. props (obstacles): tree, stump and rock with the #222222 outline, lit from the top left; pivot = bottom centre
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

// ---------------------------------------------------------------- layer 2: lush grass and dirt

/** Lush patch sizes (must match `FLOOR_SETS.meadow.patches` in battle/fieldDeco). */
export const MEADOW_LUSH_SIZES = { lush_m: [56, 32], lush_l: [80, 44], lush_xl: [104, 56] } as const

/** 4×4 ordered-dither thresholds in [0, 1). */
const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5].map((v) => (v + 0.5) / 16)
const bayer = (x: number, y: number): number => BAYER[(((y % 4) + 4) % 4) * 4 + (((x % 4) + 4) % 4)] ?? 0.5

/** Distance field of a lumpy flattened blob: 1 at its outer edge, which stays inside the box (minus margin). */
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

/** Lush grass: a lighter sward with a crisp darker rim, clumps of blades standing up along its far edge. */
function lushPatch(kind: keyof typeof MEADOW_LUSH_SIZES, seed: number): Sprite {
  const [w, h] = MEADOW_LUSH_SIZES[kind]
  const r = createRandom(seed)
  const f = patchField(r, w, h, 4)
  const m = tidy(maskOf(w, h, (x, y) => f(x, y) < 0.95), 3)
  const g = new Grid(w, h)
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if (at(m, x, y)) g.set(x, y, n4(m, x, y) < 4 ? 'g' : r() < 0.012 ? 'g' : 'h')
    }
  }
  // blades inside: a light tip over a darker root
  for (let i = 0; i < (w * h) / 70; i++) {
    const x = int(r, 1, w - 2)
    const y = int(r, 2, h - 2)
    if (n4(m, x, y) < 4 || n4(m, x, y - 1) < 4) continue
    g.set(x, y - 1, r() < 0.15 ? 'm' : 'l')
    g.set(x, y, 'g')
  }
  // clumps of 2–4 blades standing over the far edge, a clustered shadow under the near edge
  let clump = 0
  for (let x = 0; x < w; x++) {
    if (clump === 0 && r() < 0.18) clump = int(r, 2, 4)
    const top = Array.from({ length: h }, (_, y) => y).find((y) => at(m, x, y))
    if (top !== undefined && clump > 0) {
      const tall = clump === 1 ? 1 : int(r, 1, 3)
      for (let k = 1; k <= tall; k++) g.set(x, top - k, k === tall ? 'l' : 'g')
      clump--
    }
  }
  let shade = 0
  for (let x = 0; x < w; x++) {
    if (shade === 0 && r() < 0.25) shade = int(r, 2, 6)
    if (shade === 0) continue
    shade--
    for (let y = h - 1; y > 0; y--) {
      if (at(m, x, y - 1) && !at(m, x, y)) {
        g.set(x, y, 'b')
        break
      }
    }
  }
  return { palette: P, rows: g.rows() }
}

/** World-pixel hash → [0, 1), so dirt texture continues across chunk edges. */
function pixelHash(x: number, y: number, salt: number): number {
  let h = (Math.imul(x, 0x27d4eb2d) ^ Math.imul(y, 0x165667b1) ^ Math.imul(salt, 0x85ebca6b)) >>> 0
  h = Math.imul(h ^ (h >>> 15), 0x2c1b3c6d) >>> 0
  h = Math.imul(h ^ (h >>> 12), 0x297a2d39) >>> 0
  return ((h ^ (h >>> 15)) >>> 0) / 4294967296
}

/**
 * Paints a chunk's dirt mask (battle/fieldDeco `dirtMask`: span × span cells with a 1 px apron; 0 grass · 1 edge ·
 * 2 dirt · 3 trodden middle) as a chunk-sized sprite: shaded far lip, darker crumbly edge, specks and small stones.
 */
export function paintMeadowDirt(mask: Uint8Array, span: number, ox: number, oy: number): Sprite {
  const size = span - 2
  const v = (x: number, y: number): number => mask[(y + 1) * span + x + 1] ?? 0
  const stone = (x: number, y: number): boolean => v(x, y) >= 2 && v(x, y + 1) >= 2 && v(x, y - 1) >= 2 && pixelHash(ox + x, oy + y, 3) < 0.006
  const rows: string[] = []
  for (let y = 0; y < size; y++) {
    let row = ''
    for (let x = 0; x < size; x++) {
      const here = v(x, y)
      const h = pixelHash(ox + x, oy + y, 1)
      let ch = '.'
      if (here === 0) ch = '.'
      else if (v(x, y - 1) === 0) ch = 'q'
      else if (here === 1) ch = h < 0.45 ? 'q' : 'n'
      else if (stone(x, y)) ch = h < 0.5 ? 'e' : 'o'
      else if (stone(x, y - 1)) ch = 'q'
      else if (here === 3) ch = h < 0.035 ? 'o' : h < 0.045 ? 'q' : 'n'
      else ch = h < 0.012 ? 'o' : h < 0.025 ? 'q' : 'n'
      row += ch
    }
    rows.push(row)
  }
  return { palette: P, rows }
}

// ---------------------------------------------------------------- layer 3: decals

/** Small walkable scatter, deliberately without the #222222 outline that marks obstacles. */
const DECALS: Readonly<Record<string, readonly string[]>> = {
  tuft_a: [
    '.m..m.',
    '.l.ml.',
    'gl.lg.',
    'glglgg',
    '.bbbb.',
  ],
  tuft_c: [
    'm..m',
    'l.l.',
    'glgl',
    'bbb.',
  ],
  tuft_big: [
    '....m....',
    '.m..l..m.',
    '.l.mlg.l.',
    'gl.lgl.lg',
    'glglgglgg',
    '.bbbbbbb.',
  ],
  bush_a: [
    '....gglg....',
    '..gglmlgg...',
    '.gllmllglgg.',
    'gglllgllgggd',
    'ggglgggggggd',
    'dgggggdgggdd',
    '.ddgddddddd.',
    '..bbbbbbbb..',
  ],
  bush_b: [
    '...glg....',
    '.gglmlgg..',
    'gllmllglg.',
    'glllgllggd',
    'dggglgggdd',
    '.dgdddddd.',
    '..bbbbbb..',
  ],
  sprout_a: [
    'mm.mm',
    '.lml.',
    '..g..',
    '.bbb.',
  ],
  sprout_clump: [
    'mm.m..mm',
    '.ml.mml.',
    '..g.lg..',
    '.bbbbbb.',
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
  flowers_y: [
    '.y.....y.',
    'yfy.y.yfy',
    '.y.yfy.y.',
    '.l..y..l.',
    '.g.lg.lg.',
    '.b.bb.bb.',
  ],
  flowers_w: [
    '.w....w.',
    'wyw..wyw',
    '.wl.w.w.',
    '.l.wyw..',
    '.g..wl..',
    '.b..bb..',
  ],
  flowers_r: [
    '.r...r.',
    'ryr.ryr',
    '.rl.lr.',
    '..lgl..',
    '..bbb..',
  ],
  mushroom_r: [
    '.rrrr.',
    'rwrrwr',
    'qrrrrq',
    '..ee..',
    '..eo..',
    '.bbbb.',
  ],
  mushrooms_b: [
    '.tt..tt',
    'tuutuut',
    'qqqqqqq',
    '.e...e.',
    '.bb.bb.',
  ],
  pebble_a: [
    '.cs.',
    'cssj',
    'bjjb',
  ],
  pebble_b: [
    '.cs....',
    'cssj.xs',
    'sjjjcsj',
    'bbb.bjb',
  ],
  twig: [
    '.....zA',
    'zzAzzq.',
    '.qq....',
  ],
  leaf: [
    '.fA.',
    'fAAz',
    '.zz.',
  ],
  log: [
    '.qqqqqqqqqqqq.',
    'qAAAzAAAAAAqtq',
    'qzzzzzqzzzzqut',
    'qvvvvvvvvvvqtq',
    '.qqqqqqqqqqqq.',
    '..bbbbbbbbbb..',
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
function shadedBlob(g: Grid, lobes: readonly Lobe[], ramp: readonly string[], cuts: readonly number[], tilt: number, clip: (x: number, y: number) => boolean): void {
  const m = tidy(maskOf(g.w, g.h, (x, y) => clip(x, y) && deepest(lobes, x, y).d < 1), 1)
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
      if (at(trunk, x, y)) g.set(x, y, x <= 14 ? 'z' : x >= 18 ? 'q' : (x + y * 3) % 7 === 0 ? 'q' : 'v')
      else if (n4(trunk, x, y) > 0) g.set(x, y, 'a')
    }
  }
  // canopy one step darker than the lit grass: #4ba747 lit side, #97da3f only as small glints
  const lobes: Lobe[] = [[16, 14, 11, 9.5], [8.5, 18, 6.5, 6], [23.5, 18, 6.5, 6], [11.5, 8.5, 7, 6.5], [20.5, 8, 7, 6.5], [16, 21.5, 8, 5]]
  shadedBlob(g, lobes, ['m', 'l', 'g', 'd'], [1.05, 0.5, -0.2], 1.1, (x, y) => x >= 1 && x <= 30 && y >= 1 && y <= 28)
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

// ---------------------------------------------------------------- set

const LUSH = Object.fromEntries(
  (Object.keys(MEADOW_LUSH_SIZES) as (keyof typeof MEADOW_LUSH_SIZES)[]).map((kind, i) => [`meadow_patch_${kind}`, lushPatch(kind, 0x1a5 + i * 7177)]),
)

/** Texture keys: `meadow_base_{0..3}`, `meadow_patch_{kind}`, `meadow_decal_{kind}`, `meadow_prop_{kind}`. Dirt is painted per chunk. */
export const SPRITES_FOREST: Readonly<Record<string, Sprite>> = {
  ...Object.fromEntries([0, 1, 2, 3].map((n) => [`meadow_base_${n}`, baseTile(n)])),
  ...LUSH,
  ...Object.fromEntries(Object.entries(DECALS).map(([k, rows]) => [`meadow_decal_${k}`, { palette: P, rows: [...rows] }])),
  meadow_prop_tree: tree(),
  meadow_prop_stump: { palette: P, rows: STUMP },
  meadow_prop_rock: { palette: P, rows: ROCK },
}
