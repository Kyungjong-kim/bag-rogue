import { createRandom } from '../../../core/rng'
import type { Palette, Sprite } from '../grid'
import { PALETTE_0X72 as C } from '../gen/0x72'
import { Grid, at, blobMask, int, n4, valueNoise } from './draw'

/**
 * 던전 (dungeon) floor assets, by layer, 0x72 palette plus one stone colour (DUNGEON_STONE). Assets for review: nothing
 * places them yet. The ground is the 0x72 dungeon floor's own dark purple-brown (#483b3a), darker and warmer than the
 * fortress's neutral grey and greyer than the camp's warm earth: old worn slabs in a square grid (the fortress is
 * staggered ashlar), rounded worn corners, a few sunken darker stones, moss in the joints. Props are dark old wood,
 * pale bone-coloured sandstone, grey grave stone and bone; nothing is saturated except a candle flame, so the
 * skeletons' bone white, the zombies' green and the demon's red stay the brightest things on the floor.
 *
 * a outline · G ground · H lit stone edge · W sunken stone · L shaded edge · X joint · n/o/D/c pale stone and bone ·
 * T/d/q wood · P/t/s/r/p grey stone and iron · Y/Z moss and slime · w damp · y/k old blood · b/f/A candle flame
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
}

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
 * Old floor slabs in a square grid: every tile has a joint along its top row and left column (`X`), so slab edges
 * always meet; inside, a tile is one slab or split into two or four. Each slab is bevelled (lit top and left edge `H`,
 * broken here and there, shaded bottom and right edge `L`) and its corners are worn round. Some slabs have sunk and
 * gone darker (`W`). Wear: cracks with a lit lower lip, pits, chipped corners, moss in a joint.
 */
interface Slabs {
  /** Inner joints: vertical [x, y0, y1] and horizontal [y, x0, x1], inclusive. */
  v: readonly (readonly [number, number, number])[]
  h: readonly (readonly [number, number, number])[]
  /** Sunken (darker) slabs: a point inside each. */
  sunk: readonly (readonly [number, number])[]
  cracks: readonly (readonly [x: number, y: number, steps: string])[]
  pits: number
  /** Moss tufts on joint pixels: [x, y] of the joint. */
  moss: readonly (readonly [number, number])[]
}
const BASE_SLABS: readonly Slabs[] = [
  { v: [], h: [], sunk: [], cracks: [], pits: 2, moss: [] },
  { v: [], h: [[8, 1, 15]], sunk: [[4, 12]], cracks: [], pits: 1, moss: [] },
  { v: [[8, 1, 15]], h: [[8, 9, 15]], sunk: [], cracks: [[3, 4, 'rdrdddr']], pits: 1, moss: [[8, 12]] },
  { v: [[8, 1, 15]], h: [[8, 1, 15]], sunk: [[12, 4]], cracks: [], pits: 1, moss: [] },
  { v: [], h: [], sunk: [[8, 8]], cracks: [[2, 6, 'rrurrrdrdr'], [9, 7, 'ddrd']], pits: 0, moss: [[0, 9]] },
  { v: [[6, 1, 15]], h: [], sunk: [], cracks: [[10, 10, 'rurr']], pits: 2, moss: [] },
]

function baseTile(n: number): Sprite {
  const r = createRandom(0xd0e + n * 6151)
  const s = BASE_SLABS[n] ?? BASE_SLABS[0]
  if (!s) throw new Error('no slab layout')
  const joint = (x: number, y: number): boolean => {
    if (x < 0 || y < 0) return false // the tile before ends in stone
    if (x === 0 || y === 0 || x >= 16 || y >= 16) return true // this tile's and the next tiles' edge joints
    return s.v.some(([jx, y0, y1]) => x === jx && y >= y0 && y <= y1) || s.h.some(([jy, x0, x1]) => y === jy && x >= x0 && x <= x1)
  }
  // which slab a pixel belongs to: flood regions between joints
  const region = Array.from({ length: 16 }, () => Array<number>(16).fill(-1))
  let regions = 0
  for (let y = 0; y < 16; y++) {
    for (let x = 0; x < 16; x++) {
      if (joint(x, y) || (region[y]?.[x] ?? 0) >= 0) continue
      const stack: [number, number][] = [[x, y]]
      while (stack.length > 0) {
        const [px, py] = stack.pop() ?? [0, 0]
        if (px < 0 || py < 0 || px > 15 || py > 15 || joint(px, py) || (region[py]?.[px] ?? 0) >= 0) continue
        const row = region[py]
        if (row) row[px] = regions
        stack.push([px + 1, py], [px - 1, py], [px, py + 1], [px, py - 1])
      }
      regions++
    }
  }
  const sunk = new Set(s.sunk.map(([x, y]) => region[y]?.[x] ?? -1))
  const g = new Grid(16, 16, 'G')
  for (let y = 0; y < 16; y++) {
    for (let x = 0; x < 16; x++) {
      if (joint(x, y)) {
        g.set(x, y, 'X')
        continue
      }
      const up = joint(x, y - 1)
      const left = joint(x - 1, y)
      const down = joint(x, y + 1)
      const right = joint(x + 1, y)
      // worn round corners
      if ((up || down) && (left || right)) g.set(x, y, 'X')
      else if (down || right) g.set(x, y, 'L')
      else if ((up || left) && r() < 0.8) g.set(x, y, sunk.has(region[y]?.[x] ?? -2) ? 'G' : 'H')
      else g.set(x, y, sunk.has(region[y]?.[x] ?? -2) ? 'W' : 'G')
    }
  }
  for (const [x0, y0, steps] of s.cracks) {
    let [x, y] = [x0, y0]
    for (const st of steps) {
      if (!joint(x, y)) g.set(x, y, 'X')
      if (st !== 'd' && !joint(x, y + 1) && g.get(x, y + 1) !== 'X') g.set(x, y + 1, 'H')
      x += st === 'r' ? 1 : 0
      y += st === 'd' ? 1 : st === 'u' ? -1 : 0
    }
  }
  for (let i = 0, tries = 0; i < s.pits && tries < 40; tries++) {
    const x = int(r, 2, 12)
    const y = int(r, 2, 12)
    if ([[x, y], [x + 1, y], [x + 1, y + 1], [x, y + 1]].some(([px, py]) => !['G', 'W'].includes(g.get(px ?? 0, py ?? 0)))) continue
    g.set(x, y, 'L')
    if (r() < 0.5) g.set(x + 1, y, 'L')
    g.set(x + 1, y + 1, 'H')
    i++
  }
  for (const [x, y] of s.moss) {
    g.set(x, y, 'Z')
    g.set(x, y + 1, 'Z')
    g.set(x + (x === 0 ? 1 : -1), y, 'Y')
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
 * A coffin lying left-right: the lid seen from above (narrow at the feet, widest at the shoulders, lit top-left edge,
 * a pale cross and iron nails), the side planks below it in shade, a ground shadow.
 */
function coffin(): Sprite {
  const W = 26
  const g = new Grid(W, 15)
  const half = (x: number): number => (x < 7 ? 2 + (x - 1) * 0.42 : 4.5 - (x - 7) * 0.09)
  const cy = 5
  const FRONT = 3
  for (let x = 1; x < W - 1; x++) {
    const hh = half(x)
    const top = Math.round(cy - hh)
    const bot = Math.round(cy + hh)
    for (let y = top; y <= bot; y++) g.set(x, y, y === top ? WOOD[0] : x === W - 2 ? WOOD[2] : WOOD[1])
    for (let k = 1; k <= FRONT; k++) g.set(x, bot + k, k === FRONT ? WOOD[3] : x % 7 === 3 ? WOOD[3] : WOOD[2])
  }
  // pale cross on the lid, nails along its rim
  line(g, 6, cy, 13, cy, 'o')
  line(g, 9, cy - 2, 9, cy + 2, 'o')
  g.set(6, cy, 'D')
  for (const x of [3, 17, 22]) g.set(x, cy - 2, 't')
  outline(g)
  groundShadow(g, W / 2 + 1, 12.5, W / 2, 1.8)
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
function tombstone(): Sprite {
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
  outline(g)
  groundShadow(g, W / 2 + 1, H - 2, W / 2, 1.6)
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

/**
 * Footprint colliders, relative to the pivot (the sprite's bottom centre), flush with the base on the ground: boxy
 * things rects (coffin, sarcophagus, tombstone base, statue plinth), round things circles or ellipses (pillar, bone
 * pile). A lying box's footprint is its top face moved down by its front face's height.
 */
export const DUNGEON_PROPS = {
  coffin: { size: [26, 15], collider: rectC(26, 15, 0, 3, 25, 12) },
  sarcophagus: { size: [28, 23], collider: rectC(28, 23, 0, 9, 27, 18) },
  tombstone: { size: [14, 21], collider: rectC(14, 21, 1, 15, 12, 18) },
  pillar: { size: [18, 38], collider: { dx: 0, dy: -5, r: 7 } },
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
  coffin, sarcophagus, tombstone, pillar, statue, bones: bonePile,
}

/**
 * Texture keys: `dungeon_base_{0..5}`, `dungeon_patch_{kind}`, `dungeon_decal_{kind}`, `dungeon_prop_{kind}`.
 * Not in `SPRITES` yet: registered when the dungeon floor is laid out (after review).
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
}
