// REVIEW DRAFT (hell v2, 2026-11-26): not imported by the game. Hybrid: the glowing hazards take the pixelfx renders
// (lava pools hell-pool-*, the meandering river hell-river-m/l, the linear burn cracks hell-crack-line-a/b, the fire
// vent hell-fissure; wired through FX_SOURCES on approval); this file keeps the hand-drawn floor, props, decals and
// altar. v2: floor seams halved and dark only (red is kept for the hazards, the vent and the altar), worn variants 6-7
// for rare clumps; small ash mounds instead of a grey smear; cooled lava and scorch a step lighter.
// Placement: `src/battle/drafts/hellFieldV2.ts`.
import { createRandom } from '../../../../core/rng'
import type { Palette, Sprite } from '../../grid'
import { PALETTE_0X72 as C } from '../../gen/0x72'
import { Grid, at, blobMask, int, n4, valueNoise } from '../draw'

/**
 * 지옥 (hell) floor and gimmick assets, by layer (hell spec §1–§4), 0x72 palette plus one stone colour (HELL_STONE).
 * Assets for review: nothing places them yet. The ground is the 0x72 dark maroon #38262d (red-black basalt), redder and
 * darker than the dungeon's #483b3a; props are grey-black basalt, bone and horn. Lava owns the oranges and yellows
 * (pools, river, cracks, the vent's fire column); the altar burns crimson so it never reads as lava.
 *
 * a outline · G ground · H lit basalt grain · K joint/pit · D deep black · R dark red scorch · t/s/r/p/V basalt greys ·
 * W/X ash · c/e/o/n bone and horn · m faint red glyph · lava only: O/A/Y/y/B/z/j · altar fire only: C/k (w its white core)
 */

/**
 * The one exception to the 0x72 palette: basalt one step lighter than the ground, for grains and lit edges in the
 * floor and the lit ground lip on the near edge of the lava pools and river. 0x72 jumps from #38262d straight to the
 * brown #483b3a (the dungeon's ground).
 */
export const HELL_STONE = '#4a3236'

const P: Palette = {
  a: C.a, G: C.L, H: HELL_STONE, K: C.G, D: C.E, R: C['9'],
  t: C.t, s: C.s, r: C.r, p: C.p, V: C.V, W: C.W, X: C.X, u: C.u,
  c: C.c, e: C.D, o: C.o, n: C.n, q: C.q,
  m: C.y,
  O: C.O, A: C.A, Y: C.b, y: C['5'], B: C.B, z: C.z, j: C.j,
  C: C['2'], w: C.c, k: C['!'],
  // embers glowing at the foot of the basalt (dark reds, never lava orange)
  i: C['!'],
}

/** Palette chars only the lava may use (pools, river, cracks, the vent's fire). */
export const HELL_LAVA_CHARS = 'OAYyBzj'
/** Palette chars only the altar's fire may use. */
/** The altar's fire core: `C` (red) only there; `k` (dark red) also marks its runes and the basalt's embers. */
export const HELL_ALTAR_CHARS = 'C'

const sprite = (rows: readonly string[]): Sprite => ({ palette: P, rows: [...rows] })

function stamp(g: Grid, x0: number, y0: number, rows: readonly string[]): void {
  rows.forEach((row, y) => [...row].forEach((ch, x) => ch !== '.' && g.set(x0 + x, y0 + y, ch)))
}

function outline(g: Grid): void {
  const filled = (x: number, y: number): boolean => g.get(x, y) !== '.'
  const add: [number, number][] = []
  for (let y = 0; y < g.h; y++) {
    for (let x = 0; x < g.w; x++) {
      if (filled(x, y)) continue
      if (filled(x - 1, y) || filled(x + 1, y) || filled(x, y - 1) || filled(x, y + 1)) add.push([x, y])
    }
  }
  for (const [x, y] of add) g.set(x, y, 'a')
}

function groundShadow(g: Grid, cx: number, cy: number, rx: number, ry: number): void {
  for (let y = 0; y < g.h; y++) {
    for (let x = 0; x < g.w; x++) {
      if (g.get(x, y) !== '.') continue
      const d = Math.hypot((x + 0.5 - cx) / rx, (y + 0.5 - cy) / ry)
      if (d < 0.7) g.set(x, y, 'D')
      else if (d < 1 || (d < 1.15 && (x + y) % 2 === 0)) g.set(x, y, 'K')
    }
  }
}

function contactShadow(g: Grid): void {
  for (let x = 0; x < g.w; x++) {
    for (let y = g.h - 2; y >= 0; y--) {
      if (g.get(x, y) === '.') continue
      if (g.get(x, y + 1) === '.') g.set(x, y + 1, 'K')
      break
    }
  }
}

const rectC = (w: number, h: number, x0: number, y0: number, x1: number, y1: number) =>
  ({ kind: 'rect', dx: (x0 + x1 + 1) / 2 - w / 2, dy: (y0 + y1 + 1) / 2 - h, hw: (x1 - x0 + 1) / 2, hh: (y1 - y0 + 1) / 2 }) as const

// ---------------------------------------------------------------- layer 1: ground

/**
 * Red-black basalt: no seams (the floor is one rock surface, unlike the fortress and dungeon slabs), a few clumps of
 * lit grains, dark pits with a lit lower lip, now and then a short hairline crack ending inside the tile; calm, so the
 * lava and the demons stay the loudest things on screen.
 */
function baseTile(n: number): Sprite {
  const r = createRandom(0x4e1 + n * 4099)
  const g = new Grid(16, 16, 'G')
  if (n === 6) {
    // worn variant: a chip of old cooled crust set in the basalt (dark plates, no red), lit top-left edge
    stamp(g, 4, 5, ['.HHH..', 'HKKKH.', 'HKXKKH', '.KKXK.', '..KK..'])
    stamp(g, 10, 10, ['HH', 'KK'])
    return sprite(g.rows())
  }
  if (n === 7) {
    // worn variant: loose black pebbles, each lit on top with its shadow under
    for (const [x, y] of [[3, 4], [9, 6], [5, 10], [12, 11]] as const) stamp(g, x, y, ['H.', 'KK', '.D'])
    return sprite(g.rows())
  }
  const clumps = [3, 4, 2, 3, 4, 3][n] ?? 3
  for (let i = 0; i < clumps; i++) {
    const x = int(r, 1, 13)
    const y = int(r, 1, 13)
    const shape = [['HH', '.H'], ['H.', 'HH'], ['HHH'], ['.H', 'HH', 'H.']][int(r, 0, 3)] ?? ['H']
    stamp(g, x, y, shape)
  }
  for (let i = 0; i < 2; i++) {
    const x = int(r, 1, 13)
    const y = int(r, 1, 12)
    if (g.get(x, y) !== 'G') continue
    g.set(x, y, 'K')
    if (r() < 0.5) g.set(x + 1, y, 'K')
    g.set(x + 1, y + 1, 'H')
  }
  // fragments of the columnar joint net: a few short dark seams meeting at wide angles, lit on their lower side
  const seams: readonly (readonly [number, number, string])[][] = [
    [[2, 5, 'rrrdrr']], [], [[1, 9, 'rrdr']], [], [], [[4, 13, 'rurrr']], [], [],
  ]
  for (const [x0, y0, steps] of seams[n] ?? []) {
    let [x, y] = [x0, y0]
    for (const st of steps) {
      g.set(x, y, 'K')
      if (st !== 'd' && g.get(x, y + 1) === 'G') g.set(x, y + 1, 'H')
      if (st === 'd' && g.get(x + 1, y) === 'G') g.set(x + 1, y, 'H')
      x += st === 'r' ? 1 : 0
      y += st === 'd' ? 1 : st === 'u' ? -1 : 0
    }
  }
  if (n === 4) {
    // a hairline crack wandering a few pixels, its lower lip lit
    let x = int(r, 2, 6)
    let y = int(r, 4, 10)
    for (let k = 0; k < 7; k++) {
      g.set(x, y, 'K')
      if (g.get(x, y + 1) === 'G') g.set(x, y + 1, 'H')
      x++
      y += r() < 0.35 ? (r() < 0.5 ? -1 : 1) : 0
    }
  }
  return sprite(g.rows())
}

// ---------------------------------------------------------------- layer 2: patches

export const HELL_PATCH_SIZES = {
  ash_m: [32, 16], ash_l: [48, 22],
  crust_m: [30, 14], crust_l: [46, 20],
  scorch_m: [26, 13], scorch_l: [40, 18],
} as const
type PatchKind = keyof typeof HELL_PATCH_SIZES

/** Ash: two or three small mounds (lit pale top on the left, darker lower rim, a contact shadow), not a smear. */
function ashPatch(kind: PatchKind, seed: number): Sprite {
  const [w, h] = HELL_PATCH_SIZES[kind]
  const r = createRandom(seed)
  const g = new Grid(w, h)
  const MOUND = ['..ttu..', '.ttuus.', 'tuuusss', '.ssrrr.', '..KKK..']
  const n = kind === 'ash_l' ? 3 : 2
  for (let i = 0; i < n; i++) {
    const x = Math.round(((i + 0.5) / n) * (w - 7)) + int(r, -2, 2)
    const y = int(r, 2, h - 7)
    stamp(g, Math.max(0, Math.min(w - 7, x)), y, MOUND)
  }
  return sprite(g.rows())
}

/**
 * An old lava flow, cooled: flat black crust plates (two close darks) split by thin faint-red cracks, its edge
 * breaking into loose flakes; safe to walk (no orange).
 */
function crustPatch(kind: PatchKind, seed: number): Sprite {
  const [w, h] = HELL_PATCH_SIZES[kind]
  const r = createRandom(seed)
  const m = blobMask(r, w, h, 1)
  const g = new Grid(w, h)
  const seeds: [number, number][] = Array.from({ length: Math.round((w * h) / 45) }, () => [r() * w, r() * h])
  const owner = (x: number, y: number): number => {
    let best = 0
    let bd = Infinity
    seeds.forEach(([sx, sy], i) => {
      const d = Math.hypot(x + 0.5 - sx, (y + 0.5 - sy) * 1.4)
      if (d < bd) [bd, best] = [d, i]
    })
    return best
  }
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if (!at(m, x, y)) continue
      const k = owner(x, y)
      const edge = owner(x + 1, y) !== k || owner(x, y + 1) !== k
      // a step lighter than v1 (its black plates read as holes); red only in a few vein pixels
      if (n4(m, x, y) < 4) {
        if (!edge && r() < 0.6) g.set(x, y, 'K')
        continue
      }
      g.set(x, y, edge ? (r() < 0.15 ? 'R' : 'X') : k % 3 === 0 ? 'X' : 'K')
    }
  }
  return sprite(g.rows())
}

/** A scorch mark: one flat soot tone with a ragged rim, a few soot specks thrown out. */
function scorchPatch(kind: PatchKind, seed: number): Sprite {
  const [w, h] = HELL_PATCH_SIZES[kind]
  const r = createRandom(seed)
  const m = blobMask(r, w, h, 2)
  // the old core mask, still drawn so the random sequence (and the reviewed outline) stays the same
  blobMask(r, w, h, Math.round(h / 3))
  const g = new Grid(w, h)
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if (!at(m, x, y)) continue
      if (n4(m, x, y) < 4 && r() < 0.45) continue
      // one flat soot tone, a step lighter (a black core read as a hole)
      g.set(x, y, 'X')
    }
  }
  for (let i = 0; i < 6; i++) g.set(int(r, 0, w - 1), int(r, 0, h - 1), 'X')
  return sprite(g.rows())
}

const PATCH_ART: Record<PatchKind, (kind: PatchKind, seed: number) => Sprite> = {
  ash_m: ashPatch, ash_l: ashPatch, crust_m: crustPatch, crust_l: crustPatch, scorch_m: scorchPatch, scorch_l: scorchPatch,
}

// ---------------------------------------------------------------- layer 3: decals

const DECALS: Readonly<Record<string, readonly string[]>> = {
  bones: [
    '.c.......ce.',
    'ceeo....ceo.',
    '.oeeo..eeo..',
    '...oeeeeo...',
    '..ceeooeeo..',
    '.ceo....oeo.',
    '.oo......oo.',
    '.KKK....KKK.',
  ],
  skull: [
    '..ceee..',
    '.ceeeeeo',
    'ceeeeeeo',
    'eDDeeDDo',
    'eDReoDRo',
    '.eeeDeo.',
    '.oeoeoo.',
    '.KKKKKK.',
  ],
  horn: [
    '.......c..',
    '......ceo.',
    '.....ceo..',
    '..ceeeo...',
    '.ceooon...',
    'ceonnn....',
    '.KKKK.....',
  ],
  rocks: [
    '.ts.......',
    'tsrp..ts..',
    'srpV.tsrp.',
    '.KK..srpK.',
    '...tsKKK..',
    '...rpK....',
    '....K.....',
  ],
  ash_pile: [
    '...XXr...',
    '..XrrXr..',
    '.XrXrrXX.',
    'XXrrXXrXX',
    '.KKKKKKK.',
  ],
  ribs: [
    '..c.c.c.c...',
    '.cecececeo..',
    'ceeeeeeeeeeo',
    '.eo.eo.eo.o.',
    '.o..o..o..o.',
    '.K..K..K..K.',
  ],
}

/** A length of blackened chain: rings seen flat alternate with rings seen edge-on, sagging. */
function chain(): Sprite {
  const g = new Grid(18, 6)
  for (let i = 0; i < 5; i++) {
    const x = 1 + i * 3
    const y = 1 + Math.round(Math.sin(i * 0.8) * 0.8)
    if (i % 2 === 0) stamp(g, x, y, ['tts', 't.r', 'srr'])
    else stamp(g, x, y + 1, ['.tsr'])
  }
  contactShadow(g)
  return sprite(g.rows())
}

export const HELL_DECAL_SIZES = {
  bones: [12, 8], skull: [8, 8], horn: [10, 7], rocks: [10, 7], ash_pile: [9, 5], ribs: [12, 6], chain: [18, 6],
} as const

// ---------------------------------------------------------------- layer 4: obstacles

/**
 * One basalt column at 3/4: a hexagonal lit top (`q` rim, `H` face), a red-black left face (`H`), a black right face
 * (`K`), fractures across it; a glow of embers (`i`, `R`) at its foot.
 */
function column(g: Grid, cx: number, top: number, height: number, rx: number): void {
  const faceTop = top + 3
  for (let y = faceTop; y <= faceTop + height; y++) {
    for (let x = cx - rx; x <= cx + rx; x++) g.set(x, y, x < cx - 1 ? 'H' : x <= cx ? 'G' : x < cx + rx ? 'K' : 'D')
  }
  for (let y = faceTop + 5; y < faceTop + height; y += 6) for (let x = cx - rx; x <= cx + rx; x++) if ((x + y) % 4 !== 0) g.set(x, y, x < cx ? 'K' : 'D')
  // the hexagonal top: flat-topped hexagon seen from above at 3/4
  stamp(g, cx - rx, top, [
    `..${'q'.repeat(rx * 2 - 3)}..`,
    `.q${'H'.repeat(rx * 2 - 3)}G.`,
    `q${'H'.repeat(rx - 1)}${'G'.repeat(rx)}K`,
    `.G${'G'.repeat(rx * 2 - 3)}K.`,
    `..${'K'.repeat(rx * 2 - 3)}..`,
  ])
  // embers at the foot
  g.set(cx - rx + 1, faceTop + height, 'R')
  g.set(cx + 1, faceTop + height, 'i')
  g.set(cx + 2, faceTop + height, 'R')
}

function basaltColumn(): Sprite {
  const g = new Grid(16, 34)
  column(g, 7, 1, 24, 4)
  outline(g)
  groundShadow(g, 9, 31, 7, 1.8)
  return sprite(g.rows())
}

/** Three basalt columns of different heights standing together, the tall one at the back. */
function basaltColumns(): Sprite {
  const g = new Grid(30, 36)
  column(g, 15, 1, 24, 4)
  column(g, 8, 9, 18, 4)
  column(g, 22, 13, 15, 4)
  outline(g)
  groundShadow(g, 16, 33, 13, 2)
  return sprite(g.rows())
}

/** A black boulder: jagged faceted basalt, lit top-left facets, a dark-red glow in one crack. */
function boulder(): Sprite {
  const g = new Grid(18, 15)
  stamp(g, 1, 1, [
    '....qqqq........',
    '..qqHHHHGG......',
    '.qHHHHHGGGGK....',
    'qHHHHHGGGGKKK...',
    'qHHHHGGGGGKKKK..',
    '.HHGGGGRGGKKKK..',
    '.GGGGGRKKKKKKD..',
    '..GGGKKKKKKDD...',
    '...KKiKKDDD.....',
  ])
  outline(g)
  groundShadow(g, 9, 12.5, 8, 1.7)
  return sprite(g.rows())
}

/** An obelisk of red-black stone, tapering, faint red runes down its face, lit on the left, embers at its foot. */
function obelisk(): Sprite {
  const g = new Grid(14, 38)
  for (let y = 2; y <= 31; y++) {
    const half = 2 + Math.floor((y - 2) / 10)
    for (let x = 7 - half; x <= 6 + half; x++) g.set(x, y, x < 6 ? 'H' : x === 6 ? 'G' : x < 6 + half ? 'K' : 'D')
  }
  stamp(g, 5, 0, ['.q.', 'qHG'])
  for (const y of [8, 13, 18, 23]) {
    g.set(6, y, 'k')
    g.set(7, y + 1, 'm')
    g.set(6, y + 2, 'm')
  }
  for (let x = 2; x <= 11; x++) for (const y of [32, 33]) g.set(x, y, y === 32 ? (x < 6 ? 'q' : 'H') : x < 9 ? 'G' : 'K')
  g.set(4, 34, 'i')
  g.set(9, 34, 'R')
  outline(g)
  groundShadow(g, 8, 35.5, 7, 1.6)
  return sprite(g.rows())
}

/** A heap of horned skulls and bones. */
function skullPile(): Sprite {
  const W = 22
  const H = 16
  const g = new Grid(W, H)
  const r = createRandom(0x5c11)
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const d = Math.hypot((x + 0.5 - 11) / 9.5, (y + 0.5 - 10.5) / 4.6)
      if (d < 1) g.set(x, y, r() < 0.35 ? 'K' : 'n')
    }
  }
  for (const [x, y] of [[4, 8], [9, 6], [14, 8], [7, 10], [12, 10]] as const) stamp(g, x, y, ['ceeo', 'eDDe', '.eo.'])
  stamp(g, 8, 2, ['c....c', '.ceeo.', 'ceeeeo', 'eDReDR', '.eeeo.'])
  outline(g)
  return sprite(g.rows())
}

export const HELL_PROPS = {
  column: { size: [16, 34], collider: { dx: 0, dy: -5, r: 5.5 } },
  columns: { size: [30, 36], collider: { dx: 1, dy: -6, r: 13, ry: 5 } },
  boulder: { size: [18, 15], collider: { dx: 0, dy: -5, r: 7.5, ry: 4.5 } },
  obelisk: { size: [14, 38], collider: rectC(14, 38, 1, 31, 12, 34) },
  skulls: { size: [22, 16], collider: { dx: 0, dy: -5.5, r: 9, ry: 4.5 } },
} as const

// ---------------------------------------------------------------- hazards: lava (pools, river, cracks)

/**
 * Lava body tone at (x, y) for frame f: two tones (amber `A`, darker `z` in slow broad swirls) with sparse bright
 * dots (`B`, a few `Y`) that drift frame to frame; only the dots move, so the shimmer stays calm.
 */
function lavaAt(broad: (x: number, y: number) => number, x: number, y: number, f: number, seed: number): string {
  const dot = ((x * 73 + y * 151 + seed) * 2654435761) >>> 0
  const moved = ((((x - f * 2) * 73 + y * 151 + seed) * 2654435761) >>> 0) % 37
  if (moved === 0) return 'B'
  if (moved === 1 && dot % 3 === 0) return 'Y'
  return broad(x, y) < 0.38 ? 'z' : 'A'
}

/**
 * A lava pool, drawn as a depression (manual 04 §3) so it sits below the floor: far (top) edge ground → darker ring →
 * 2 px shadow band (`K`, `z`) → lava; near (bottom) edge lava → dark bank line (`K`) → lit basalt lip (`H`) outermost;
 * the sides blend the two. The outline is ragged, never a clean black ring.
 */
function lavaPool(w: number, h: number, frame: number, seed: number): Sprite {
  const r = createRandom(seed)
  const broad = valueNoise(r, w, h, 6)
  const wob = valueNoise(r, w, h, 10)
  const cx = w / 2
  const cy = h / 2
  const rx = w / 2 - 1.5
  const ry = h / 2 - 1.5
  const inside = (x: number, y: number): boolean => Math.hypot((x + 0.5 - cx) / rx, (y + 0.5 - cy) / ry) * (1 + (wob(Math.max(0, Math.min(w - 1, x)), Math.max(0, Math.min(h - 1, y))) - 0.5) * 0.1) < 1
  const g = new Grid(w, h)
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if (!inside(x, y)) continue
      const near = y + 0.5 > cy
      if (near && !inside(x, y + 1)) g.set(x, y, 'H') // the lit lip, outermost on the near side
      else if (near && !inside(x, y + 2)) g.set(x, y, 'K') // the dark bank line inside it
      else if (!near && !inside(x, y - 1)) g.set(x, y, 'K') // a darker ring of ground at the far edge
      else if (!near && !inside(x, y - 2)) g.set(x, y, 'K') // the far wall's shadow band: dark, then crust red
      else if (!near && !inside(x, y - 3)) g.set(x, y, 'z')
      else if (!inside(x - 1, y) || !inside(x + 1, y)) g.set(x, y, near ? 'z' : 'K')
      else g.set(x, y, lavaAt(broad, x, y, frame, seed))
    }
  }
  return sprite(g.rows())
}

/**
 * Lava pools: sprite size and the lava body ellipse (collider and hit area) relative to the sprite centre, like the
 * bog pools. Frames `hell_pool_{size}_{0..2}` loop at `fps`.
 */
export const HELL_POOLS = {
  s: { size: [32, 16], body: { dx: 0, dy: 0.5, rx: 13, ry: 5 } },
  m: { size: [48, 24], body: { dx: 0, dy: 0.5, rx: 21, ry: 9 } },
  l: { size: [64, 30], body: { dx: 0, dy: 0.5, rx: 29, ry: 12 } },
  frames: 3,
  fps: 4,
} as const

/**
 * A straight run of lava river, left to right, tileable (banks repeat every `size[0]` px): ragged banks from a
 * periodic lumpy profile, far bank shadow, the same two-tone flow with bright dots drifting downstream, near bank dark
 * line and lit lip.
 */
function lavaRiver(frame: number): Sprite {
  const [W, H] = HELL_RIVER.size
  const g = new Grid(W, H)
  const r = createRandom(0x71e)
  const broad = valueNoise(r, W, H, 6)
  // periodic lumpy banks: a few harmonics plus a seeded step pattern, wrapping at W
  const bumps = Array.from({ length: W }, () => r())
  const lump = (x: number, ph: number): number => {
    const i = ((x % W) + W) % W
    return Math.sin((i / W) * Math.PI * 2 + ph) * 1.6 + Math.sin((i / W) * Math.PI * 6 + ph * 2) * 0.9 + ((bumps[i] ?? 0) > 0.82 ? 1 : 0)
  }
  for (let x = 0; x < W; x++) {
    const a = 4 + Math.round(lump(x, 0))
    const b = H - 5 + Math.round(lump(x, 2))
    g.set(x, a - 1, 'K')
    for (let y = a; y <= b; y++) g.set(x, y, y <= a + 1 ? (y === a ? 'K' : 'z') : lavaAt((xx, yy) => broad(xx % W, yy), (x + frame * 3) % W, y, 0, 0x71e))
    g.set(x, b + 1, 'K')
    g.set(x, b + 2, 'H')
  }
  return sprite(g.rows())
}

/** River piece: size, and the lava band (collider) as a rect relative to the sprite's top-left: rows y0..y1 inclusive. */
export const HELL_RIVER = { size: [64, 28], band: { y0: 3, y1: 25 }, frames: 3, fps: 4 } as const

/**
 * A lava crack in the floor (walkable, burns): a thin zigzag split (2–4 px across with its dark walls), one or two
 * branches, a 1–2 px glowing core inside the dark; floor class, no lip. Two frames: some core pixels flare.
 */
function lavaCrack(kind: 'a' | 'b', frame: number): Sprite {
  const [w, h] = HELL_CRACKS[kind].size
  const g = new Grid(w, h)
  const r = createRandom(kind === 'a' ? 0xc4a : 0xc4b)
  const split = (x0: number, y0: number, dx: number, len: number, wide: boolean): [number, number][] => {
    const pts: [number, number][] = []
    let x = x0
    let y = y0
    let dir = 1
    for (let k = 0; k < len; k++) {
      pts.push([x, y])
      x += dx
      if (k % int(r, 2, 4) === 0) dir = -dir
      y += r() < 0.6 ? dir : 0
      y = Math.max(2, Math.min(h - 3, y))
    }
    for (const [px, py] of pts) {
      // dark walls above and below, the glowing core
      g.set(px, py - 1, g.get(px, py - 1) === '.' ? 'K' : g.get(px, py - 1))
      g.set(px, py + 1, g.get(px, py + 1) === '.' ? 'K' : g.get(px, py + 1))
      const flare = frame === 1 && (px * 7 + py) % 5 === 0
      g.set(px, py, flare ? 'B' : wide ? 'O' : 'A')
      if (wide && (px * 3) % 7 === 0 && g.get(px, py + 1) === 'K') g.set(px, py + 1, 'A')
    }
    return pts
  }
  const main = split(1, Math.floor(h / 2), 1, w - 2, true)
  const at1 = main[Math.floor(main.length * 0.4)] ?? [w / 2, h / 2]
  split(at1[0], at1[1], 1, Math.floor(w / 3), false)
  if (kind === 'b') {
    const at2 = main[Math.floor(main.length * 0.7)] ?? [w / 2, h / 2]
    split(at2[0], at2[1], -1, Math.floor(w / 4), false)
  }
  return sprite(g.rows())
}

export const HELL_CRACKS = { a: { size: [44, 12] }, b: { size: [36, 20] }, frames: 2, fps: 3 } as const

// ---------------------------------------------------------------- hazard: fire vents (earthquake fissures)

/**
 * Fire vent (spec §2): no hole — the ground splits like an earthquake before lava breaks out. Pivot = the fissure's
 * centre. `healed`: a faint healed scar, one dark line (and a single dim ember) so the spot can be learnt.
 * `warn_{0..2}` (1.0 s): the split spreads from the centre outward in three stages, wider and brighter each time —
 * lava light in the gap (yellow 1 px down the middle from the last stage, orange beside it, dark walls), a faint orange
 * spill on the ground beside it, stones flicked up round it. `burst_{0..2}`: lava and a column of fire out of the
 * split, flame spreading to the hit circle (radius 22). `cool`: the gap dulling to dark red, smoke, before it heals.
 * The split is drawn as a depression (dark walls, the lit basalt lip outside on the near side).
 */
export const HELL_VENT = {
  size: [56, 60], pivot: [28, 48], hitRadius: 22, warnFrames: 3, burstFrames: 3, coolFrames: 1, fps: 10,
} as const

type Pt = readonly [number, number]

/** The fissure's arms from the centre (two main arms left and right, three branches), seeded once. */
const FISSURE_ARMS: readonly (readonly Pt[])[] = (() => {
  const r = createRandom(0xf155)
  const arm = (a0: number, len: number): Pt[] => {
    const pts: Pt[] = []
    let x = 0
    let y = 0
    let a = a0
    for (let k = 0; k < len; k++) {
      a += (r() - 0.5) * 0.9
      x += Math.cos(a)
      y += Math.sin(a) * 0.5
      const p: Pt = [Math.round(x), Math.round(y)]
      const last = pts[pts.length - 1]
      if (!last || last[0] !== p[0] || last[1] !== p[1]) pts.push(p)
    }
    return pts
  }
  return [arm(Math.PI, 22), arm(0, 22), arm(-Math.PI * 0.62, 12), arm(Math.PI * 0.35, 11), arm(-Math.PI * 0.2, 9)]
})()

/**
 * Draws the fissure grown to `grow` (0..1 of every arm, from the centre) at glow `level`: 0 healed (dark line only),
 * 1 dim (dark-orange core), 2 orange, 3 bright (yellow middle, orange beside), 4 cooling (dark red).
 */
function fissure(g: Grid, px: number, py: number, grow: number, level: number): void {
  const spill: Pt[] = []
  FISSURE_ARMS.forEach((arm, ai) => {
    const n = Math.round(arm.length * grow * (ai < 2 ? 1 : 0.85))
    arm.slice(0, n).forEach(([dx, dy], k) => {
      const x = px + dx
      const y = py + dy
      const t = k / Math.max(1, arm.length)
      // width across the gap: 1 at the tips, up to 3 near the centre in the bright stage
      const half = level >= 3 && ai < 2 && t < 0.4 ? 1 : 0
      for (let w = -half - 1; w <= half + 1; w++) {
        const yy = y + w
        const wall = Math.abs(w) === half + 1
        let ch: string
        if (level === 0) ch = wall ? '.' : 'K'
        else if (wall) ch = 'K'
        else if (level === 1) ch = 'z'
        else if (level === 2) ch = t < 0.5 ? 'A' : 'z'
        else if (level === 3) ch = w === 0 && t < 0.7 ? 'Y' : t < 0.8 ? 'O' : 'A'
        else ch = t < 0.3 ? 'z' : 'R'
        if (ch !== '.') g.set(x, yy, ch)
      }
      // the lit lip on the near side, outermost
      if (level > 0 && g.get(x, y + half + 2) === '.') g.set(x, y + half + 2, 'H')
      if (level >= 2 && t < 0.35) spill.push([x, y - half - 2], [x, y + half + 3])
    })
  })
  // a faint orange spill on the ground just beside the brightest part of the gap
  for (const [x, y] of spill) if (g.get(x, y) === '.') g.set(x, y, level >= 3 ? 'z' : 'R')
  if (level === 0) g.set(px + 1, py, 'R')
}

/** Stones flicked up round the split while it opens: [dx, dy] above the floor per stage. */
const VENT_STONES: readonly (readonly Pt[])[] = [[], [[-9, -4], [7, -3]], [[-14, -7], [5, -6], [12, -3], [-4, -9]]]

function vent(state: 'healed' | 'warn' | 'burst' | 'cool', frame: number): Sprite {
  const [W, H] = HELL_VENT.size
  const [px, py] = HELL_VENT.pivot
  const g = new Grid(W, H)
  if (state === 'healed') fissure(g, px, py, 0.55, 0)
  if (state === 'warn') {
    fissure(g, px, py, [0.4, 0.7, 1][frame] ?? 1, frame + 1)
    for (const [dx, dy] of VENT_STONES[frame] ?? []) {
      g.set(px + dx, py + dy, 'r')
      g.set(px + dx + 1, py + dy, 'p')
      g.set(px + dx, py + 3, 'K')
    }
  }
  if (state === 'burst') {
    // flame spreading over the hit circle, brighter inward, then the split blazing under the column
    const R = HELL_VENT.hitRadius * ([0.55, 0.9, 1][frame] ?? 1)
    for (let y = 0; y < H; y++) {
      for (let x = 0; x < W; x++) {
        const d = Math.hypot((x + 0.5 - px) / R, (y + 0.5 - py) / (R / 2))
        if (d < 1) g.set(x, y, d > 0.82 ? 'z' : d > 0.6 ? 'A' : 'O')
      }
    }
    fissure(g, px, py, 1, 3)
    const top = [30, 6, 14][frame] ?? 14
    for (let y = top; y <= py; y++) {
      const t = (py - y) / (py - top)
      const half = Math.round((frame === 0 ? 3 : 6) * (1 - t * 0.7) + Math.sin(y * 0.9 + frame * 2) * 1.2)
      for (let dx = -half; dx <= half; dx++) {
        const d = Math.abs(dx) / Math.max(1, half)
        g.set(px + dx, y, d < 0.35 && t < 0.8 ? 'Y' : d < 0.7 ? 'B' : d < 0.9 ? 'O' : 'A')
      }
    }
    // smaller jets of lava out of the split's arms
    for (const [dx, h] of [[-12, 6], [11, 5]] as const) {
      if (frame === 0) continue
      for (let y = py - h - frame; y < py; y++) g.set(px + dx, y, y < py - h ? 'y' : 'O')
    }
    for (const [dx, dy] of [[-7, -20], [6, -26], [-4, -34], [8, -14]] as const) if (frame > 0) g.set(px + dx, py + dy - frame * 2, 'y')
  }
  if (state === 'cool') {
    fissure(g, px, py, 1, 4)
    for (const [dx, dy] of [[0, -4], [1, -6], [0, -8], [-6, -3], [-7, -5], [8, -3]] as const) {
      g.set(px + dx, py + dy, 'r')
      g.set(px + dx + 1, py + dy, 'X')
    }
  }
  return sprite(g.rows())
}

// ---------------------------------------------------------------- gimmick: demon altar

/**
 * Demon altar (spec §3, a structure): a flat stone altar slab on a plinth (red-black basalt, lit top), a horned skull
 * set on it, an iron fire bowl on a short stand to each side burning red round a white core (2 frames; red, never lava
 * orange). `broken`: the slab cracked in two and sunk, the skull fallen, the bowls tipped and out. Rect footprint (the
 * plinth and the bowls' stands).
 */
export const HELL_ALTAR = { size: [44, 34], collider: rectC(44, 34, 4, 26, 39, 31), glyphRadius: 44, frames: 2, fps: 6 } as const

function altar(state: 'lit' | 'broken', frame: number): Sprite {
  const [W, H] = HELL_ALTAR.size
  const g = new Grid(W, H)
  const lit = state === 'lit'
  // plinth and slab: lit top face, front face
  const slab = (x0: number, x1: number, top: number, sag = 0): void => {
    for (let x = x0; x <= x1; x++) {
      const t = top + (sag && x > (x0 + x1) / 2 ? sag : 0)
      for (let y = t; y <= 31; y++) {
        const face = y <= t + 4
        g.set(x, y, face ? (y === t || x === x0 ? 'q' : x === x1 ? 'G' : 'H') : y >= 29 ? (x === x0 ? 'G' : 'K') : x === x0 ? 'H' : x === x1 ? 'D' : 'G')
      }
    }
  }
  if (lit) slab(10, 33, 17)
  else {
    slab(10, 20, 19)
    slab(23, 33, 22)
  }
  // runes on the front face
  for (const x of [13, 17, 26, 30]) g.set(x, 25, 'k')
  // the horned skull on the slab (fallen to the side when broken)
  const skull = ['c........c', 'ec......ce', '.oe.cc.eo.', '..ceeeeo..', '..eDReDRe.', '...eeeeo..', '....oeo...']
  if (lit) stamp(g, 17, 9, skull)
  else stamp(g, 32, 24, ['.cee.', 'eDReD', '.eeo.'])
  // fire bowls on stands either side
  for (const bx of [5, 38]) {
    for (let y = 23; y <= 31; y++) g.set(bx, y, y === 31 ? 'G' : 'q')
    g.set(bx + 1, 31, 'K')
    g.set(bx - 1, 31, 'K')
    if (lit) {
      stamp(g, bx - 3, 20, ['ttssr', '.srp.', '..p..'])
      const flame = frame === 0 ? ['..k..', '.kCk.', 'kCwCk', 'kCwCk', '.CCC.'] : ['.k...', '..kk.', '.kCCk', 'kCwCk', '.CCC.']
      stamp(g, bx - 2, 15, flame)
    } else stamp(g, bx - 3, 28, ['.tssr', 'tsrp.'])
  }
  outline(g)
  groundShadow(g, 22.5, 32, 20, 1.8)
  return sprite(g.rows())
}

/**
 * The altar's floor glyph: a rune ring — two circles (radius 44 and 38) in dark red with a rune every 30° between them,
 * a little brighter than a decoration so the summoning ground reads. Floor class (no outline).
 */
function altarGlyph(): Sprite {
  const R = HELL_ALTAR.glyphRadius
  const S = R * 2 + 3
  const c = S / 2
  const g = new Grid(S, S)
  for (let y = 0; y < S; y++) {
    for (let x = 0; x < S; x++) {
      const d = Math.hypot(x + 0.5 - c, y + 0.5 - c)
      if (Math.abs(d - R) < 0.55) g.set(x, y, 'k')
      else if (Math.abs(d - (R - 6)) < 0.5) g.set(x, y, 'm')
    }
  }
  const RUNES = [['k.k', '.k.', 'k.k'], ['kkk', '.k.', '.k.'], ['k..', 'kkk', '..k'], ['.k.', 'k.k', '.k.']]
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2 + Math.PI / 12
    stamp(g, Math.round(c + Math.cos(a) * (R - 3) - 1.5), Math.round(c + Math.sin(a) * (R - 3) - 1.5), RUNES[i % RUNES.length] ?? ['k'])
  }
  return sprite(g.rows())
}

// ---------------------------------------------------------------- set

const PROP_ART: Record<keyof typeof HELL_PROPS, () => Sprite> = {
  column: basaltColumn, columns: basaltColumns, boulder, obelisk, skulls: skullPile,
}

/**
 * Texture keys: `hell_base_{0..7}` (6-7: worn variants for rare clumps), `hell_patch_{kind}`, `hell_decal_{kind}`, `hell_prop_{kind}`,
 * `hell_pool_{s,m,l}_{0..2}`, `hell_river_{0..2}`, `hell_crack_{a,b}_{0,1}`, `hell_vent_healed`, `hell_vent_warn_{0..2}`,
 * `hell_vent_burst_{0..2}`, `hell_vent_cool`, `hell_altar_{0,1}`, `hell_altar_broken`, `hell_altar_glyph`. For review: not in `SPRITES` yet.
 */
export const SPRITES_HELL: Readonly<Record<string, Sprite>> = {
  ...Object.fromEntries([0, 1, 2, 3, 4, 5, 6, 7].map((n) => [`hell_base_${n}`, baseTile(n)])),
  ...Object.fromEntries((Object.keys(HELL_PATCH_SIZES) as PatchKind[]).map((k, i) => [`hell_patch_${k}`, PATCH_ART[k](k, 0x4e0 + i * 911)])),
  ...Object.fromEntries(Object.entries(DECALS).map(([k, rows]) => [`hell_decal_${k}`, sprite(rows)])),
  hell_decal_chain: chain(),
  ...Object.fromEntries(Object.entries(PROP_ART).map(([k, art]) => [`hell_prop_${k}`, art()])),
  ...Object.fromEntries(
    (['s', 'm', 'l'] as const).flatMap((k, i) => {
      const [w, h] = HELL_POOLS[k].size
      return [0, 1, 2].map((f) => [`hell_pool_${k}_${f}`, lavaPool(w, h, f, 0x7a0 + i * 31)])
    }),
  ),
  ...Object.fromEntries([0, 1, 2].map((f) => [`hell_river_${f}`, lavaRiver(f)])),
  ...Object.fromEntries((['a', 'b'] as const).flatMap((k) => [0, 1].map((f) => [`hell_crack_${k}_${f}`, lavaCrack(k, f)]))),
  hell_vent_healed: vent('healed', 0),
  ...Object.fromEntries([0, 1, 2].map((f) => [`hell_vent_warn_${f}`, vent('warn', f)])),
  ...Object.fromEntries([0, 1, 2].map((f) => [`hell_vent_burst_${f}`, vent('burst', f)])),
  hell_vent_cool: vent('cool', 0),
  ...Object.fromEntries([0, 1].map((f) => [`hell_altar_${f}`, altar('lit', f)])),
  hell_altar_broken: altar('broken', 0),
  hell_altar_glyph: altarGlyph(),
}
