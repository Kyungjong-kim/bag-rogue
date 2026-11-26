import { createRandom } from '../../../core/rng'
import type { Palette, Sprite } from '../grid'
import { PALETTE_0X72 as C } from '../gen/0x72'
import { Grid, at, blobMask, int, n4 } from './draw'

/**
 * 지옥 (hell) floor and gimmick assets, by layer (hell spec §1–§4), 0x72 palette plus one stone colour (HELL_STONE).
 * v3 (user-approved 2026-11-26): hand-drawn floor, patches, decals, props and altar; the glowing hazards are pixelfx
 * renders in `gen/fx.ts` (HELL_LAVA, HELL_CRACK_LINES, HELL_VENT). Laid out by `FLOOR_SETS.hell` and `battle/hellField.ts`.
 * The ground is the 0x72 dark maroon #38262d (red-black basalt), redder and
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

// ---------------------------------------------------------------- hazards (pixelfx renders, gen/fx.ts)

/**
 * The glowing hazards are pixelfx renders (records/bagrogue/hell-*, converted into `gen/fx.ts` through FX_SOURCES):
 * lava pools `fx_hell_pool_{s,m,l}_{0..2}` and river stretches `fx_hell_river_{m,l}_{0..2}` (3 frames, centred; drawn as
 * depressions: far bank dark, near bank dark line then the lit lip), the walkable cracks `fx_hell_crack_{a,b}_{0,1}`
 * (a split sunk in the basalt, centred; the burn line is `HELL_CRACK_LINES`), the fire vent `fx_hell_fissure_{0..7}`
 * (healed scar, the split growing in three stages, three eruption frames, cooling; pivot = the fissure's centre).
 */
export const HELL_LAVA = {
  s: { size: [32, 16], key: 'fx_hell_pool_s' },
  m: { size: [48, 24], key: 'fx_hell_pool_m' },
  l: { size: [64, 30], key: 'fx_hell_pool_l' },
  river_m: { size: [80, 30], key: 'fx_hell_river_m' },
  river_l: { size: [120, 34], key: 'fx_hell_river_l' },
  frames: 3,
  fps: 4,
} as const
/** The walkable cracks: art size and the burn line from the art's centre (the same numbers as pixelfx `CRACK_LINES`). */
export const HELL_CRACK_LINES = {
  a: { size: [84, 18], key: 'fx_hell_crack_a', trunk: [[-39, 0], [-26, 2], [-12, -1], [2, 1], [16, -2], [30, 1], [39, -1]] },
  b: { size: [64, 16], key: 'fx_hell_crack_b', trunk: [[-29, 1], [-17, -1], [-4, 2], [9, -1], [20, 1], [29, -1]] },
  frames: 2,
  fps: 3,
} as const
/** Fire vent frames in `fx_hell_fissure_{i}`: healed 0, the split growing 1-3, eruption 4-6, cooling 7. */
export const HELL_VENT = { size: [56, 62], pivot: [28, 48], key: 'fx_hell_fissure', healed: 0, crack: [1, 2, 3], erupt: [4, 5, 6], cool: 7 } as const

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
 * `hell_altar_{0,1}`, `hell_altar_broken`, `hell_altar_glyph`; the lava, cracks and vent are `fx_hell_*` (HELL_LAVA, HELL_CRACK_LINES,
 * HELL_VENT).
 */
export const SPRITES_HELL: Readonly<Record<string, Sprite>> = {
  ...Object.fromEntries([0, 1, 2, 3, 4, 5, 6, 7].map((n) => [`hell_base_${n}`, baseTile(n)])),
  ...Object.fromEntries((Object.keys(HELL_PATCH_SIZES) as PatchKind[]).map((k, i) => [`hell_patch_${k}`, PATCH_ART[k](k, 0x4e0 + i * 911)])),
  ...Object.fromEntries(Object.entries(DECALS).map(([k, rows]) => [`hell_decal_${k}`, sprite(rows)])),
  hell_decal_chain: chain(),
  ...Object.fromEntries(Object.entries(PROP_ART).map(([k, art]) => [`hell_prop_${k}`, art()])),
  ...Object.fromEntries([0, 1].map((f) => [`hell_altar_${f}`, altar('lit', f)])),
  hell_altar_broken: altar('broken', 0),
  hell_altar_glyph: altarGlyph(),
}
