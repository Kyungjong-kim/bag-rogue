import { createRandom } from '../../../core/rng'
import type { Palette, Sprite } from '../grid'
import { PALETTE_0X72 as C } from '../gen/0x72'
import { Grid, at, blobMask, int, n4, valueNoise } from './draw'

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
}

/** Palette chars only the lava may use (pools, river, cracks, the vent's fire). */
export const HELL_LAVA_CHARS = 'OAYyBzj'
/** Palette chars only the altar's fire may use. */
export const HELL_ALTAR_CHARS = 'Ck'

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

function line(g: Grid, x0: number, y0: number, x1: number, y1: number, ch: string): void {
  const n = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0), 1)
  for (let i = 0; i <= n; i++) g.set(Math.round(x0 + ((x1 - x0) * i) / n), Math.round(y0 + ((y1 - y0) * i) / n), ch)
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
    [[2, 5, 'rrrdrr']], [[9, 2, 'ddrdd'], [3, 12, 'rrur']], [[1, 9, 'rrdr']], [[6, 3, 'rrrdd'], [11, 11, 'rrr']], [], [[4, 13, 'rurrr']],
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
  if (n === 1 || n === 4) {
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

/** Drifted ash: a grey film, thicker in the middle, thinning out over the basalt. */
function ashPatch(kind: PatchKind, seed: number): Sprite {
  const [w, h] = HELL_PATCH_SIZES[kind]
  const r = createRandom(seed)
  const m = blobMask(r, w, h, 2)
  const core = blobMask(r, w, h, Math.round(h / 3.5))
  const noise = valueNoise(r, w, h, 4)
  const g = new Grid(w, h)
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if (!at(m, x, y)) continue
      const dense = at(core, x, y) ? 0.85 : 0.35
      if (r() < dense + noise(x, y) * 0.2) g.set(x, y, at(core, x, y) && noise(x, y) > 0.55 ? 'r' : 'X')
    }
  }
  return sprite(g.rows())
}

/**
 * An old lava flow, cooled black: a dark crust in a lobed tongue, ropy ridges (pahoehoe) curving across it, lit on
 * their upper side; a few dark-red glints where it is still warm underneath (not lava orange: it is safe to walk).
 */
function crustPatch(kind: PatchKind, seed: number): Sprite {
  const [w, h] = HELL_PATCH_SIZES[kind]
  const r = createRandom(seed)
  const m = blobMask(r, w, h, 1)
  const g = new Grid(w, h)
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if (!at(m, x, y)) continue
      if (n4(m, x, y) < 4 && r() < 0.4) continue
      g.set(x, y, 'K')
    }
  }
  // ropy ridges: arcs bulging downstream (to the right)
  for (let cx = 3; cx < w - 2; cx += int(r, 4, 8)) {
    for (let y = 1; y < h - 1; y++) {
      const x = Math.round(cx + Math.sin(((y + 0.5) / h) * Math.PI) * 3)
      if (g.get(x, y) === 'K') g.set(x, y, 'H')
      if (g.get(x + 1, y) === 'K' && r() < 0.6) g.set(x + 1, y, 'D')
    }
  }
  for (let i = 0; i < (w * h) / 120; i++) {
    const x = int(r, 2, w - 3)
    const y = int(r, 2, h - 3)
    if (g.get(x, y) === 'D' || g.get(x, y) === 'K') g.set(x, y, 'R')
  }
  return sprite(g.rows())
}

/** A scorch mark: black soot in the middle, a ragged darker rim, a few soot specks thrown out. */
function scorchPatch(kind: PatchKind, seed: number): Sprite {
  const [w, h] = HELL_PATCH_SIZES[kind]
  const r = createRandom(seed)
  const m = blobMask(r, w, h, 2)
  const core = blobMask(r, w, h, Math.round(h / 3))
  const g = new Grid(w, h)
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if (!at(m, x, y)) continue
      if (n4(m, x, y) < 4 && r() < 0.45) continue
      g.set(x, y, at(core, x, y) ? 'D' : 'K')
    }
  }
  for (let i = 0; i < 6; i++) g.set(int(r, 0, w - 1), int(r, 0, h - 1), 'K')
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

/** One basalt column seen from above at 3/4: a hexagonal lit top, a lit left face and a shaded right face, cracks. */
function column(g: Grid, cx: number, top: number, height: number, rx: number): void {
  const faceTop = top + 2
  for (let y = faceTop; y <= faceTop + height; y++) {
    for (let x = cx - rx; x <= cx + rx; x++) g.set(x, y, x < cx - 1 ? 't' : x <= cx + 1 ? 's' : x < cx + rx ? 'r' : 'p')
  }
  // horizontal fractures across the column
  for (let y = faceTop + 5; y < faceTop + height; y += 7) for (let x = cx - rx; x <= cx + rx; x++) if ((x + y) % 5 !== 0) g.set(x, y, x < cx ? 's' : 'p')
  // hexagonal top: lit rim on the left, the far edge in light
  stamp(g, cx - rx, top, [
    `.${'t'.repeat(rx * 2 - 1)}.`,
    `t${'s'.repeat(rx * 2 - 1)}r`,
    `t${'s'.repeat(rx - 1)}${'r'.repeat(rx)}r`,
    `.${'r'.repeat(rx * 2 - 1)}.`,
  ])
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
    '....tttt........',
    '..ttssssrr......',
    '.tsssssrrrrp....',
    'tsssssrrrrppp...',
    'tssssrrrrrpppp..',
    '.ssrrrrRrrpppp..',
    '.rrrrrRppppppV..',
    '..rrrppppppVV...',
    '...pppppVVV.....',
  ])
  outline(g)
  groundShadow(g, 9, 12.5, 8, 1.7)
  return sprite(g.rows())
}

/** An obelisk of black stone, tapering, faint red runes down its face, lit on the left. */
function obelisk(): Sprite {
  const g = new Grid(14, 38)
  for (let y = 2; y <= 31; y++) {
    const half = 2 + Math.floor((y - 2) / 10)
    for (let x = 7 - half; x <= 6 + half; x++) g.set(x, y, x < 6 ? 't' : x === 6 ? 's' : x < 6 + half ? 'r' : 'p')
  }
  stamp(g, 5, 0, ['.t.', 'tsr'])
  for (const y of [8, 13, 18, 23]) {
    g.set(6, y, 'm')
    g.set(7, y + 1, 'm')
    g.set(6, y + 2, 'm')
  }
  for (let x = 2; x <= 11; x++) for (const y of [32, 33]) g.set(x, y, y === 32 ? (x < 6 ? 't' : 's') : x < 9 ? 'r' : 'p')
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
 * Lava body tone at (x, y) for frame f: amber base, orange currents, yellow crests where it wells up, dark crust
 * plates drifting; the pattern shifts frame to frame (2–3 frame shimmer).
 */
function lavaAt(noise: (x: number, y: number) => number, x: number, y: number, f: number): string {
  const v = noise(x + f * 2, y + (f % 2))
  if (v > 0.78) return 'Y'
  if (v > 0.62) return 'B'
  if (v > 0.42) return 'O'
  if (v < 0.12) return 'z'
  return 'A'
}

/**
 * A lava pool, drawn as a depression (manual 04 §3): far (top) edge ground → darker ring → 2 px shadow band → lava;
 * near (bottom) edge lava → dark bank line → lit basalt lip outermost. `body` is the hit/collider ellipse.
 */
function lavaPool(w: number, h: number, frame: number, seed: number): Sprite {
  const r = createRandom(seed)
  const noise = valueNoise(r, w + 8, h + 4, 3)
  const wob = valueNoise(r, w, h, 6)
  const cx = w / 2
  const cy = h / 2
  const rx = w / 2 - 1.5
  const ry = h / 2 - 1.5
  const inside = (x: number, y: number, k: number): boolean => Math.hypot((x + 0.5 - cx) / (rx * k), (y + 0.5 - cy) / (ry * k)) * (1 + (wob(x, y) - 0.5) * 0.12) < 1
  const g = new Grid(w, h)
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if (!inside(x, y, 1)) continue
      const near = y + 0.5 > cy
      if (!inside(x, y + 1, 1) && near) g.set(x, y, 'H') // the lit lip, outermost on the near side
      else if (!inside(x, y + 2, 1) && near) g.set(x, y, 'D') // the dark bank line inside it
      else if (!inside(x, y - 1, 1) && !near) g.set(x, y, 'K') // a darker ring of ground at the far edge
      else if ((!inside(x, y - 2, 1) || !inside(x, y - 3, 1)) && !near) g.set(x, y, 'D') // the far wall's shadow band
      else if (!inside(x - 1, y, 1) || !inside(x + 1, y, 1)) g.set(x, y, 'D')
      else g.set(x, y, lavaAt(noise, x, y, frame))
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
 * A straight run of lava river, left to right, tileable (both banks repeat every `size[0]` px): far bank shadow band,
 * the flow with currents running along it, near bank dark line and lit lip. Frames shift the current downstream.
 */
function lavaRiver(frame: number): Sprite {
  const [W, H] = HELL_RIVER.size
  const g = new Grid(W, H)
  const r = createRandom(0x71e)
  const noise = valueNoise(r, W + 16, H, 4)
  const far = (x: number): number => 4 + Math.round(Math.sin((x / W) * Math.PI * 2) * 1.5 + Math.sin((x / W) * Math.PI * 4 + 1) * 0.8)
  const near = (x: number): number => H - 4 + Math.round(Math.sin((x / W) * Math.PI * 2 + 2) * 1.5)
  for (let x = 0; x < W; x++) {
    const a = far(x)
    const b = near(x)
    g.set(x, a - 1, 'K')
    for (let y = a; y <= b; y++) {
      const v = noise((x + frame * 3) % W, y)
      g.set(x, y, y <= a + 1 ? 'D' : v > 0.75 ? 'Y' : v > 0.58 ? 'B' : v > 0.38 ? 'O' : v < 0.12 ? 'z' : 'A')
    }
    g.set(x, b + 1, 'D')
    g.set(x, b + 2, 'H')
  }
  return sprite(g.rows())
}

/** River piece: size, and the lava band (collider) as a rect relative to the sprite's top-left: rows y0..y1 inclusive. */
export const HELL_RIVER = { size: [64, 28], band: { y0: 3, y1: 25 }, frames: 3, fps: 4 } as const

/**
 * A lava crack in the floor (walkable, burns): a charred rim (`K`), dark walls, a 2–4 px glowing core; floor class, no
 * lip. Two frames: the glow pulses.
 */
function lavaCrack(kind: 'a' | 'b', frame: number): Sprite {
  const [w, h] = HELL_CRACKS[kind].size
  const g = new Grid(w, h)
  const r = createRandom(kind === 'a' ? 0xc4a : 0xc4b)
  const path: [number, number, number][] = []
  let y = kind === 'a' ? h / 2 : 3
  for (let x = 2; x < w - 2; x++) {
    y += kind === 'a' ? (r() - 0.5) * 1.2 : 0.4 + (r() - 0.5) * 0.9
    y = Math.max(3, Math.min(h - 4, y))
    const half = 1 + Math.round(Math.sin((x / w) * Math.PI) * 1.4)
    path.push([x, Math.round(y), half])
  }
  if (kind === 'b') {
    // a branch leaving the middle
    const [bx, by] = path[Math.floor(path.length / 2)] ?? [w / 2, h / 2]
    for (let k = 1; k < 9; k++) path.push([bx + k, by - Math.round(k * 0.6), k < 5 ? 1 : 0])
  }
  for (const [x, cy, half] of path) {
    for (let dy = -half - 2; dy <= half + 2; dy++) {
      const yy = cy + dy
      const d = Math.abs(dy)
      const ch = d <= half - 1 ? (frame === 1 && d === 0 ? 'Y' : d === 0 ? 'B' : 'O') : d <= half ? 'A' : d === half + 1 ? 'D' : r() < 0.6 ? 'K' : '.'
      const cur = g.get(x, yy)
      if (cur === '.' || 'KDA'.indexOf(cur) > 'KDA'.indexOf(ch)) g.set(x, yy, ch)
    }
  }
  return sprite(g.rows())
}

export const HELL_CRACKS = { a: { size: [44, 12] }, b: { size: [36, 20] }, frames: 2, fps: 3 } as const

// ---------------------------------------------------------------- hazard: fire vents

/**
 * Fire vent (spec §2): a small crater, pivot = the hole's centre. `cold`: a low basalt cone round a black hole.
 * `heat_{0,1}`: the hole glows red, smoke rising (warning). `burst_{0..2}`: a column of fire out of the hole, its
 * base spreading to the hit circle (radius 22, a 44×22 ellipse on the floor).
 */
export const HELL_VENT = { size: [48, 56], pivot: [24, 46], hitRadius: 22, heatFrames: 2, burstFrames: 3, fps: 10 } as const

function ventCone(g: Grid, px: number, py: number): void {
  for (let y = py - 5; y <= py + 4; y++) {
    for (let x = px - 9; x <= px + 9; x++) {
      const d = Math.hypot((x + 0.5 - px) / 9, (y + 0.5 - py) / 4.5)
      if (d >= 1) continue
      const hole = Math.hypot((x + 0.5 - px) / 4, (y + 0.5 - py + 0.5) / 2) < 1
      g.set(x, y, hole ? 'D' : y < py - 1 ? (x < px ? 't' : 's') : x > px + 4 ? 'p' : 'r')
    }
  }
}

function vent(state: 'cold' | 'heat' | 'burst', frame: number): Sprite {
  const [W, H] = HELL_VENT.size
  const [px, py] = HELL_VENT.pivot
  const g = new Grid(W, H)
  if (state === 'burst') {
    // the burst's footprint on the floor: a ring of flame at the hit radius, brighter inward
    const R = HELL_VENT.hitRadius * ([0.55, 0.9, 1][frame] ?? 1)
    for (let y = 0; y < H; y++) {
      for (let x = 0; x < W; x++) {
        const d = Math.hypot((x + 0.5 - px) / R, (y + 0.5 - py) / (R / 2))
        if (d < 1) g.set(x, y, d > 0.82 ? 'z' : d > 0.6 ? 'A' : 'O')
      }
    }
  }
  ventCone(g, px, py)
  if (state === 'heat') {
    for (let x = px - 3; x <= px + 3; x++) g.set(x, py - 1, frame === 0 ? 'R' : 'j')
    g.set(px, py - 1, frame === 0 ? 'j' : 'O')
    // smoke rising and drifting
    const smoke: readonly (readonly [number, number])[] = frame === 0 ? [[0, -5], [1, -7], [0, -9], [-1, -11]] : [[1, -6], [0, -8], [1, -10], [2, -12], [1, -14]]
    for (const [dx, dy] of smoke) {
      g.set(px + dx, py + dy, 'r')
      g.set(px + dx + 1, py + dy, 'X')
    }
  }
  if (state === 'burst') {
    // the column: wide at the hole, tapering and licking upward; yellow core, orange, red-brown edges
    const top = [30, 6, 14][frame] ?? 14
    for (let y = top; y <= py; y++) {
      const t = (py - y) / (py - top)
      const half = Math.round((frame === 0 ? 3 : 6) * (1 - t * 0.7) + Math.sin(y * 0.9 + frame * 2) * 1.2)
      for (let dx = -half; dx <= half; dx++) {
        const d = Math.abs(dx) / Math.max(1, half)
        g.set(px + dx, y, d < 0.35 && t < 0.8 ? 'Y' : d < 0.7 ? 'B' : d < 0.9 ? 'O' : 'A')
      }
    }
    for (const [dx, dy] of [[-7, -20], [6, -26], [-4, -34], [8, -14]] as const) if (frame > 0) g.set(px + dx, py + dy - frame * 2, 'y')
  }
  return sprite(g.rows())
}

// ---------------------------------------------------------------- gimmick: demon altar

/**
 * Demon altar (spec §3, a structure): a black stone slab on two thick legs, curled horns at its back corners, a horned
 * skull on the front, two iron bowls burning crimson (2 frames) — crimson, never lava orange. `broken`: the slab
 * split and fallen in, the fire out, rubble. Rect footprint (the legs' base).
 */
export const HELL_ALTAR = { size: [32, 30], collider: rectC(32, 30, 3, 21, 28, 26), glyphRadius: 30, frames: 2, fps: 6 } as const

function altar(state: 'lit' | 'broken', frame: number): Sprite {
  const [W, H] = HELL_ALTAR.size
  const g = new Grid(W, H)
  if (state === 'lit') {
    // curled horns rising behind the slab's back corners
    stamp(g, 1, 1, ['c.....', 'ec....', '.eo...', '.oe...', '..oen.', '...nn.'])
    stamp(g, 25, 1, ['.....c', '....ce', '...oe.', '...eo.', '.neo..', '.nn...'])
    // slab: lit top face, front face
    for (let y = 9; y <= 21; y++) {
      for (let x = 4; x <= 27; x++) {
        const top = y <= 13
        g.set(x, y, top ? (y === 9 || x === 4 ? 't' : x === 27 ? 'r' : 's') : x === 27 ? 'p' : y === 21 ? 'p' : 'r')
      }
    }
    // legs
    for (let y = 22; y <= 25; y++) for (const x0 of [6, 22]) for (let x = x0; x < x0 + 5; x++) g.set(x, y, x === x0 ? 's' : x === x0 + 4 ? 'V' : 'p')
    // the skull on the front face, faint red runes
    stamp(g, 13, 15, ['c....c', '.ceeo.', 'ceeeeo', 'eDReDR', '.eeeo.'])
    for (const x of [7, 10, 21, 24]) g.set(x, 17, 'm')
    // two iron bowls on the slab's front corners, burning red (not lava orange) round a white core
    for (const bx of [8, 22]) {
      stamp(g, bx - 2, 11, ['tssrp', '.srp.'])
      const flame = frame === 0 ? ['..k..', '.kCk.', '.CwC.', 'kCwCk', '.CCC.'] : ['.k...', '..kk.', '.kCCk', 'kCwCk', '.CCC.']
      stamp(g, bx - 2, 6, flame)
    }
  } else {
    // split slab fallen in, the horns snapped, no fire
    stamp(g, 3, 8, ['c..', 'ec.', '.o.'])
    for (let y = 12; y <= 21; y++) {
      for (let x = 4; x <= 27; x++) {
        const gap = Math.abs(x - 15 - Math.round((y - 12) * 0.3)) < 1
        if (gap) continue
        const sag = x > 15 ? Math.round((x - 15) / 4) : 0
        if (y < 12 + sag) continue
        g.set(x, y, y <= 15 + sag ? (x < 15 ? 's' : 'r') : x === 27 ? 'p' : 'r')
      }
    }
    for (let y = 22; y <= 25; y++) for (const x0 of [6, 22]) for (let x = x0; x < x0 + 5; x++) g.set(x, y, x === x0 ? 's' : 'p')
    stamp(g, 1, 22, ['ts', 'rp'])
    stamp(g, 28, 23, ['tsr', '.rp'])
    stamp(g, 11, 17, ['ceeo', 'eDDe'])
  }
  outline(g)
  groundShadow(g, 16.5, 27, 14, 1.8)
  return sprite(g.rows())
}

/** The altar's floor glyph: a faint red circle (radius 30) with a five-pointed star, drawn on the floor (no outline). */
function altarGlyph(): Sprite {
  const R = HELL_ALTAR.glyphRadius
  const S = R * 2 + 3
  const c = S / 2
  const g = new Grid(S, S)
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) if (Math.abs(Math.hypot(x + 0.5 - c, y + 0.5 - c) - R) < 0.55) g.set(x, y, 'm')
  const pts = Array.from({ length: 5 }, (_, i) => {
    const a = -Math.PI / 2 + (i * 2 * Math.PI) / 5
    return [c - 0.5 + Math.cos(a) * (R - 1), c - 0.5 + Math.sin(a) * (R - 1)] as const
  })
  for (let i = 0; i < 5; i++) {
    const [x0, y0] = pts[i] ?? [0, 0]
    const [x1, y1] = pts[(i + 2) % 5] ?? [0, 0]
    line(g, x0, y0, x1, y1, 'm')
  }
  return sprite(g.rows())
}

// ---------------------------------------------------------------- set

const PROP_ART: Record<keyof typeof HELL_PROPS, () => Sprite> = {
  column: basaltColumn, columns: basaltColumns, boulder, obelisk, skulls: skullPile,
}

/**
 * Texture keys: `hell_base_{0..5}`, `hell_patch_{kind}`, `hell_decal_{kind}`, `hell_prop_{kind}`,
 * `hell_pool_{s,m,l}_{0..2}`, `hell_river_{0..2}`, `hell_crack_{a,b}_{0,1}`, `hell_vent_cold`, `hell_vent_heat_{0,1}`,
 * `hell_vent_burst_{0..2}`, `hell_altar_{0,1}`, `hell_altar_broken`, `hell_altar_glyph`. For review: not in `SPRITES` yet.
 */
export const SPRITES_HELL: Readonly<Record<string, Sprite>> = {
  ...Object.fromEntries([0, 1, 2, 3, 4, 5].map((n) => [`hell_base_${n}`, baseTile(n)])),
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
  hell_vent_cold: vent('cold', 0),
  ...Object.fromEntries([0, 1].map((f) => [`hell_vent_heat_${f}`, vent('heat', f)])),
  ...Object.fromEntries([0, 1, 2].map((f) => [`hell_vent_burst_${f}`, vent('burst', f)])),
  ...Object.fromEntries([0, 1].map((f) => [`hell_altar_${f}`, altar('lit', f)])),
  hell_altar_broken: altar('broken', 0),
  hell_altar_glyph: altarGlyph(),
}
