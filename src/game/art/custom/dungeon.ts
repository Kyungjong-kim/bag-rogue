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

/** A soft ground shadow (joint dark core, shaded-edge rim dithered at its edge), only on empty pixels. */
function groundShadow(g: Grid, cx: number, cy: number, rx: number, ry: number): void {
  for (let y = 0; y < g.h; y++) {
    for (let x = 0; x < g.w; x++) {
      if (g.get(x, y) !== '.') continue
      const d = Math.hypot((x + 0.5 - cx) / rx, (y + 0.5 - cy) / ry)
      if (d < 0.7) g.set(x, y, 'X')
      else if (d < 1 || (d < 1.15 && (x + y) % 2 === 0)) g.set(x, y, 'L')
    }
  }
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
}
/** Columns of a long slab crossing an open course edge. */
export const DUNGEON_OPEN_SPAN = [5, 12] as const
/** Top and bottom edge of each base tile (`dungeon_base_{i}`), for the layout: 1 = open. */
export const DUNGEON_BASE_EDGES: readonly (readonly [0 | 1, 0 | 1])[] = [[0, 0], [0, 0], [0, 0], [1, 0], [0, 1], [1, 1]]
const BASE_SLABS: readonly Slabs[] = [
  { top: 0, bottom: 0, v: [[10, 1, 15]], h: [], cracks: [], pits: 1, moss: [] },
  { top: 0, bottom: 0, v: [[4, 1, 15]], h: [], cracks: [[8, 6, 'rrdrr']], pits: 0, moss: [[4, 11]] },
  { top: 0, bottom: 0, v: [], h: [], cracks: [], pits: 2, moss: [] },
  // a long slab comes down from the tile above and ends on row 8
  { top: 1, bottom: 0, v: [[4, 0, 15], [13, 0, 8]], h: [[8, 5, 12]], cracks: [], pits: 1, moss: [] },
  // a long slab starts on row 9 and runs on into the tile below
  { top: 0, bottom: 1, v: [[4, 9, 15], [13, 1, 15]], h: [[8, 5, 12]], cracks: [], pits: 1, moss: [] },
  { top: 1, bottom: 1, v: [[4, 0, 15], [13, 0, 15]], h: [[7, 5, 12]], cracks: [], pits: 0, moss: [[13, 3]] },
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

/** Wood, lit → deep: old dark coffin wood. */
const WOOD = ['T', 'd', 'q', 'L'] as const

/**
 * A coffin lying left-right: the lid seen from above (narrow at the feet, widest at the shoulders), bevelled in three
 * wood tones (lit top edge and feet end, mid face with a board seam, shaded lower edge), a pale cross and iron nails;
 * the side planks under the lid's overhang in shade; a ground shadow.
 */
type TombState = 'plain' | 'glow0' | 'glow1' | 'broken'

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
    // the lid bevelled: lit top edge and feet end, shaded lower edge and head end, a lid board seam along the middle
    for (let y = top; y <= bot; y++) {
      const lit = y === top || x === 1
      const shade = y === bot || x === W - 2
      g.set(x, y, lit ? WOOD[0] : shade ? WOOD[2] : y === cy + 1 && x > 2 && x < W - 3 ? WOOD[2] : WOOD[1])
    }
    // the side planks under the lid's overhang: a dark line, then the boards
    for (let k = 1; k <= FRONT; k++) g.set(x, bot + k, k === 1 ? WOOD[3] : k === FRONT ? WOOD[3] : x % 7 === 3 ? WOOD[3] : WOOD[2])
  }
  // pale cross on the lid, nails along its rim
  line(g, 6, cy, 13, cy, 'o')
  line(g, 9, cy - 2, 9, cy + 2, 'o')
  g.set(6, cy, 'D')
  for (const x of [3, 17, 22]) g.set(x, cy - 2, 't')
  if (state === 'glow0' || state === 'glow1') {
    // the lid split along its length and pushed a pixel open: green light seeping out of the gap and the crack
    const lit = state === 'glow1'
    for (let x = 10; x <= 23; x++) {
      const y = cy - 1 + (x % 5 === 0 ? 1 : 0)
      g.set(x, y, lit && x % 3 === 0 ? 'F' : 'E')
      if (g.get(x, y + 1) !== '.') g.set(x, y + 1, 'X')
    }
    for (const [x, y] of [[14, 2], [19, 3], [21, 2]] as const) g.set(x, y, lit ? 'F' : 'E')
    if (lit) for (const [x, y] of [[16, 1], [12, 3]] as const) g.set(x, y, 'e')
  }
  if (state === 'broken') {
    // the lid smashed in: the dark inside, snapped boards lying across it, splinters
    for (let x = 4; x <= 22; x++) {
      const hh = half(x) - 1.2
      for (let y = Math.round(cy - hh); y <= Math.round(cy + hh); y++) g.set(x, y, y <= cy - hh + 1 ? 'X' : 'L')
    }
    line(g, 5, 3, 12, 6, 'T')
    line(g, 5, 4, 12, 7, 'q')
    line(g, 15, 7, 21, 4, 'd')
    line(g, 15, 8, 21, 5, 'q')
    for (const [x, y] of [[9, 1], [18, 2], [23, 3]] as const) g.set(x, y, 'T')
  }
  outline(g)
  groundShadow(g, W / 2 + 1, 12.5, W / 2, 1.8)
  if (state === 'glow1') for (const x of [8, 13, 19]) if (g.get(x, 14) !== '.') g.set(x, 14, 'E')
  return sprite(g.rows())
}

/**
 * A stone sarcophagus: a lid with a raised effigy ridge (pale sandstone, lit top-left), a carved front with two sunk
 * panels, a darker plinth, a ground shadow.
 */
function sarcophagus(): Sprite {
  const W = 28
  const H = 23
  const g = new Grid(W, H)
  const LID: readonly [number, number] = [1, 8]
  const FRONT: readonly [number, number] = [9, 17]
  for (let y = LID[0]; y <= LID[1]; y++) {
    for (let x = 1; x < W - 1; x++) {
      const ridge = y >= 3 && y <= 6 && x >= 6 && x <= W - 7
      g.set(x, y, y === LID[0] || x === 1 ? 'D' : x === W - 2 ? 'n' : ridge ? (y === 3 ? 'D' : y === 6 ? 'n' : 'o') : 'o')
    }
  }
  // effigy's head and folded hands on the ridge
  for (const [x, y, ch] of [[7, 4, 'c'], [8, 4, 'D'], [7, 5, 'n'], [15, 5, 'n'], [16, 5, 'n'], [15, 4, 'D']] as const) g.set(x, y, ch)
  for (let y = FRONT[0]; y <= FRONT[1]; y++) {
    for (let x = 1; x < W - 1; x++) {
      const panel = y >= 11 && y <= 15 && ((x >= 4 && x <= 11) || (x >= 15 && x <= 22))
      const panelEdge = panel && (y === 11 || x === 4 || x === 15)
      g.set(x, y, y === FRONT[0] ? 'W' : x === W - 2 ? 'L' : y >= FRONT[1] - 1 ? 'W' : panelEdge ? 'L' : panel ? 'q' : 'n')
    }
  }
  outline(g)
  groundShadow(g, W / 2 + 1, H - 3, W / 2, 1.8)
  return sprite(g.rows())
}

/** A grave stone: an upright slab with a round top (grey stone, lit left), an engraved cross, a low base, moss. */
function tombstone(state: TombState = 'plain'): Sprite {
  const W = 14
  const H = 21
  const g = new Grid(W, H)
  for (let y = 1; y <= 16; y++) {
    for (let x = 2; x <= 11; x++) {
      const dx = x + 0.5 - 7
      if (y < 5 && Math.hypot(dx / 5, (y - 5) / 4) > 1) continue
      g.set(x, y, x === 2 || (y < 5 && Math.hypot(dx / 5, (y - 5) / 4) > 0.75 && dx < 0) ? 'P' : x >= 10 ? 's' : 't')
    }
  }
  line(g, 6, 5, 6, 11, 'r')
  line(g, 4, 7, 8, 7, 'r')
  // a chip off the top right, moss at the foot
  g.set(10, 3, '.')
  g.set(11, 5, '.')
  for (let x = 1; x <= 12; x++) g.set(x, 17, x === 1 ? 't' : x >= 11 ? 'r' : 's')
  for (const [x, ch] of [[3, 'Z'], [4, 'Y'], [5, 'Z'], [9, 'Z']] as const) g.set(x, 16, ch)
  if (state === 'glow0' || state === 'glow1') {
    // a crack down the slab from the top, green light leaking out of it and out of the ground at its foot
    const lit = state === 'glow1'
    const crack = [[8, 2], [8, 3], [9, 4], [9, 5], [8, 6], [8, 7], [9, 8], [9, 9], [8, 10], [7, 11], [7, 12], [8, 13], [8, 14], [9, 15]] as const
    crack.forEach(([x, y], i) => g.set(x, y, lit && i % 3 === 1 ? 'F' : 'E'))
    for (const [x, y] of [[10, 5], [10, 9], [6, 12]] as const) g.set(x, y, 'r')
    if (lit) g.set(9, 1, 'e')
  }
  if (state === 'broken') {
    // snapped off at mid height: a jagged lit break, the crack open and dark, chips at the foot
    for (let y = 0; y < 10; y++) for (let x = 0; x < W; x++) g.set(x, y, '.')
    for (const [x, y] of [[2, 10], [3, 9], [4, 10], [5, 9], [6, 9], [7, 10], [8, 11], [9, 10], [10, 10], [11, 11]] as const) {
      for (let yy = y; yy < 12; yy++) if (g.get(x, yy) === '.' || yy === y) g.set(x, yy, yy === y ? 'S' : x >= 10 ? 's' : 't')
    }
    for (const [x, y] of [[8, 12], [8, 13], [9, 14], [9, 15]] as const) g.set(x, y, 'p')
  }
  outline(g)
  groundShadow(g, W / 2 + 1, H - 2, W / 2, 1.6)
  if (state === 'glow1') for (const x of [5, 8, 10]) if (g.get(x, H - 2) !== 'a') g.set(x, H - 2, 'E')
  if (state === 'broken') {
    for (const [x, y, ch] of [[1, 19, 'P'], [2, 19, 's'], [12, 19, 't'], [11, 20, 's']] as const) if (g.get(x, y) !== 'a') g.set(x, y, ch)
  }
  return sprite(g.rows())
}

/**
 * A crumbling round pillar of old bricks: cylinder lit from the left, brick courses with staggered joints, the top
 * broken off unevenly, a missing brick, moss at the foot.
 */
function pillar(): Sprite {
  const W = 18
  const H = 38
  const g = new Grid(W, H)
  const cx = W / 2
  const rx = 6.5
  const base = H - 6
  const top = (x: number): number => (x < cx - 2 ? 4 : x < cx + 1 ? 2 : x < cx + 4 ? 5 : 7)
  for (let x = 0; x < W; x++) {
    const dx = x + 0.5 - cx
    if (Math.abs(dx) > rx) continue
    const u = dx / rx
    const ramp = u < -0.5 ? 'o' : u < 0.2 ? 'n' : u < 0.65 ? 'q' : 'L'
    const arc = Math.sqrt(Math.max(0, 1 - u * u)) * 2
    for (let y = top(x); y <= base + arc; y++) {
      const course = Math.floor((y - top(x)) / 4)
      const joint = (y - 1) % 4 === 0 || (Math.round(x + course * 2) % 5 === 0 && y > top(x) + 1)
      g.set(x, y, y <= top(x) + 1 ? (u < 0 ? 'D' : 'o') : joint ? (u < 0.2 ? 'q' : 'L') : ramp)
    }
  }
  // a missing brick: dark hole with a lit sill
  for (let y = 18; y <= 20; y++) for (let x = 9; x <= 11; x++) g.set(x, y, 'X')
  for (let x = 9; x <= 11; x++) g.set(x, 21, 'o')
  for (const [x, ch] of [[4, 'Z'], [5, 'Y'], [6, 'Z'], [12, 'Z']] as const) g.set(x, base + 1, ch)
  outline(g)
  groundShadow(g, cx + 1, base + 3, rx + 3, 2)
  return sprite(g.rows())
}

/** A broken pillar: the same brick drum snapped off low, a jagged lit top, fallen bricks at its foot. */
function pillarStump(): Sprite {
  const W = 20
  const H = 20
  const g = new Grid(W, H)
  const cx = 9
  const rx = 6.5
  const base = H - 6
  const top = (x: number): number => (x < cx - 3 ? 5 : x < cx ? 3 : x < cx + 3 ? 6 : 8)
  for (let x = 0; x < W; x++) {
    const dx = x + 0.5 - cx
    if (Math.abs(dx) > rx) continue
    const u = dx / rx
    const ramp = u < -0.5 ? 'o' : u < 0.2 ? 'n' : u < 0.65 ? 'q' : 'L'
    const arc = Math.sqrt(Math.max(0, 1 - u * u)) * 2
    for (let y = top(x); y <= base + arc; y++) {
      const joint = (y - 1) % 4 === 0 || (Math.round(x + Math.floor(y / 4) * 2) % 5 === 0 && y > top(x) + 1)
      g.set(x, y, y <= top(x) + 1 ? (u < 0 ? 'D' : 'o') : joint ? (u < 0.2 ? 'q' : 'L') : ramp)
    }
  }
  for (const [x, ch] of [[4, 'Z'], [5, 'Y']] as const) g.set(x, base + 1, ch)
  outline(g)
  // fallen bricks to the right, outlined with the stump (part of the obstacle)
  const bricks = new Grid(W, H)
  stamp(bricks, 15, 11, ['Doo', 'nnL'])
  stamp(bricks, 16, 14, ['Do', 'nL'])
  outline(bricks)
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (bricks.get(x, y) !== '.' && g.get(x, y) === '.') g.set(x, y, bricks.get(x, y))
  groundShadow(g, cx + 2, base + 3, rx + 4, 2)
  return sprite(g.rows())
}

/**
 * A broken statue on a square plinth: a robed figure snapped off above the waist, one arm stump, grey stone lit from
 * the left; the fallen head lies beside the plinth.
 */
function statue(): Sprite {
  const W = 22
  const H = 32
  const g = new Grid(W, H)
  // plinth: top face then front face
  for (let y = 18; y <= 26; y++) {
    for (let x = 3; x <= 16; x++) g.set(x, y, y <= 20 ? (y === 18 || x === 3 ? 'S' : x === 16 ? 't' : 'P') : x === 16 ? 'r' : y === 26 ? 's' : 't')
  }
  // robed torso, snapped at the top
  for (let y = 4; y <= 19; y++) {
    const half = 3 + Math.round((y - 4) * 0.12)
    for (let x = 9 - half; x <= 10 + half; x++) {
      const u = (x - 9.5) / (half + 0.5)
      g.set(x, y, u < -0.45 ? 'P' : u < 0.35 ? 't' : 's')
    }
  }
  // the break: jagged top in light, a fold line, the arm stump on the lit side
  for (const [x, y] of [[7, 4], [8, 3], [9, 4], [10, 3], [11, 4], [12, 5]] as const) g.set(x, y, 'S')
  for (const [x, y] of [[7, 3], [9, 3], [12, 4]] as const) g.set(x, y, '.')
  line(g, 11, 8, 11, 17, 's')
  for (let y = 7; y <= 10; y++) for (const x of [4, 5]) g.set(x, y, x === 4 ? 'P' : 't')
  g.set(4, 7, 'S')
  outline(g)
  // the fallen head beside the plinth
  const head = new Grid(W, H)
  stamp(head, 17, 23, ['.SP.', 'SPtr', 'Ptsr', '.rr.'])
  outline(head)
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (head.get(x, y) !== '.' && g.get(x, y) === '.') g.set(x, y, head.get(x, y))
  groundShadow(g, 11, H - 3.5, 10, 1.8)
  return sprite(g.rows())
}

/**
 * A heap of bones: a low mound in shade (old bone in `n`, gaps in `L`), whole bones with knobbed ends lying across it
 * at different angles, lit on top, two skulls (one on the summit), outlined; it reads as separate bones, not a lump.
 */
function bonePile(): Sprite {
  const W = 22
  const H = 15
  const g = new Grid(W, H)
  const r = createRandom(0xb0e5)
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const d = Math.hypot((x + 0.5 - 11) / 9.5, (y + 0.5 - 9.5) / 4.6)
      if (d < 1) g.set(x, y, r() < 0.35 ? 'L' : 'n')
    }
  }
  // whole bones: a lit shaft over a shaded one, knobbed ends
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
  bone(6, 7, 11, 8)
  bone(13, 6, 18, 8)
  stamp(g, 8, 1, ['.cDD.', 'cDDDo', 'DLDLo', '.DoD.'])
  stamp(g, 15, 9, ['cDo', 'LDL', '.o.'])
  outline(g)
  return sprite(g.rows())
}

// ---------------------------------------------------------------- gimmicks (dungeon gimmicks spec §1–§3)

/** Violet flame frames over a wick, 3 px wide, 4 rows (tip first): flicker by leaning the tip. */
const CURSED_FLAME: readonly (readonly string[])[] = [
  ['.I.', '.C.', 'CjC', '.C.'],
  ['..I', '.CI', 'CjC', '.C.'],
  ['I..', 'IC.', 'CjC', '.C.'],
]
/** A snuffed wick: a thin grey wisp of smoke rising from it. */
const SMOKE = ['.s.', 's..', '.s.', '.p.']

/**
 * The cursed candelabrum (spec §3, a structure): black iron on three feet, a stem lit on the left, a curled arm holding
 * three bone-white candles; lit frames `0..2` flicker violet flames, `out` is snuffed with smoke. Outlined (an obstacle).
 */
function candelabrum(frame: number | 'out'): Sprite {
  const W = 17
  const H = 30
  const g = new Grid(W, H)
  // feet and the stem
  stamp(g, 3, 24, ['.pPpppppp.', 'pr..ps..rp', 'p...pr...p'])
  for (let y = 11; y <= 24; y++) {
    g.set(7, y, 'P')
    g.set(8, y, 's')
    g.set(9, y, 'p')
  }
  stamp(g, 6, 17, ['PsPp', 'pssp'])
  // the arm: a bar with upturned ends, three cups
  for (let x = 2; x <= 14; x++) g.set(x, 11, x < 8 ? 'P' : 's')
  for (const x of [2, 14]) for (const y of [9, 10]) g.set(x, y, x < 8 ? 'P' : 's')
  for (const [x, top] of [[2, 4], [8, 2], [14, 4]] as const) {
    // the candle: two columns of wax over its cup, a drip
    const bottom = x === 8 ? 9 : 7
    for (let y = top + 1; y <= bottom; y++) {
      g.set(x - 1, y, 'D')
      g.set(x, y, 'o')
    }
    g.set(x + 1, top + 3, 'D')
    stamp(g, x - 2, bottom + 1, ['pPPsp'])
    const flame = frame === 'out' ? SMOKE : CURSED_FLAME[(frame + (x === 8 ? 1 : x === 2 ? 0 : 2)) % 3] ?? SMOKE
    stamp(g, x - 1, top - 3, flame)
  }
  outline(g)
  groundShadow(g, 8.5, 27.5, 6.5, 1.6)
  return sprite(g.rows())
}

/** A floor candle of the ring: a short bone-white candle with drips, a violet flame (frames 0..2) or smoke (`out`). */
function ringCandle(frame: number | 'out'): Sprite {
  const g = new Grid(5, 12)
  stamp(g, 1, 5, ['Do', 'Do', 'Do', 'Dn', 'Dn'])
  g.set(3, 7, 'D')
  g.set(0, 9, 'o')
  stamp(g, 0, 10, ['DDon.'])
  stamp(g, 1, 1, frame === 'out' ? SMOKE : CURSED_FLAME[frame % 3] ?? SMOKE)
  contactShadow(g)
  return sprite(g.rows())
}

/**
 * The ring's floor glyph (spec §3): two thin concentric circles in faint purple (`x`) round the candelabrum, radius 48
 * and 43 in world px, with a rune mark between them every 30°. Floor class: no outline, no shading. Pivot = centre.
 */
function glyphRing(): Sprite {
  const R = DUNGEON_CANDLES.ringRadius
  const S = R * 2 + 3
  const c = S / 2
  const g = new Grid(S, S)
  for (let y = 0; y < S; y++) {
    for (let x = 0; x < S; x++) {
      const d = Math.hypot(x + 0.5 - c, y + 0.5 - c)
      if (Math.abs(d - R) < 0.55 || Math.abs(d - (R - 5)) < 0.5) g.set(x, y, 'x')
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
