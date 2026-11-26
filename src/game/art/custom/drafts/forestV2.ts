// REVIEW DRAFT (forest v2, 2026-11-26): not imported by the game. It replaces `custom/forest.ts` once the user approves;
// until then `forest.ts` stays what the game draws. Built on the hand-drawn forest (the pixelfx rework was turned
// down). v2: the lush grass drawn as a raised clump (ragged blade-tip silhouette, layered blades lit top-left, a contact
// shadow), dirt clearings with bitten, irregular edges and soft value changes inside, fewer ground specks. Layout
// changes it needs (fewer, clumped decals) are in `drafts/forestLayoutV2.ts`. Trees, rock, stump, decals kept.
import { createRandom } from '../../../../core/rng'
import type { Palette, Sprite } from '../../grid'
import { PALETTE_0X72 as C } from '../../gen/0x72'

/**
 * 숲길 (meadow) floor, drawn in layers (spec §8), 0x72 palette only:
 * 1. base: near-plain 16×16 grass tiles laid at random (seamless: every mark stays 1 px inside its tile)
 * 2. lush-grass patches with crisp rims, then the chunk's dirt (trails and clearings) painted from a world-space mask
 * 3. decals: tufts, bushes, sprouts, flower clusters, mushrooms, pebbles, twigs, a log (no #222222 outline: walkable)
 * 4. props (obstacles): two trees, stump and rock, lit from the top left, selective outline; pivot = bottom centre
 *
 * a outline · d grass (base) · b grass dark · h grass muted light · g/l/m grass greens · q/n/o/e earth ·
 * y/w/r/k/f/p/R flower colours · z/A/t/u/v/M/L wood · j/s/c/x stone · J cool deep shadow
 */
const P: Palette = {
  a: C.a, d: C.Z, b: C.W, h: C.Y, g: C.Q, l: C.l, m: C.m,
  q: C.q, n: C.n, o: C.o, e: C.D,
  y: C.b, w: C.c, r: C.j, k: C.C, f: C.B,
  z: C.z, A: C.A, t: C['%'], u: C.N, v: C['$'],
  j: C['#'], s: C.P, c: C.S, x: C.d,
  J: C.J, L: C.L, M: C.M, p: C['5'], R: C.O,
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
  const marks = [1, 1, 0, 0][n] ?? 0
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

/**
 * Lush grass, a raised thing (manual 04 §2): a clump of blades whose far edge is a ragged line of blade tips standing
 * up (no smooth rim, no outline), shaded as a low mound lit from the top left — bright tips on the lit side, darker
 * blades low and right — built in layers from the back (darker) to the front (lighter), with a 1 px contact shadow
 * along its foot so it stands on the ground instead of lying in it like a pool.
 */
function lushPatch(kind: keyof typeof MEADOW_LUSH_SIZES, seed: number): Sprite {
  const [w, h] = MEADOW_LUSH_SIZES[kind]
  const r = createRandom(seed)
  const f = patchField(r, w, h, 5)
  const m = tidy(maskOf(w, h, (x, y) => f(x, y) < 0.95), 3)
  const g = new Grid(w, h)
  const cx = w / 2
  const cy = h / 2
  // the mound: lit toward the top left, darker low and right
  const tone = (x: number, y: number): number => -((x + 0.5 - cx) / (w / 2)) * 0.6 - ((y + 0.5 - cy) / (h / 2)) * 0.9
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if (!at(m, x, y)) continue
      const t = tone(x, y) + (r() - 0.5) * 0.25
      g.set(x, y, t > 0.35 ? 'l' : t > -0.35 ? 'g' : 'd')
    }
  }
  // blades in layers, back to front: each a 1 px stroke 2-4 px tall, its tip a step lighter; the back rows stand
  // over the far edge and make the ragged silhouette
  const layers = 4
  for (let k = 0; k < layers; k++) {
    const n = Math.round((w * h) / (16 + k * 4))
    for (let i = 0; i < n; i++) {
      const x = int(r, 1, w - 2)
      const yy = Math.round((k + r()) / layers * h)
      if (!at(m, x, yy)) continue
      const len = int(r, 2, 4)
      const t = tone(x, yy) + k * 0.15
      const [tip, mid] = t > 0.4 ? ['m', 'l'] : t > -0.1 ? ['l', 'g'] : t > -0.6 ? ['g', 'd'] : ['d', 'd']
      for (let j = 0; j < len; j++) {
        const y = yy - j
        if (y < 0) break
        // only the back layer may rise above the clump's edge, at most 3 px
        if (!at(m, x, y) && (k > 0 || [1, 2, 3].every((d) => !at(m, x, y + d)))) break
        g.set(x, y, j === len - 1 ? tip : mid)
      }
    }
  }
  // contact shadow: 1 px under the foot of the clump, the full width
  for (let x = 0; x < w; x++) {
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
 * 2 dirt · 3 trodden middle · 4 rut) as a chunk-sized sprite: shaded far lip, darker crumbly edge, broken ruts, stones.
 */
export function paintMeadowDirt(mask: Uint8Array, span: number, ox: number, oy: number): Sprite {
  const size = span - 2
  const v = (x: number, y: number): number => mask[(y + 1) * span + x + 1] ?? 0
  const stone = (x: number, y: number): boolean => v(x, y) >= 2 && v(x, y + 1) >= 2 && v(x, y - 1) >= 2 && pixelHash(ox + x, oy + y, 3) < 0.006
  // smooth world-space noise (bilinear over a 10 px lattice of hashes): where the dirt is damper, darker specks crowd
  const smooth = (wx: number, wy: number): number => {
    const C = 10
    const gx = Math.floor(wx / C)
    const gy = Math.floor(wy / C)
    const tx = wx / C - gx
    const ty = wy / C - gy
    const k = (a: number, b: number): number => pixelHash(a, b, 7)
    const top = k(gx, gy) * (1 - tx) + k(gx + 1, gy) * tx
    const bot = k(gx, gy + 1) * (1 - tx) + k(gx + 1, gy + 1) * tx
    return top * (1 - ty) + bot * ty
  }
  // grass bites into the dirt's rim: 3 px cells along the edge where the grass keeps the ground
  const nearGrass = (x: number, y: number): boolean => [[-2, 0], [2, 0], [0, -2], [0, 2], [-1, -1], [1, 1], [1, -1], [-1, 1]].some(([dx, dy]) => v(x + (dx ?? 0), y + (dy ?? 0)) === 0)
  const bite = (x: number, y: number): boolean => nearGrass(x, y) && pixelHash(Math.floor((ox + x) / 3), Math.floor((oy + y) / 3), 8) < 0.35
  const rows: string[] = []
  for (let y = 0; y < size; y++) {
    let row = ''
    for (let x = 0; x < size; x++) {
      const here = v(x, y)
      const h = pixelHash(ox + x, oy + y, 1)
      const damp = smooth(ox + x, oy + y) > 0.6 ? 0.09 : 0
      let ch: string
      if (here === 0 || (here === 1 && bite(x, y))) ch = '.'
      else if (v(x, y - 1) === 0) ch = 'q'
      else if (here === 1) ch = h < 0.45 ? 'q' : 'n'
      else if (here === 4) ch = pixelHash(Math.floor((ox + x) / 3), Math.floor((oy + y) / 3), 4) < 0.45 ? 'q' : 'n'
      else if (stone(x, y)) ch = h < 0.5 ? 'e' : 'o'
      else if (stone(x, y - 1)) ch = 'q'
      else if (here === 3) ch = h < 0.035 ? 'o' : h < 0.045 + damp ? 'q' : 'n'
      else ch = h < 0.012 ? 'o' : h < 0.025 + damp ? 'q' : 'n'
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
    '....m.',
    '.m..l.',
    '.lm.lg',
    'glglg.',
    '.bbbb.',
  ],
  tuft_c: [
    '.m..',
    'ml.m',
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
    '....gllg....',
    '..gglmlgg...',
    '.gllmllglgg.',
    'gglllgllgggd',
    'ggglggggggdd',
    'dgggggdggddd',
    '.ddgdddddJd.',
    '..bbbbbbbb..',
  ],
  bush_b: [
    '...glg....',
    '.gglmlgg..',
    'gllmllglg.',
    'glllgllggd',
    'dggglggddd',
    '.dgddddJd.',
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
    '.p...',
    'yfy..',
    '.yl.p',
    '.lgyf',
  ],
  flower_w: [
    '.w..',
    'wyw.',
    '.cl.',
    '.lg.',
    '.bb.',
  ],
  flower_r: [
    '.R...',
    'ryr..',
    '.rlR.',
    '.lryr',
    '.bb..',
  ],
  flowers_y: [
    '.p.....p.',
    'yfy.p.yfy',
    '.y.yfy.y.',
    '.l..y..l.',
    '.g.lg.lg.',
    '.b.bb.bb.',
  ],
  flowers_w: [
    '.w....w.',
    'wyw..wyw',
    '.cl.w.c.',
    '.l.wyw..',
    '.g..cl..',
    '.b..bb..',
  ],
  flowers_r: [
    '.R...R.',
    'ryr.ryr',
    '.rl.lr.',
    '..lgl..',
    '..bbb..',
  ],
  mushroom_r: [
    '.RRrr.',
    'Rwrrwr',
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

/** A leaf mass of a crown; masses are drawn back (depth 0) to front. */
interface Mass {
  x: number
  y: number
  r: number
  depth: number
}

/** Foliage ramp, light → dark, hue-shifted: warm yellow-green glints down to a cool blue-grey core. */
const LEAVES = ['m', 'l', 'g', 'd', 'J'] as const

/**
 * A leafy crown in the 0x72 manner: each mass is a ring of small leaf clumps, every clump a little dome lit from the
 * top left; back masses sit a step darker, a dark seam shows the inner leaves where a front mass overlaps, lone pixels
 * are merged into their clusters, and the outline is selective (dark green on the lit top/left, #222222 elsewhere).
 */
function crown(g: Grid, masses: readonly Mass[], seed: number, gaps: number, clip: (x: number, y: number) => boolean): void {
  const r = createRandom(seed)
  const { w, h } = g
  const owner = new Int16Array(w * h).fill(-1)
  const tone = new Float32Array(w * h)
  const front = Math.max(...masses.map((m) => m.depth))
  masses.forEach((m, k) => {
    // clumps of mixed sizes (rim and inner), some squashed, a few on front masses catching more light
    const clumps: [cx: number, cy: number, rx: number, ry: number, boost: number][] = []
    const boost = (): number => (m.depth === front && r() < 0.22 ? 0.3 : 0)
    const steps = Math.max(5, Math.round(m.r * 1.3 + r() * 2))
    for (let i = 0; i < steps; i++) {
      const a = (i / steps) * Math.PI * 2 + r() * 0.7
      const cr = 1.7 + r() * 1.9
      const squash = 0.75 + r() * 0.35
      clumps.push([m.x + Math.cos(a) * (m.r - cr * 0.7), m.y + Math.sin(a) * (m.r - cr * 0.7) * 0.9, cr, cr * squash, boost()])
    }
    for (let i = 0; i < Math.round(m.r * 0.7); i++) {
      const a = r() * Math.PI * 2
      const d = r() * Math.max(0, m.r - 3.5)
      const cr = 1.9 + r() * 1.7
      clumps.push([m.x + Math.cos(a) * d, m.y + Math.sin(a) * d * 0.9, cr, cr * (0.75 + r() * 0.35), boost()])
    }
    const shift = (front - m.depth) * 0.12
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        if (!clip(x, y)) continue
        const px = x + 0.5
        const py = y + 0.5
        const mx = (px - m.x) / m.r
        const my = (py - m.y) / (m.r * 0.9)
        const core = Math.hypot(mx, my) < 1 - 2.4 / m.r
        let clump: [number, number, number] | undefined
        let best = 1
        for (const [cx, cy, rx, ry, lift] of clumps) {
          const d = Math.hypot((px - cx) / rx, (py - cy) / ry)
          if (d < best) {
            best = d
            clump = [(px - cx) / rx, (py - cy) / ry, lift]
          }
        }
        if (!core && !clump) continue
        const vm = -(mx * 0.6 + my * 0.8)
        const v = clump ? vm * 0.55 - (clump[0] * 0.6 + clump[1] * 0.8) * 0.45 + clump[2] : vm
        owner[y * w + x] = k
        tone[y * w + x] = v - shift
      }
    }
  })
  const own = (x: number, y: number): number => (x < 0 || y < 0 || x >= w || y >= h ? -1 : (owner[y * w + x] ?? -1))
  const leaf = new Grid(w, h)
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const k = own(x, y)
      if (k < 0) continue
      const v = tone[y * w + x] ?? 0
      let i = v > 0.8 ? 0 : v > 0.28 ? 1 : v > -0.22 ? 2 : v > -0.6 ? 3 : 4
      // seam: the leaves just above a mass that sits in front are in its shade
      const depth = masses[k]?.depth ?? 0
      const j = own(x, y + 1)
      if (j >= 0 && (masses[j]?.depth ?? 0) > depth) i = Math.max(i, 3)
      leaf.set(x, y, LEAVES[Math.min(i, 4)] ?? 'J')
    }
  }
  // a few deeper gaps into the shaded leaves: 2–3 px holes of the darkest colour, away from the silhouette
  const inside = (x: number, y: number): boolean =>
    leaf.get(x, y) !== '.' && leaf.get(x - 1, y) !== '.' && leaf.get(x + 1, y) !== '.' && leaf.get(x, y - 1) !== '.' && leaf.get(x, y + 1) !== '.'
  for (let n = 0, tries = 0; n < gaps && tries < 200; tries++) {
    const x = int(r, 2, w - 3)
    const y = int(r, 2, h - 3)
    if (!inside(x, y) || !inside(x + 1, y) || !['g', 'd'].includes(leaf.get(x, y))) continue
    leaf.set(x, y, 'J')
    leaf.set(x + 1, y, 'J')
    if (r() < 0.5 && inside(x, y + 1)) leaf.set(x, y + 1, 'J')
    n++
  }
  // lone pixels join the cluster around them (the darker colour on a tie)
  for (let pass = 0; pass < 2; pass++) {
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const ch = leaf.get(x, y)
        if (ch === '.') continue
        const ns = [leaf.get(x - 1, y), leaf.get(x + 1, y), leaf.get(x, y - 1), leaf.get(x, y + 1)].filter((c) => c !== '.')
        if (ns.includes(ch) || ns.length === 0) continue
        const counts = new Map<string, number>()
        for (const c of ns) counts.set(c, (counts.get(c) ?? 0) + 1)
        const pick = [...counts.entries()].sort((a, b) => b[1] - a[1] || LEAVES.indexOf(b[0] as never) - LEAVES.indexOf(a[0] as never))[0]
        if (pick) leaf.set(x, y, pick[0])
      }
    }
  }
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (leaf.get(x, y) !== '.') g.set(x, y, leaf.get(x, y))
  // selective outline
  const isLeaf = (x: number, y: number): boolean => leaf.get(x, y) !== '.'
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if (isLeaf(x, y) || !(isLeaf(x - 1, y) || isLeaf(x + 1, y) || isLeaf(x, y - 1) || isLeaf(x, y + 1))) continue
      const litSide = (isLeaf(x + 1, y) || isLeaf(x, y + 1)) && !isLeaf(x - 1, y) && !isLeaf(x, y - 1)
      const inner = isLeaf(x, y + 1) ? leaf.get(x, y + 1) : leaf.get(x + 1, y)
      g.set(x, y, litSide && (inner === 'm' || inner === 'l') ? 'g' : litSide && inner === 'g' ? 'd' : 'a')
    }
  }
}

/** Stamps hand-drawn rows at (ox, oy); '.' leaves what is there. */
function stamp(g: Grid, rows: readonly string[], ox: number, oy: number): void {
  rows.forEach((row, y) => [...row].forEach((ch, x) => ch !== '.' && g.set(ox + x, oy + y, ch)))
}

/** Bark: warm lit left edge, cool dark right, streaks; roots flare onto a contact shadow. Columns 9–22, rows 24–39. */
const TRUNK = [
  '.....qtvLa....',
  '.....qtvLa....',
  '.....qtLLa....',
  '.....qtvLa....',
  '....qtvvLa....',
  '....qtvLLa....',
  '....qtvvLa....',
  '....qtLvLa....',
  '...qtvvvLLa...',
  '...qtvvLvLa...',
  '..qttvvvvLLa..',
  '.qtvvLvvvvLLa.',
  'qtvLaqtvvLaqLa',
  'baaaabbaaabbaa',
  '.bbbbbbbbbbbb.',
]

/** The young tree's thinner trunk. Columns 7–16, rows 19–29. */
const TRUNK_S = [
  '....qtLa..',
  '....qvLa..',
  '....qtLa..',
  '....qvLa..',
  '...qtvLa..',
  '...qtLLa..',
  '...qtvLa..',
  '..qtvvLLa.',
  '.qtLaqvLLa',
  'baaabbaaab',
  '.bbbbbbbb.',
]

/** A broad old tree: five masses, the lower ones in front. */
function tree(): Sprite {
  const g = new Grid(32, 40)
  ellipse(g, 16, 38, 12, 2.2, 'b')
  stamp(g, TRUNK, 9, 25)
  crown(
    g,
    [
      { x: 16, y: 11.5, r: 5.8, depth: 0 },
      { x: 10.5, y: 8, r: 4, depth: 1 },
      { x: 17, y: 5.3, r: 4.3, depth: 1 },
      { x: 24, y: 9, r: 3.6, depth: 1 },
      { x: 9.5, y: 12, r: 5.5, depth: 0 },
      { x: 23, y: 12, r: 5.8, depth: 0 },
      { x: 7.5, y: 18, r: 5.8, depth: 1 },
      { x: 24.5, y: 18, r: 5.5, depth: 1 },
      { x: 13, y: 21, r: 6.5, depth: 2 },
      { x: 20.5, y: 20.5, r: 6, depth: 2 },
    ],
    0x7ee,
    3,
    (x, y) => x >= 1 && x <= 30 && y >= 1 && y <= 27,
  )
  return { palette: P, rows: g.rows() }
}

/** A young tree: taller than wide, a stacked pear-shaped crown. */
function treeSmall(): Sprite {
  const g = new Grid(24, 30)
  ellipse(g, 12, 28.2, 8, 1.8, 'b')
  stamp(g, TRUNK_S, 7, 19)
  crown(
    g,
    [
      { x: 12, y: 7.5, r: 4, depth: 0 },
      { x: 10, y: 5.6, r: 3.2, depth: 1 },
      { x: 14.4, y: 4.4, r: 3, depth: 1 },
      { x: 8.8, y: 9.5, r: 4.4, depth: 1 },
      { x: 15.2, y: 9.8, r: 4.2, depth: 1 },
      { x: 12, y: 14.5, r: 5.2, depth: 2 },
    ],
    0x5a1,
    2,
    (x, y) => x >= 1 && x <= 22 && y >= 1 && y <= 20,
  )
  return { palette: P, rows: g.rows() }
}

function ellipse(g: Grid, cx: number, cy: number, rx: number, ry: number, ch: string): void {
  for (let y = 0; y < g.h; y++) for (let x = 0; x < g.w; x++) if (((x + 0.5 - cx) / rx) ** 2 + ((y + 0.5 - cy) / ry) ** 2 < 1) g.set(x, y, ch)
}

/** Faceted boulder: lit top plane, mid front plane, dark right side and base; dark-grey outline on the lit edge. */
const ROCK = [
  '................',
  '......jjjjj.....',
  '....jjcccxxja...',
  '...jcccccccsja..',
  '..jcxccccccssja.',
  '.jccccccsssssja.',
  '.assssssssssjja.',
  'asssssssssjjjJa.',
  'asssssssjjjjJJa.',
  'aJssssjjjjjJJa..',
  '.baaaaaaaaaaab..',
  '..bbbbbbbbbbb...',
]

/** Stump: pale cut face with rings, bark sides lit on the left, roots gripping the ground. */
const STUMP = [
  '....LLLLLL....',
  '..LLuuuuuuLL..',
  '.LuuMttttMuuL.',
  '.LuuuMMMMuuuL.',
  '.atLuuuuuuLva.',
  '.attvvvLvvLLa.',
  '.atvvLvvvvLLa.',
  'atttvvvvLvvLLa',
  'atvaatvvaavLLa',
  '.aabbaaaabbaa.',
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
  meadow_prop_tree_s: treeSmall(),
  meadow_prop_stump: { palette: P, rows: STUMP },
  meadow_prop_rock: { palette: P, rows: ROCK },
}
