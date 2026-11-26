import { createRandom } from '../../../core/rng'
import type { Palette, Sprite } from '../grid'
import { PALETTE_0X72 as C } from '../gen/0x72'
import { Grid, at, blobMask, int, n4, valueNoise } from './draw'

/**
 * 던전 (dungeon) floor assets, by layer, 0x72 palette plus one stone colour (DUNGEON_STONE). Laid out by
 * `FLOOR_SETS.dungeon`. The ground is the 0x72 dungeon floor's own dark purple-brown (#483b3a), darker and warmer than the
 * fortress's neutral grey and greyer than the camp's warm earth: old worn slabs with soft seams
 * and worn round corners, moss in a seam (the fortress is dressed grey ashlar). Props are dark old wood,
 * pale bone-coloured sandstone, grey grave stone and bone; nothing is saturated except a candle flame, so the
 * skeletons' bone white, the zombies' green and the demon's red stay the brightest things on the floor.
 *
 * a outline · G ground · H lit slab edge · W seam · L/X shade and shadow · n/o/D/c pale stone and bone ·
 * T/d/q wood · P/t/s/r/p grey stone and iron · Y/Z moss and slime · w damp · y/k old blood · b/f/A candle flame ·
 * living tombs only: E/F/e green glow · cursed candles only: C/I/j violet flame, x glyph
 */

/**
 * The one exception to the 0x72 palette: slab one step lighter than the ground, for the worn lit edges of the floor
 * slabs and the lit lip of cracks and pits. 0x72 jumps from the floor's #483b3a straight to #775c55, which as an
 * edge colour makes the floor busy and bright.
 */
export const DUNGEON_STONE = '#5b4a47'

const P: Palette = {
  a: C.a, G: C.q, H: DUNGEON_STONE, W: C.W, L: C.L, X: C.X,
  n: C.n, o: C.o, D: C.D, c: C.c,
  T: C['%'], d: C['$'], q: C.q, M: C.M,
  P: C.P, S: C.S, t: C.t, s: C.s, r: C.r, p: C.p, V: C.V,
  Y: C.Y, Z: C.Z, w: C.w,
  y: C.y, k: C.k,
  b: C.b, f: C['5'], A: C.A,
  // living tombs only: the green glow leaking from the cracks
  E: C.Q, F: C['6'], e: C.m,
  // cursed candle ring only: violet-pink flames, pale core, the faint purple floor glyph
  C: C.C, I: C.T, j: C.d, x: C.x,
}

/** Palette chars only the living tombs may use (their green glow). */
export const DUNGEON_TOMB_CHARS = 'EFe'
/** Palette chars only the cursed candle ring may use (its violet flames and glyph). */
export const DUNGEON_CURSE_CHARS = 'CIjx'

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

/** A 1 px contact shadow under the lowest pixel of every column (decals). */
function contactShadow(g: Grid): void {
  for (let x = 0; x < g.w; x++) {
    for (let y = g.h - 2; y >= 0; y--) {
      if (g.get(x, y) === '.') continue
      if (g.get(x, y + 1) === '.') g.set(x, y + 1, 'X')
      break
    }
  }
}

function line(g: Grid, x0: number, y0: number, x1: number, y1: number, ch: string): void {
  const n = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0), 1)
  for (let i = 0; i <= n; i++) g.set(Math.round(x0 + ((x1 - x0) * i) / n), Math.round(y0 + ((y1 - y0) * i) / n), ch)
}

/** Rect collider flush with a footprint given in sprite pixels (inclusive), relative to the bottom-centre pivot. */
const rectC = (w: number, h: number, x0: number, y0: number, x1: number, y1: number) =>
  ({ kind: 'rect', dx: (x0 + x1 + 1) / 2 - w / 2, dy: (y0 + y1 + 1) / 2 - h, hw: (x1 - x0 + 1) / 2, hh: (y1 - y0 + 1) / 2 }) as const

// ---------------------------------------------------------------- layer 1: ground

/**
 * Old floor slabs, laid in courses like the fortress floor so no seam outlines each tile: the top row is the course
 * seam except where the edge is open (a long slab in `DUNGEON_OPEN_SPAN` crosses it; `FLOOR_SETS.dungeon.baseEdges`
 * matches edges by a world-space hash), vertical seams sit inside the tile. Seams are one step below the ground (`W`),
 * the worn top and left edge of each slab one step above (`H`), corners worn round; few cracks, a pit, moss in a seam.
 */
interface Slabs {
  top: 0 | 1
  bottom: 0 | 1
  /** Seams: vertical [x, y0, y1] and horizontal [y, x0, x1], inclusive. */
  v: readonly (readonly [number, number, number])[]
  h: readonly (readonly [number, number, number])[]
  cracks: readonly (readonly [x: number, y: number, steps: string])[]
  pits: number
  /** Moss on seam pixels: [x, y]. */
  moss: readonly (readonly [number, number])[]
  /** v2 variant wear: a long crack, a chunk knocked out of a corner (a small depression), a damp darker slab. */
  wear?: 'crack' | 'chunk' | 'damp'
}
/** Columns of a long slab crossing an open course edge. */
export const DUNGEON_OPEN_SPAN = [5, 12] as const
/** Top and bottom edge of each base tile (`dungeon_base_{i}`), for the layout: 1 = open. */
export const DUNGEON_BASE_EDGES: readonly (readonly [0 | 1, 0 | 1])[] = [[0, 0], [0, 0], [0, 0], [1, 0], [0, 1], [1, 1], [0, 0], [0, 0], [0, 0]]
const BASE_SLABS: readonly Slabs[] = [
  { top: 0, bottom: 0, v: [[10, 1, 15]], h: [], cracks: [], pits: 1, moss: [] },
  { top: 0, bottom: 0, v: [[4, 1, 15]], h: [], cracks: [[8, 6, 'rrdrr']], pits: 0, moss: [[4, 11]] },
  { top: 0, bottom: 0, v: [], h: [], cracks: [], pits: 2, moss: [] },
  // a long slab comes down from the tile above and ends on row 8
  { top: 1, bottom: 0, v: [[4, 0, 15], [13, 0, 8]], h: [[8, 5, 12]], cracks: [], pits: 1, moss: [] },
  // a long slab starts on row 9 and runs on into the tile below
  { top: 0, bottom: 1, v: [[4, 9, 15], [13, 1, 15]], h: [[8, 5, 12]], cracks: [], pits: 1, moss: [] },
  { top: 1, bottom: 1, v: [[4, 0, 15], [13, 0, 15]], h: [[7, 5, 12]], cracks: [], pits: 0, moss: [[13, 3]] },
  // v2 variants (closed edges), to break the grid: a cracked slab, a slab with a chunk knocked out, a damp slab
  { top: 0, bottom: 0, v: [[9, 1, 15]], h: [], cracks: [[1, 9, 'rrurrr'], [10, 4, 'rrdrr']], pits: 0, moss: [], wear: 'crack' },
  { top: 0, bottom: 0, v: [[7, 1, 15]], h: [], cracks: [], pits: 1, moss: [], wear: 'chunk' },
  { top: 0, bottom: 0, v: [[11, 1, 15]], h: [], cracks: [], pits: 0, moss: [[11, 6]], wear: 'damp' },
]

function baseTile(n: number): Sprite {
  const r = createRandom(0xd0e + n * 6151)
  const s = BASE_SLABS[n] ?? BASE_SLABS[0]
  if (!s) throw new Error('no slab layout')
  const [o0, o1] = DUNGEON_OPEN_SPAN
  const open = (x: number): boolean => x >= o0 && x <= o1
  const seam = (x: number, y: number): boolean => {
    if (y < 0 || x < 0 || x > 15) return false // the row above is slab; neighbours' seams never sit on the tile edge
    if (y === 0) return !(s.top === 1 && open(x))
    if (y >= 16) return !(s.bottom === 1 && open(x)) // the next tile's course seam
    return s.v.some(([jx, y0, y1]) => x === jx && y >= y0 && y <= y1) || s.h.some(([jy, x0, x1]) => y === jy && x >= x0 && x <= x1)
  }
  const g = new Grid(16, 16, 'G')
  for (let y = 0; y < 16; y++) {
    for (let x = 0; x < 16; x++) {
      if (seam(x, y)) {
        g.set(x, y, 'W')
        continue
      }
      const up = seam(x, y - 1)
      const left = seam(x - 1, y)
      // worn round corners where two seams meet
      if ((up || seam(x, y + 1)) && (left || seam(x + 1, y))) g.set(x, y, 'W')
      else if ((up || left) && r() < 0.8) g.set(x, y, 'H')
    }
  }
  for (const [x0, y0, steps] of s.cracks) {
    let [x, y] = [x0, y0]
    for (const st of steps) {
      if (g.get(x, y) === 'G') g.set(x, y, 'W')
      if (st !== 'd' && g.get(x, y + 1) === 'G') g.set(x, y + 1, 'H')
      x += st === 'r' ? 1 : 0
      y += st === 'd' ? 1 : st === 'u' ? -1 : 0
    }
  }
  for (let i = 0, tries = 0; i < s.pits && tries < 40; tries++) {
    const x = int(r, 2, 12)
    const y = int(r, 2, 12)
    if ([[x, y], [x + 1, y], [x + 1, y + 1]].some(([px, py]) => g.get(px ?? 0, py ?? 0) !== 'G')) continue
    g.set(x, y, 'W')
    g.set(x + 1, y + 1, 'H')
    i++
  }
  for (const [x, y] of s.moss) {
    g.set(x, y, 'Z')
    g.set(x, y + 1, 'Z')
  }
  if (s.wear === 'chunk') {
    // a corner knocked out of the slab: a small hollow — dark at its far (top-left) edge, the lit lip on its near side
    for (const [x, y, ch] of [[1, 1, 'X'], [2, 1, 'X'], [3, 1, 'X'], [1, 2, 'X'], [2, 2, 'L'], [3, 2, 'L'], [1, 3, 'L'], [2, 3, 'L'], [3, 3, 'W'], [1, 4, 'H'], [2, 4, 'H'], [3, 4, 'H'], [4, 2, 'H'], [4, 3, 'H']] as const) g.set(x, y, ch)
  }
  if (s.wear === 'damp') {
    // the slab gone darker in a soft patch, two wet glints
    const lobes = [[4, 5, 2.4, 1.3], [5.5, 6, 1.6, 1.1], [6.5, 11, 2.8, 1.5]] as const
    for (let y = 2; y <= 14; y++) {
      for (let x = 1; x <= 10; x++) {
        const inside = lobes.some(([lx, ly, rx, ry]) => Math.hypot((x + 0.5 - lx) / rx, (y + 0.5 - ly) / ry) < 1)
        if (inside && g.get(x, y) === 'G') g.set(x, y, 'W')
      }
    }
    g.set(3, 5, 'w')
  }
  return sprite(g.rows())
}

// ---------------------------------------------------------------- layer 2: patches (flat floor cover)

export const DUNGEON_PATCH_SIZES = {
  cracked_m: [28, 14], cracked_l: [44, 20],
  damp_m: [32, 16], damp_l: [48, 22],
  slime_m: [26, 13], slime_l: [40, 18],
  dirt_m: [32, 16], dirt_l: [48, 22],
  stain_m: [22, 12], stain_l: [34, 16],
} as const
type PatchKind = keyof typeof DUNGEON_PATCH_SIZES

/** Cracks spreading from a point: a few branching dark lines, each with its lit lower lip, a sunken shard or two. */
function crackedPatch(kind: PatchKind, seed: number): Sprite {
  const [w, h] = DUNGEON_PATCH_SIZES[kind]
  const r = createRandom(seed)
  const g = new Grid(w, h)
  const cx = w / 2
  const cy = h / 2
  const arms = int(r, 4, 6)
  for (let i = 0; i < arms; i++) {
    let a = (i / arms) * Math.PI * 2 + r() * 0.6
    let x = cx
    let y = cy
    const len = (w / 2) * (0.6 + r() * 0.4)
    for (let k = 0; k < len; k++) {
      a += (r() - 0.5) * 0.5
      x += Math.cos(a)
      y += Math.sin(a) * 0.55
      const px = Math.round(x)
      const py = Math.round(y)
      if (px < 1 || py < 1 || px > w - 2 || py > h - 2) break
      g.set(px, py, 'X')
      if (g.get(px, py + 1) === '.') g.set(px, py + 1, 'H')
      // a short side branch
      if (r() < 0.08) for (let j = 1; j <= 3; j++) g.set(px + j, py + (r() < 0.5 ? -j : j) * 0.5, 'X')
    }
  }
  // a sunken shard at the centre
  for (let y = -1; y <= 1; y++) for (let x = -2; x <= 2; x++) if (g.get(Math.round(cx + x), Math.round(cy + y)) === '.') g.set(Math.round(cx + x), Math.round(cy + y), 'W')
  g.set(Math.round(cx - 2), Math.round(cy - 1), 'L')
  return sprite(g.rows())
}

/** A damp stain: the slabs gone darker in a blob, darkest in the middle, a few dark wet glints. */
function dampPatch(kind: PatchKind, seed: number): Sprite {
  const [w, h] = DUNGEON_PATCH_SIZES[kind]
  const r = createRandom(seed)
  const m = blobMask(r, w, h, 1)
  const core = blobMask(r, w, h, Math.round(h / 3.5))
  const noise = valueNoise(r, w, h, 4)
  const g = new Grid(w, h)
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if (!at(m, x, y)) continue
      const edge = n4(m, x, y) < 4
      if (edge && r() < 0.5) continue
      g.set(x, y, at(core, x, y) && noise(x, y) > 0.35 ? 'L' : 'W')
    }
  }
  for (let i = 0; i < (w * h) / 90; i++) {
    const x = int(r, 2, w - 3)
    const y = int(r, 2, h - 3)
    if (at(core, x, y)) g.set(x, y, 'w')
  }
  return sprite(g.rows())
}

/** Slime: a dull green-black film seeping along the floor, lighter moss-green only on a few lumps. */
function slimePatch(kind: PatchKind, seed: number): Sprite {
  const [w, h] = DUNGEON_PATCH_SIZES[kind]
  const r = createRandom(seed)
  const m = blobMask(r, w, h, 1)
  const noise = valueNoise(r, w, h, 3)
  const g = new Grid(w, h)
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if (!at(m, x, y)) continue
      if (n4(m, x, y) < 4 && r() < 0.45) continue
      g.set(x, y, noise(x, y) > 0.55 ? 'Z' : 'W')
    }
  }
  for (let y = 1; y < h; y++) for (let x = 1; x < w; x++) if (g.get(x, y) === 'Z' && g.get(x - 1, y - 1) === 'W' && r() < 0.5) g.set(x, y, 'Y')
  return sprite(g.rows())
}

/** Scattered dirt: pale grains thick in the middle, thinning out over the slabs. */
function dirtPatch(kind: PatchKind, seed: number): Sprite {
  const [w, h] = DUNGEON_PATCH_SIZES[kind]
  const r = createRandom(seed)
  const m = blobMask(r, w, h, 2)
  const core = blobMask(r, w, h, Math.round(h / 3.5))
  const g = new Grid(w, h)
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if (!at(m, x, y)) continue
      const dense = at(core, x, y) ? 0.45 : 0.14
      if (r() < dense) g.set(x, y, r() < 0.7 ? 'H' : r() < 0.6 ? 'n' : 'W')
    }
  }
  return sprite(g.rows())
}

/** An old dark stain, long dried: dull crimson-black in the middle, a ragged darker rim, a few drops beside it. */
function stainPatch(kind: PatchKind, seed: number): Sprite {
  const [w, h] = DUNGEON_PATCH_SIZES[kind]
  const r = createRandom(seed)
  const m = blobMask(r, w - 4, h - 2, 1)
  const noise = valueNoise(r, w, h, 3)
  const g = new Grid(w, h)
  for (let y = 0; y < h - 2; y++) {
    for (let x = 0; x < w - 4; x++) {
      if (!at(m, x, y)) continue
      const edge = n4(m, x, y) < 4
      if (edge && r() < 0.4) continue
      g.set(x + 2, y + 1, edge || noise(x, y) < 0.4 ? 'L' : 'y')
    }
  }
  for (let i = 0; i < 4; i++) {
    const x = r() < 0.5 ? int(r, 0, 2) : int(r, w - 3, w - 1)
    g.set(x, int(r, 1, h - 2), 'L')
  }
  return sprite(g.rows())
}

const PATCH_ART: Record<PatchKind, (kind: PatchKind, seed: number) => Sprite> = {
  cracked_m: crackedPatch, cracked_l: crackedPatch,
  damp_m: dampPatch, damp_l: dampPatch,
  slime_m: slimePatch, slime_l: slimePatch,
  dirt_m: dirtPatch, dirt_l: dirtPatch,
  stain_m: stainPatch, stain_l: stainPatch,
}

// ---------------------------------------------------------------- layer 3: decals (walkable scatter)

/** Walkable scatter: lit left, shaded right, a 1 px contact shadow (X); no #222222 outline (that marks obstacles). */
const DECALS: Readonly<Record<string, readonly string[]>> = {
  bones: [
    '.c.......cD.',
    'cDDo....cDo.',
    '.oDDo..DDo..',
    '...oDDDDo...',
    '..cDDooDDo..',
    '.cDo....oDo.',
    '.oo......oo.',
    '.XXX....XXX.',
  ],
  skull: [
    '..cDDD..',
    '.cDDDDDo',
    'cDDDDDDo',
    'DLLDDLLo',
    'DLXDoLXo',
    '.DDDLDo.',
    '.oDoDoo.',
    '.XXXXXX.',
  ],
  ribs: [
    '..c.c.c.c...',
    '.cDcDcDcDo..',
    'cDDDDDDDDDDo',
    '.Do.Do.Do.o.',
    '.o..o..o..o.',
    '.X..X..X..X.',
  ],
  candle: [
    '..f..',
    '.fbf.',
    '..A..',
    '.cDo.',
    '.cDo.',
    '.Dno.',
    'oDDno',
    '.XXX.',
  ],
  candles: [
    '..f.......',
    '.fbf......',
    '..A....f..',
    '.cDo..fbf.',
    '.cDo...A..',
    '.cDo..cDo.',
    'oDno.oDDno',
    '.XXX..XXX.',
  ],
  cobweb: [
    'o.....o.....o.',
    '.o....o....o..',
    '..o..ooo..o...',
    '...oo.o.oo....',
    'ooo.o.o.o.ooo.',
    '...oo.o.oo....',
    '..o..ooo..o...',
    '.o....o....o..',
    'o.....o.....o.',
  ],
  pebbles: [
    '.oo.......',
    'oDnn..on..',
    'nnnL.onnL.',
    '.XX.on.XX.',
    '...onnL...',
    '....XXX...',
  ],
}

/** A length of iron chain: rings seen flat alternate with rings seen edge-on, sagging slightly. */
function chain(): Sprite {
  const g = new Grid(18, 6)
  for (let i = 0; i < 5; i++) {
    const x = 1 + i * 3
    const y = 1 + Math.round(Math.sin(i * 0.8) * 0.8)
    if (i % 2 === 0) stamp(g, x, y, ['PPt', 'P.r', 'trr'])
    else stamp(g, x, y + 1, ['.Ptr'])
  }
  contactShadow(g)
  return sprite(g.rows())
}

/** Broken bricks: angular blocks of the old slab stone (lit top, front, shaded side) and chips. */
function rubble(big: boolean): Sprite {
  const g = new Grid(big ? 15 : 11, big ? 8 : 6)
  const brick = (x0: number, y0: number, w: number, top: number, front: number): void => {
    for (let y = 0; y < top + front; y++) {
      const shift = y < top ? top - 1 - y : 0
      for (let x = 0; x < w; x++) g.set(x0 + x + shift, y0 + y, y < top ? (x === w - 1 ? 'n' : y === 0 || x === 0 ? 'D' : 'o') : x === w - 1 ? 'L' : 'n')
    }
  }
  if (big) {
    brick(0, 2, 6, 2, 3)
    brick(7, 0, 5, 2, 3)
    brick(11, 4, 3, 1, 2)
    brick(6, 5, 2, 1, 1)
  } else {
    brick(0, 1, 5, 2, 2)
    brick(6, 2, 3, 1, 2)
    brick(9, 0, 2, 1, 1)
  }
  contactShadow(g)
  return sprite(g.rows())
}

// ---------------------------------------------------------------- layer 4: obstacles

// ---------------------------------------------------------------- v2 shared rules (coordinator review, 2026-11-26)

/**
 * Grounding (rule A): a 1 px contact line of the darkest floor shade under every column of the object's bottom edge,
 * then a short shade one step below the floor (`W`) cast 2–3 px to the right and one row down, only on empty pixels.
 * Call after outline().
 */
function ground(g: Grid, cast = 3): void {
  const feet: [number, number][] = []
  for (let x = 0; x < g.w; x++) {
    for (let y = g.h - 1; y >= 0; y--) {
      if (g.get(x, y) === '.') continue
      feet.push([x, y + 1])
      break
    }
  }
  const base = Math.max(...feet.map(([, y]) => y))
  for (const [x, y] of feet) if (y >= base - 1 && g.get(x, y) === '.') g.set(x, y, 'X')
  const xs = feet.filter(([, y]) => y >= base - 1).map(([x]) => x)
  if (xs.length === 0) return
  const x0 = Math.min(...xs)
  const x1 = Math.max(...xs)
  for (let x = x0 + 2; x <= x1 + cast; x++) if (g.get(x, base + 1) === '.') g.set(x, base + 1, 'W')
  for (let k = 1; k <= cast; k++) for (let y = base - 2; y <= base; y++) if (g.get(x1 + k, y) === '.' && y >= base - 2 + k - 1) g.set(x1 + k, y, 'W')
}

/** Floor debris for broken states (rule C): small stone or wood chips lying on the ground. */
function chips(g: Grid, at: readonly (readonly [number, number])[], lit: string, mid: string, dark: string): void {
  at.forEach(([x, y], i) => {
    g.set(x, y, lit)
    g.set(x + 1, y, mid)
    if (i % 2 === 0) g.set(x, y + 1, mid)
    g.set(x + 1, y + 1, dark)
  })
}

/**
 * The living-tomb glow (rule C, the same on coffins and tombstones): a zigzag crack, 1 px of bright green in the gap,
 * 1 px of dark green round it; 2-frame pulse (frame 1 brighter, a few glow pixels spilling out).
 */
function lifeCrack(g: Grid, pts: readonly (readonly [number, number])[], frame: 0 | 1): void {
  for (const [x, y] of pts) {
    for (const [dx, dy] of [[-1, 0], [1, 0], [0, -1], [0, 1]] as const) {
      const c = g.get(x + dx, y + dy)
      if (c !== '.' && c !== 'a' && !pts.some(([px, py]) => px === x + dx && py === y + dy)) g.set(x + dx, y + dy, 'E')
    }
  }
  pts.forEach(([x, y], i) => g.set(x, y, frame === 1 ? (i % 3 === 0 ? 'e' : 'F') : 'F'))
}

// ---------------------------------------------------------------- layer 4: obstacles (v2)

/** Wood, lit → deep: old dark coffin wood (warm, rule B). */
const WOOD = ['T', 'd', 'q', 'L'] as const

type TombState = 'plain' | 'glow0' | 'glow1' | 'broken'

/**
 * A coffin lying left-right: the lid (narrow at the feet, widest at the shoulders) bevelled in three wood tones with a
 * 1 px highlight along its top edge, a pale cross and nails; side planks in shade; grounded (rule A). Living: the lid
 * split by the shared green life crack (rule C). Broken: the lid smashed in (its lit rim round the dark inside, snapped
 * boards across it) and wood chips on the floor.
 */
function coffin(state: TombState = 'plain'): Sprite {
  const W = 26
  const g = new Grid(W, 15)
  const half = (x: number): number => (x < 7 ? 2 + (x - 1) * 0.42 : 4.5 - (x - 7) * 0.09)
  const cy = 5
  const FRONT = 3
  for (let x = 1; x < W - 1; x++) {
    const hh = half(x)
    const top = Math.round(cy - hh)
    const bot = Math.round(cy + hh)
    for (let y = top; y <= bot; y++) {
      const lit = y === top || x === 1
      const shade = y === bot || x === W - 2
      g.set(x, y, y === top && x < 16 ? 'M' : lit ? WOOD[0] : shade ? WOOD[2] : y === cy + 1 && x > 2 && x < W - 3 ? WOOD[2] : WOOD[1])
    }
    for (let k = 1; k <= FRONT; k++) g.set(x, bot + k, k === 1 || k === FRONT ? WOOD[3] : x % 7 === 3 ? WOOD[3] : WOOD[2])
  }
  if (state === 'broken') {
    for (let x = 3; x <= 22; x++) {
      const hh = half(x) - 1.2
      for (let y = Math.round(cy - hh); y <= Math.round(cy + hh); y++) g.set(x, y, y <= cy - hh + 1 ? 'X' : 'V')
    }
    line(g, 5, 3, 11, 6, 'T')
    line(g, 5, 4, 11, 7, 'q')
    line(g, 15, 7, 21, 4, 'd')
    line(g, 15, 8, 21, 5, 'q')
  } else {
    line(g, 6, cy, 13, cy, 'o')
    line(g, 9, cy - 2, 9, cy + 2, 'o')
    g.set(6, cy, 'D')
    for (const x of [3, 17, 22]) g.set(x, cy - 2, 't')
  }
  if (state === 'glow0' || state === 'glow1') {
    lifeCrack(g, [[14, 3], [15, 4], [16, 4], [17, 5], [18, 5], [19, 4], [20, 4], [21, 5], [22, 6]], state === 'glow1' ? 1 : 0)
    if (state === 'glow1') for (const [x, y] of [[16, 1], [20, 2]] as const) g.set(x, y, 'E')
  }
  outline(g)
  if (state === 'broken') chips(g, [[0, 13], [23, 13]], 'T', 'd', 'q')
  ground(g)
  return sprite(g.rows())
}

/**
 * A grave stone (rule B): cool grey a step lighter than the floor, its round top and up-left rim catching a 1 px
 * highlight, the right side a step darker, an engraved cross, a low base, moss at the foot; grounded. Living: the
 * shared green life crack down the slab. Broken: snapped at mid height (a lit break), stone chips on the floor.
 */
function tombstone(state: TombState = 'plain'): Sprite {
  const W = 14
  const H = 21
  const g = new Grid(W, H)
  const top = state === 'broken' ? 10 : 1
  const inSlab = (x: number, y: number): boolean => {
    if (x < 2 || x > 11 || y < top || y > 16) return false
    if (state === 'broken') return y >= top + ((x * 3) % 4 === 0 ? 1 : 0) + (x > 7 ? 1 : 0)
    return y >= 5 || Math.hypot(x + 0.5 - 7, (y - 5) * 1.25) <= 5
  }
  for (let y = 0; y <= 16; y++) {
    for (let x = 0; x < W; x++) {
      if (!inSlab(x, y)) continue
      const rim = !inSlab(x, y - 1) || !inSlab(x - 1, y)
      g.set(x, y, rim ? (x < 7 && !inSlab(x, y - 1) ? 'P' : 't') : x >= 10 ? 'r' : 's')
    }
  }
  if (state !== 'broken') {
    line(g, 6, 6, 6, 12, 'p')
    line(g, 4, 8, 8, 8, 'p')
    g.set(7, 7, 'r')
  }
  for (let x = 1; x <= 12; x++) g.set(x, 17, x === 1 ? 't' : x >= 11 ? 'p' : 'r')
  for (let x = 1; x <= 12; x++) g.set(x, 16, x === 1 || x === 2 ? 't' : x >= 11 ? 'r' : 's')
  for (const [x, ch] of [[3, 'Z'], [4, 'Y'], [5, 'Z'], [9, 'Z']] as const) g.set(x, 15, ch)
  if (state === 'glow0' || state === 'glow1') {
    lifeCrack(g, [[8, 2], [8, 3], [9, 4], [9, 5], [8, 6], [8, 7], [9, 8], [9, 9], [8, 10], [7, 11], [7, 12], [8, 13], [8, 14]], state === 'glow1' ? 1 : 0)
  }
  outline(g)
  if (state === 'broken') chips(g, [[0, 18], [12, 18]], 't', 's', 'r')
  ground(g, 2)
  return sprite(g.rows())
}

/**
 * A stone sarcophagus (rules A, B): cool grey; the lid lit only along its top and left edge with a quiet effigy ridge,
 * the front a step darker with two sunk panels (dark top-left inside, lit lower lip), a darker plinth; grounded.
 */
function sarcophagus(): Sprite {
  const W = 28
  const H = 23
  const g = new Grid(W, H)
  for (let y = 1; y <= 8; y++) {
    for (let x = 1; x < W - 1; x++) {
      const ridge = y >= 3 && y <= 6 && x >= 6 && x <= W - 7
      g.set(x, y, y === 1 ? (x < 10 ? 'P' : 'S') : x === 1 ? 'P' : x === W - 2 ? 's' : ridge ? (y === 3 ? 'P' : y === 6 ? 's' : 't') : 't')
    }
  }
  for (const [x, y, ch] of [[7, 4, 'S'], [8, 4, 'P'], [15, 5, 's'], [16, 5, 's']] as const) g.set(x, y, ch)
  for (let y = 9; y <= 17; y++) {
    for (let x = 1; x < W - 1; x++) {
      const panel = y >= 11 && y <= 15 && ((x >= 4 && x <= 11) || (x >= 15 && x <= 22))
      const inTop = panel && (y === 11 || x === 4 || x === 15)
      const inLip = panel && (y === 15 || x === 11 || x === 22)
      g.set(x, y, y === 9 ? 'r' : x === W - 2 ? 'r' : y >= 16 ? 'r' : inTop ? 'p' : inLip ? 't' : panel ? 'r' : x === 1 ? 't' : 's')
    }
  }
  outline(g)
  ground(g)
  return sprite(g.rows())
}

/** Old brick courses over a round pillar, lit from the left (warm bricks: the pillars stay as approved). */
function brickColumn(g: Grid, cx: number, rx: number, base: number, top: (x: number) => number): void {
  for (let x = 0; x < g.w; x++) {
    const dx = x + 0.5 - cx
    if (Math.abs(dx) > rx) continue
    const u = dx / rx
    const ramp = u < -0.5 ? 'o' : u < 0.2 ? 'n' : u < 0.65 ? 'q' : 'L'
    const arc = Math.sqrt(Math.max(0, 1 - u * u)) * 2
    for (let y = top(x); y <= base + arc; y++) {
      const joint = (y - 1) % 4 === 0 || (Math.round(x + Math.floor(y / 4) * 2) % 5 === 0 && y > top(x) + 1)
      // the broken top face, bright (rule D): pale where it faces the light, sand where it turns away
      g.set(x, y, y <= top(x) + 1 ? (u < 0.2 ? 'c' : 'D') : joint ? (u < 0.2 ? 'q' : 'L') : ramp)
    }
  }
}

function pillar(): Sprite {
  const W = 18
  const H = 38
  const g = new Grid(W, H)
  const cx = W / 2
  const base = H - 6
  brickColumn(g, cx, 6.5, base, (x) => (x < cx - 2 ? 4 : x < cx + 1 ? 2 : x < cx + 4 ? 5 : 7))
  for (let y = 18; y <= 20; y++) for (let x = 9; x <= 11; x++) g.set(x, y, 'X')
  for (let x = 9; x <= 11; x++) g.set(x, 21, 'o')
  for (const [x, ch] of [[4, 'Z'], [5, 'Y'], [6, 'Z'], [12, 'Z']] as const) g.set(x, base + 1, ch)
  outline(g)
  ground(g)
  return sprite(g.rows())
}

/** The brick pillar snapped off low: a bright broken top, fallen bricks round its foot (part of the obstacle). */
function pillarStump(): Sprite {
  const W = 20
  const H = 20
  const g = new Grid(W, H)
  const cx = 9
  const base = H - 6
  brickColumn(g, cx, 6.5, base, (x) => (x < cx - 3 ? 5 : x < cx ? 3 : x < cx + 3 ? 6 : 8))
  for (const [x, ch] of [[4, 'Z'], [5, 'Y']] as const) g.set(x, base + 1, ch)
  outline(g)
  const bricks = new Grid(W, H)
  stamp(bricks, 15, 11, ['Doo', 'nnL'])
  stamp(bricks, 16, 14, ['Do', 'nL'])
  stamp(bricks, 0, 13, ['oD', 'Ln'])
  outline(bricks)
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (bricks.get(x, y) !== '.' && g.get(x, y) === '.') g.set(x, y, bricks.get(x, y))
  ground(g, 2)
  return sprite(g.rows())
}

/**
 * A broken statue that reads as a statue (rule 7): a hooded figure's bust — the hood's rounded top lit 1 px on its
 * up-left, the face lost in the hood's shadow, shoulders, one arm snapped off at the elbow (a lit break), the other
 * folded across the chest — on a square plinth whose top edge and up-left corner catch the light; grounded.
 */
function statue(): Sprite {
  const W = 22
  const H = 32
  const g = new Grid(W, H)
  // plinth: lit top face, a darker front
  for (let y = 20; y <= 27; y++) {
    for (let x = 3; x <= 17; x++) g.set(x, y, y <= 21 ? (y === 20 && x < 9 ? 'P' : x === 3 ? 't' : x === 17 ? 's' : 't') : x === 17 ? 'p' : y === 27 ? 'p' : x === 3 ? 's' : 'r')
  }
  // the bust: hood, face shadow, shoulders
  const inBust = (x: number, y: number): boolean => {
    if (y < 4 || y > 19) return false
    if (y <= 11) return Math.hypot(x + 0.5 - 10.5, (y - 9) * 0.95) <= 4.6
    const half = 4 + (y - 11) * 0.55
    return Math.abs(x + 0.5 - 10.5) <= Math.min(half, 7)
  }
  for (let y = 4; y <= 19; y++) {
    for (let x = 0; x < W; x++) {
      if (!inBust(x, y)) continue
      const u = (x + 0.5 - 10.5) / 7
      const rim = !inBust(x, y - 1) || !inBust(x - 1, y)
      g.set(x, y, rim && u < 0.2 ? (y < 8 || u < -0.5 ? 'S' : 'P') : u < -0.35 ? 'P' : u < 0.3 ? 't' : 's')
    }
  }
  // the face in the hood's shadow, the fold of the hood down the front
  for (let y = 8; y <= 11; y++) for (let x = 9; x <= 12; x++) g.set(x, y, y === 8 ? 'p' : 'V')
  line(g, 10, 12, 9, 19, 's')
  // the arm folded across the chest (viewer's right), the other snapped off at the elbow (viewer's left)
  line(g, 13, 15, 8, 16, 's')
  line(g, 13, 14, 8, 15, 'P')
  stamp(g, 2, 13, ['.Pt', 'Pts', 'St.'])
  g.set(2, 15, 'S')
  outline(g)
  ground(g)
  return sprite(g.rows())
}

/**
 * A heap of bones: a dark mound of bone ends, long bones with knobbed ends lying across it at different angles, a
 * curved rib set, two skulls (clear eye holes), outlined; grounded.
 */
function bonePile(): Sprite {
  const W = 22
  const H = 15
  const g = new Grid(W, H)
  const r = createRandom(0xb0e5)
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const d = Math.hypot((x + 0.5 - 11) / 9.5, (y + 0.5 - 9.5) / 4.6)
      if (d < 1) g.set(x, y, r() < 0.4 ? 'L' : 'n')
    }
  }
  const bone = (x0: number, y0: number, x1: number, y1: number): void => {
    line(g, x0, y0 + 1, x1, y1 + 1, 'o')
    line(g, x0, y0, x1, y1, 'D')
    for (const [x, y] of [[x0, y0], [x1, y1]] as const) {
      g.set(x, y - 1, 'c')
      g.set(x - 1, y, 'D')
      g.set(x + 1, y, 'D')
      g.set(x, y + 1, 'o')
    }
  }
  bone(3, 11, 9, 9)
  bone(12, 12, 18, 10)
  bone(13, 7, 18, 8)
  // a set of ribs curving over the left of the heap
  for (const x of [4, 6, 8]) {
    g.set(x, 6, 'c')
    g.set(x + 1, 7, 'D')
    g.set(x + 1, 8, 'o')
  }
  line(g, 4, 6, 9, 6, 'D')
  stamp(g, 8, 1, ['.cDD.', 'cDDDo', 'DXDXo', '.DoD.'])
  stamp(g, 15, 8, ['cDo', 'XDX', '.o.'])
  outline(g)
  ground(g, 2)
  return sprite(g.rows())
}

// ---------------------------------------------------------------- gimmicks (dungeon spec §1–§3)

/** Violet flame frames over a wick, 3 px wide, 4 rows (tip first): flicker by leaning the tip. */
const CURSED_FLAME: readonly (readonly string[])[] = [
  ['.I.', '.C.', 'CjC', '.C.'],
  ['..I', '.CI', 'CjC', '.C.'],
  ['I..', 'IC.', 'CjC', '.C.'],
]
/** A snuffed wick: a grey wisp of smoke curling up and drifting. */
const SMOKE = ['..s', '.s.', 's..', '.s.', '.p.']

/**
 * The cursed candelabrum (spec §3, a structure): black iron on three feet, a stem lit on the left, a curled arm holding
 * three thick white candles (2 px of wax lit on the left, a drip); lit frames `0..2` flicker violet flames, `out` is
 * snuffed with curling smoke. Outlined (an obstacle), grounded.
 */
function candelabrum(frame: number | 'out'): Sprite {
  const W = 17
  const H = 30
  const g = new Grid(W, H)
  stamp(g, 3, 24, ['.pPpppppp.', 'pr..ps..rp', 'p...pr...p'])
  for (let y = 11; y <= 24; y++) {
    g.set(7, y, 'P')
    g.set(8, y, 's')
    g.set(9, y, 'p')
  }
  stamp(g, 6, 17, ['PsPp', 'pssp'])
  for (let x = 2; x <= 14; x++) g.set(x, 11, x < 8 ? 'P' : 's')
  for (const x of [2, 14]) for (const y of [9, 10]) g.set(x, y, x < 8 ? 'P' : 's')
  for (const [x, top] of [[2, 5], [8, 3], [14, 5]] as const) {
    const bottom = x === 8 ? 9 : 7
    for (let y = top + 1; y <= bottom; y++) {
      g.set(x - 1, y, 'c')
      g.set(x, y, 'D')
    }
    g.set(x + 1, top + 2, 'c')
    g.set(x + 1, top + 3, 'D')
    stamp(g, x - 2, bottom + 1, ['pPPsp'])
    const flame = frame === 'out' ? SMOKE : CURSED_FLAME[(frame + (x === 8 ? 1 : x === 2 ? 0 : 2)) % 3] ?? SMOKE
    stamp(g, x - 1, top - (frame === 'out' ? 4 : 3), flame)
  }
  outline(g)
  ground(g, 2)
  return sprite(g.rows())
}

/** A floor candle of the ring: a short thick white candle with drips, a violet flame (frames 0..2) or smoke (`out`). */
function ringCandle(frame: number | 'out'): Sprite {
  const g = new Grid(5, 12)
  stamp(g, 1, 5, ['cD', 'cD', 'cD', 'cD', 'cD'])
  g.set(3, 7, 'c')
  g.set(0, 9, 'D')
  stamp(g, 0, 10, ['ccDo.'])
  stamp(g, 1, frame === 'out' ? 0 : 1, frame === 'out' ? SMOKE.slice(1) : CURSED_FLAME[frame % 3] ?? SMOKE)
  contactShadow(g)
  return sprite(g.rows())
}

/**
 * The ring's floor glyph (spec §3): two thin concentric circles round the candelabrum, radius 48 and 43 in world px,
 * with a rune mark between them every 30°, in faint purple — dashed (a pixel left out every third), so it stays a
 * whisper on the floor. Floor class: no outline, no shading. Pivot = centre.
 */
function glyphRing(): Sprite {
  const R = DUNGEON_CANDLES.ringRadius
  const S = R * 2 + 3
  const c = S / 2
  const g = new Grid(S, S)
  for (let y = 0; y < S; y++) {
    for (let x = 0; x < S; x++) {
      const d = Math.hypot(x + 0.5 - c, y + 0.5 - c)
      const step = Math.round((Math.atan2(y + 0.5 - c, x + 0.5 - c) + Math.PI) * R)
      if ((Math.abs(d - R) < 0.55 || Math.abs(d - (R - 5)) < 0.5) && step % 3 !== 0) g.set(x, y, 'x')
    }
  }
  const RUNES = [['x.x', '.x.', 'x.x'], ['xxx', '.x.', '.x.'], ['x..', 'xxx', '..x'], ['.x.', 'x.x', '.x.']]
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2 + Math.PI / 12
    const rx = Math.round(c + Math.cos(a) * (R - 2.5) - 1.5)
    const ry = Math.round(c + Math.sin(a) * (R - 2.5) - 1.5)
    stamp(g, rx, ry, RUNES[i % RUNES.length] ?? ['x'])
  }
  return sprite(g.rows())
}

/**
 * Cursed candle ring geometry (spec §3), relative to the ring centre: the candelabrum stands on the centre (pivot = its
 * bottom centre at the ring centre; circle footprint), `candles` floor candles on the circle of `ringRadius` (pivot =
 * bottom centre), the glyph sprite centred. Animated keys: `dungeon_candelabrum_{0..2}` / `_out`,
 * `dungeon_ring_candle_{0..2}` / `_out` at `fps`; `dungeon_glyph_ring`.
 */
export const DUNGEON_CANDLES = {
  ringRadius: 48,
  candles: [4, 5],
  candelabrum: { size: [17, 30], collider: { dx: 0, dy: -3, r: 5 } },
  candle: { size: [5, 12] },
  frames: 3,
  fps: 8,
} as const

/**
 * Living tombs (spec §2): the same footprints as the plain tombstone and coffin props; keys
 * `dungeon_tomb_{tombstone|coffin}_{0|1}` (glow loop at `fps`) and `_broken`.
 */
export const DUNGEON_TOMBS = { kinds: ['tombstone', 'coffin'], frames: 2, fps: 3 } as const

/**
 * Treasure chest footprint (spec §1): the 0x72 `chest_*_open_anim` frames are 16×16 with the box on the bottom rows;
 * a rect over the box's base, relative to the bottom-centre pivot.
 */
export const DUNGEON_CHEST = { size: [16, 16], collider: rectC(16, 16, 0, 6, 15, 15) } as const

/**
 * Footprint colliders, relative to the pivot (the sprite's bottom centre), flush with the base on the ground: boxy
 * things rects (coffin, sarcophagus, tombstone base, statue plinth), round things circles or ellipses (pillar and
 * its stump, bone pile). A lying box's footprint is its top face moved down by its front face's height.
 */
export const DUNGEON_PROPS = {
  coffin: { size: [26, 15], collider: rectC(26, 15, 0, 3, 25, 12) },
  sarcophagus: { size: [28, 23], collider: rectC(28, 23, 0, 9, 27, 18) },
  tombstone: { size: [14, 21], collider: rectC(14, 21, 1, 15, 12, 18) },
  pillar: { size: [18, 38], collider: { dx: 0, dy: -5, r: 7 } },
  pillar_stump: { size: [20, 20], collider: { dx: -1, dy: -5, r: 7 } },
  statue: { size: [22, 32], collider: rectC(22, 32, 2, 21, 17, 27) },
  bones: { size: [22, 15], collider: { dx: 0, dy: -6, r: 9, ry: 4.5 } },
} as const

/** Decal kinds → sprite size (for the layout). */
export const DUNGEON_DECAL_SIZES = {
  bones: [12, 8], skull: [8, 8], ribs: [12, 6], candle: [5, 8], candles: [10, 8], cobweb: [14, 9], pebbles: [10, 6],
  chain: [18, 6], rubble_s: [11, 6], rubble_l: [15, 8],
} as const

// ---------------------------------------------------------------- set

const PROP_ART: Record<keyof typeof DUNGEON_PROPS, () => Sprite> = {
  coffin: () => coffin(), sarcophagus, tombstone: () => tombstone(), pillar, pillar_stump: pillarStump, statue, bones: bonePile,
}

/**
 * Texture keys: `dungeon_base_{0..5}`, `dungeon_patch_{kind}`, `dungeon_decal_{kind}`, `dungeon_prop_{kind}`.
 * Laid out by `FLOOR_SETS.dungeon`.
 */
export const SPRITES_DUNGEON: Readonly<Record<string, Sprite>> = {
  ...Object.fromEntries(BASE_SLABS.map((_, n) => [`dungeon_base_${n}`, baseTile(n)])),
  ...Object.fromEntries(
    (Object.keys(DUNGEON_PATCH_SIZES) as PatchKind[]).map((k, i) => [`dungeon_patch_${k}`, PATCH_ART[k](k, 0xd00 + i * 977)]),
  ),
  ...Object.fromEntries(Object.entries(DECALS).map(([k, rows]) => [`dungeon_decal_${k}`, sprite(rows)])),
  dungeon_decal_chain: chain(),
  dungeon_decal_rubble_s: rubble(false),
  dungeon_decal_rubble_l: rubble(true),
  ...Object.fromEntries(Object.entries(PROP_ART).map(([k, art]) => [`dungeon_prop_${k}`, art()])),
  // gimmicks: living tombs, the cursed candle ring (art for review; nothing places them yet)
  ...Object.fromEntries(
    DUNGEON_TOMBS.kinds.flatMap((k) => {
      const art = k === 'coffin' ? coffin : tombstone
      return [[`dungeon_tomb_${k}_0`, art('glow0')], [`dungeon_tomb_${k}_1`, art('glow1')], [`dungeon_tomb_${k}_broken`, art('broken')]]
    }),
  ),
  ...Object.fromEntries([0, 1, 2].map((f) => [`dungeon_candelabrum_${f}`, candelabrum(f)])),
  dungeon_candelabrum_out: candelabrum('out'),
  ...Object.fromEntries([0, 1, 2].map((f) => [`dungeon_ring_candle_${f}`, ringCandle(f)])),
  dungeon_ring_candle_out: ringCandle('out'),
  dungeon_glyph_ring: glyphRing(),
}
