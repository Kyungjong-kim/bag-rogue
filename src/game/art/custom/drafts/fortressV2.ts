// REVIEW DRAFT (fortress v2, 2026-11-26): not imported by the game. It replaces `custom/fortress.ts` once the user
// approves; until then `fortress.ts` stays what the game draws. Changes: darker flagstone joints so the paving reads at
// real size, worn variants 9-11 for rare clumps (split flag, missing flag as a hollow, weeds in the joints), moss as
// cushions along a short crack instead of a long worm, crenellated walls (merlon tops lit, crenel walkway in shade);
// v2: stones laid one by one in three close greys, softer joints with earth in places, big single-stone variants 12-13,
// worn-path patches (`worn_m`, `worn_l`), a broken-edged missing flag with cracks round it, a bigger merlon heading the
// wall running away, a pillar lifted off the floor.
// Wiring notes: FLOOR_SETS.fortress base weights + baseEdges (closed) + wear (9-13); worn patches; fortress tests.
import { createRandom } from '../../../../core/rng'
import type { Palette, Sprite } from '../../grid'
import { PALETTE_0X72 as C } from '../../gen/0x72'
import { Grid, at, blobMask, int, n4, valueNoise } from '../draw'

/**
 * 요새 (fortress) floor and gimmick assets, by layer (fortress spec §5), 0x72 palette plus one stone colour
 * (FORTRESS_STONE). Laid out by `FLOOR_SETS.fortress` and `src/battle/fortress.ts`. The ground is cold grey flagstone, away
 * from the forest greens, the bog's green-grey and the camp's brown; props are stone, wood, iron and crimson cloth; the
 * spike plate owns the blue-grey iron and the boiling oil owns the hot colours.
 *
 * a outline · G ground (= t) · H lighter stone · S/P/t/u/s/r/p/V neutral stone and iron greys · h/N/M/T/d/n/q/W/X/L wood and
 * earth · c/D/o bone · k/y/x crimson cloth · Y/Z dull moss · spike plate only: I/J blue iron · oil only: E/K/R/F dark
 * oil and heat, z/A/O/e/B orange glints, w/v sheen
 */
/**
 * The one exception to the 0x72 palette: flagstone one step lighter than the ground (0x72's neutral #545454), for the
 * lit edges of the base-tile stones, scuffs and dust in the patches, and the lit ground lip on the near edge of the
 * sunken spike plate and the oil pools. 0x72's neutral greys stop at #545454 and jump to the blue #7b8994. The ground
 * itself is 0x72 #545454: darker than the units' steel (#7b8994 / #414859) and without its blue, so armour pops.
 */
export const FORTRESS_STONE = '#5f6061'

const P: Palette = {
  a: C.a, G: C.t, H: FORTRESS_STONE,
  S: C.S, P: C.P, t: C.t, u: C.u, s: C.s, r: C.r, p: C.p, V: C.V,
  I: C['#'], J: C.J,
  h: C.h, N: C.N, M: C.M, T: C['%'], d: C['$'], n: C.n, q: C.q, W: C.W, X: C.X, L: C.L,
  c: C.c, D: C.D, o: C.o,
  k: C.k, y: C.y, x: C.x,
  Y: C.Y, Z: C.Z,
  E: C.E, K: C.K, R: C['9'], F: C['!'], z: C.z, A: C.A, O: C.O, e: C['3'], B: C.B, w: C.w, v: C.v,
}

/** Palette chars only the boiling oil may use: nothing else on the stage shares its dark-and-orange look. */
export const FORTRESS_OIL_CHARS = 'EKRFzAOeBwv'
/** Palette chars only the spike plate may use: its blue-grey iron marks the trap. */
export const FORTRESS_SPIKE_CHARS = 'IJ'

const sprite = (rows: readonly string[]): Sprite => ({ palette: P, rows: [...rows] })

function stamp(g: Grid, x0: number, y0: number, rows: readonly string[]): void {
  rows.forEach((row, dy) => [...row].forEach((ch, dx) => ch !== '.' && g.set(x0 + dx, y0 + dy, ch)))
}

/** Draws the #222222 outline round the outside of every filled pixel (4-neighbour). Ground shadows go on after it. */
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

/** A soft ground shadow: a darker core and a dithered rim, only on empty pixels. */
function groundShadow(g: Grid, cx: number, cy: number, rx: number, ry: number): void {
  for (let y = 0; y < g.h; y++) {
    for (let x = 0; x < g.w; x++) {
      if (g.get(x, y) !== '.') continue
      const d = Math.hypot((x + 0.5 - cx) / rx, (y + 0.5 - cy) / ry)
      if (d < 0.7) g.set(x, y, 'r')
      else if (d < 1 || (d < 1.15 && (x + y) % 2 === 0)) g.set(x, y, 'u')
    }
  }
}

/** A 1 px contact shadow under the lowest pixel of every column (decals). */
function contactShadow(g: Grid): void {
  for (let x = 0; x < g.w; x++) {
    for (let y = g.h - 2; y >= 0; y--) {
      if (g.get(x, y) === '.') continue
      if (g.get(x, y + 1) === '.') g.set(x, y + 1, 's')
      break
    }
  }
}

/** Cylinder tone across its width, lit from the left: u in [-1, 1] → ramp index 0 (lit) .. 3 (deep shade). */
const cyl = (u: number): number => (u < -0.5 ? 0 : u < 0.2 ? 1 : u < 0.65 ? 2 : 3)

/** Dressed stone on vertical faces, lit → deep. */
const STONE = ['P', 't', 's', 'r', 'p'] as const
const stoneAt = (i: number): string => STONE[Math.max(0, Math.min(STONE.length - 1, i))] ?? 'p'

/** Draws a thin straight line from (x0, y0) to (x1, y1) in `ch`. */
function line(g: Grid, x0: number, y0: number, x1: number, y1: number, ch: string): void {
  const n = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0), 1)
  for (let i = 0; i <= n; i++) g.set(Math.round(x0 + ((x1 - x0) * i) / n), Math.round(y0 + ((y1 - y0) * i) / n), ch)
}

/** Copies every filled pixel of `src` onto `dst`. */
function over(dst: Grid, src: Grid): void {
  for (let y = 0; y < src.h; y++) for (let x = 0; x < src.w; x++) if (src.get(x, y) !== '.') dst.set(x, y, src.get(x, y))
}

/**
 * A broken stone block seen from the 3/4 view, angular: lit top face (S along the lit edge, P), front face (t), the
 * right side face in shade (r), straight edges and sharp corners. The top face is sheared one pixel to the right per
 * row (`lean` 1) or left (-1), so the chunk sits tilted like a dressed block knocked off a wall, not a round boulder; a
 * fracture line crosses the front of the larger ones. No outline (walkable rubble) unless the caller outlines it.
 */
function block(g: Grid, x0: number, y0: number, w: number, top: number, front: number, lean: -1 | 0 | 1 = 1): void {
  for (let y = 0; y < top + front; y++) {
    // the top face shears; the front face hangs straight below the top face's last row
    const shift = y < top ? (top - 1 - y) * lean : 0
    for (let x = 0; x < w; x++) {
      const gx = x0 + x + shift
      let ch: string
      if (y < top) ch = x === w - 1 ? 't' : y === 0 || x === 0 ? 'S' : 'P'
      else ch = x === w - 1 ? 'r' : y === top + front - 1 ? 's' : 't'
      g.set(gx, y0 + y, ch)
    }
    // the side face: a sliver of shade to the right of the sheared top
    if (y < top && lean === 1 && shift > 0) for (let k = 0; k < shift; k++) g.set(x0 + w + k, y0 + y + 1 + k, 'r')
  }
  if (w >= 5 && front >= 3) {
    const fx = x0 + Math.floor(w / 2)
    g.set(fx, y0 + top, 'r')
    g.set(fx + 1, y0 + top + 1, 'r')
  }
}

// ---------------------------------------------------------------- layer 1: ground

/**
 * Dressed flagstones, bevelled like the 0x72 floor stones: a soft mortar joint (`s`), a lit top and left edge (`H`,
 * broken now and then), a shaded bottom and right edge (`u`), so the floor has depth but stays within four close greys.
 *
 * Courses: a tile's top row is the course joint, except where the edge is "open" — there a tall stone (columns
 * `OPEN_SPAN`, between joints on columns 3 and 12) crosses from the tile above into this one, so the course lines are
 * broken. `FLOOR_SETS.fortress.baseEdges` picks, per tile, the variant whose top and bottom edges match a world-space
 * hash, so open edges line up across tiles and chunks. Vertical joints sit 3–13 px inside the tile (a stone crossing a
 * tile edge is at least 6 px wide). Wear: pits with a lit lower lip, hairline cracks, chipped corners.
 */
interface Course {
  /** Edges: 1 = open (a tall stone crosses it in `OPEN_SPAN`), 0 = course joint. */
  top: 0 | 1
  bottom: 0 | 1
  /** Vertical joints: x, from row, to row (inclusive). */
  v: readonly (readonly [x: number, y0: number, y1: number])[]
  /** Horizontal joints inside the tile: y, from column, to column (inclusive). */
  h: readonly (readonly [y: number, x0: number, x1: number])[]
  /** Hairline cracks: start, then steps (r right, u up, d down) of 1. */
  cracks: readonly (readonly [x: number, y: number, steps: string])[]
  pits: number
  /** Corners knocked off (a joint pixel inside the stone's corner): [x, y] of the stone pixel. */
  chips: readonly (readonly [number, number])[]
  /** Worn variant: a split flag (the long crack above), a missing flag, weeds in the joints. */
  wear?: 'split' | 'missing' | 'weeds'
}
/** Columns of a tall stone crossing an open course edge. */
export const FORTRESS_OPEN_SPAN = [4, 11] as const
/** Top and bottom edge of each base tile (`fortress_base_{i}`), for the layout. */
export const FORTRESS_BASE_EDGES: readonly (readonly [top: 0 | 1, bottom: 0 | 1])[] = [
  [0, 0], [0, 0], [0, 0], [0, 0], [1, 0], [0, 1], [1, 1], [0, 0], [0, 0], [0, 0], [0, 0], [0, 0], [0, 0], [0, 0],
]
const BASE_COURSES: readonly Course[] = [
  { top: 0, bottom: 0, v: [[5, 1, 15], [11, 1, 15]], h: [[9, 6, 10]], cracks: [], pits: 2, chips: [[12, 1]] },
  { top: 0, bottom: 0, v: [[4, 1, 15], [12, 1, 15]], h: [[8, 5, 11]], cracks: [], pits: 1, chips: [[5, 9], [11, 7]] },
  { top: 0, bottom: 0, v: [[3, 1, 15], [9, 1, 15]], h: [[6, 4, 8]], cracks: [[10, 3, 'rrdrdr']], pits: 1, chips: [[4, 15]] },
  { top: 0, bottom: 0, v: [], h: [], cracks: [[2, 9, 'rurrdr']], pits: 2, chips: [] },
  // a tall stone comes down from the tile above and ends on row 8; the stone under it runs on to the right
  { top: 1, bottom: 0, v: [[3, 0, 15], [12, 0, 8]], h: [[8, 4, 11]], cracks: [], pits: 1, chips: [[4, 9]] },
  // a tall stone starts on row 10 and runs down into the tile below; the stone over it runs on to the left
  { top: 0, bottom: 1, v: [[3, 10, 15], [12, 1, 15]], h: [[9, 4, 11]], cracks: [[5, 4, 'rrdr']], pits: 1, chips: [] },
  // one tall stone ends, the next begins
  { top: 1, bottom: 1, v: [[3, 0, 15], [12, 0, 15]], h: [[7, 4, 11]], cracks: [], pits: 1, chips: [[11, 8]] },
  // more closed tiles, so the same crack does not repeat across the field
  { top: 0, bottom: 0, v: [[6, 1, 15], [13, 1, 15]], h: [], cracks: [[1, 11, 'rrurr']], pits: 1, chips: [[14, 15]] },
  { top: 0, bottom: 0, v: [[2, 1, 15], [8, 1, 15]], h: [[10, 3, 7]], cracks: [], pits: 3, chips: [[3, 1], [9, 15]] },
  // worn variants (closed edges), only in rare clumps: a flag split right across, a flag gone (a hollow), weeds in the joints
  { top: 0, bottom: 0, v: [[10, 1, 15]], h: [], cracks: [[1, 4, 'rdrrdrdrrd']], pits: 0, chips: [[11, 1]], wear: 'split' },
  { top: 0, bottom: 0, v: [[4, 1, 15], [12, 1, 15]], h: [[8, 5, 11]], cracks: [], pits: 0, chips: [], wear: 'missing' },
  { top: 0, bottom: 0, v: [[7, 1, 15]], h: [[9, 8, 15]], cracks: [], pits: 1, chips: [], wear: 'weeds' },
  // big single stones (no joint inside the tile), laid in the same clumps so the paving is not all one size
  { top: 0, bottom: 0, v: [], h: [], cracks: [], pits: 1, chips: [[1, 15]] },
  { top: 0, bottom: 0, v: [], h: [], cracks: [[3, 6, 'rrdrr']], pits: 0, chips: [] },
]

function baseTile(n: number): Sprite {
  const r = createRandom(0xf0e + n * 7919)
  const c = BASE_COURSES[n] ?? BASE_COURSES[0]
  if (!c) throw new Error('no base course')
  const [o0, o1] = FORTRESS_OPEN_SPAN
  const open = (x: number): boolean => x >= o0 && x <= o1
  const joint = (x: number, y: number): boolean => {
    if (y < 0 || x < 0 || x > 15) return false // the row above is stone; neighbours' joints never sit on the tile edge
    if (y === 0) return !(c.top === 1 && open(x))
    if (y >= 16) return !(c.bottom === 1 && open(x)) // the next tile's course joint
    return c.v.some(([jx, y0, y1]) => x === jx && y >= y0 && y <= y1) || c.h.some(([jy, x0, x1]) => y === jy && x >= x0 && x <= x1)
  }
  // each stone its own grey: label the stones between the joints; a stone that runs on into the next tile (touches
  // the left or right edge) keeps the middle grey so it never changes tone at the tile seam, stones inside the tile
  // take one of three close greys, never the same as the stone before
  const region = new Int8Array(256).fill(-1)
  let regions = 0
  for (let y0 = 0; y0 < 16; y0++) {
    for (let x0 = 0; x0 < 16; x0++) {
      if (joint(x0, y0) || (region[y0 * 16 + x0] ?? 0) >= 0) continue
      const stack: [number, number][] = [[x0, y0]]
      region[y0 * 16 + x0] = regions
      while (stack.length > 0) {
        const [x, y] = stack.pop() ?? [0, 0]
        for (const [nx, ny] of [[x + 1, y], [x - 1, y], [x, y + 1], [x, y - 1]] as const) {
          if (nx < 0 || ny < 0 || nx > 15 || ny > 15 || joint(nx, ny) || (region[ny * 16 + nx] ?? 0) >= 0) continue
          region[ny * 16 + nx] = regions
          stack.push([nx, ny])
        }
      }
      regions++
    }
  }
  const TONES = ['u', 'G', 'H'] as const
  const LIT: Readonly<Record<string, string>> = { u: 'G', G: 'H', H: 'H' }
  const SHADE: Readonly<Record<string, string>> = { u: 's', G: 'u', H: 'G' }
  const edge = new Set<number>()
  for (let y = 0; y < 16; y++) for (const x of [0, 15]) if ((region[y * 16 + x] ?? -1) >= 0) edge.add(region[y * 16 + x] ?? -1)
  const tone: string[] = []
  let prev = 'G'
  for (let k = 0; k < regions; k++) {
    if (edge.has(k)) {
      tone.push('G')
      continue
    }
    const options = TONES.filter((t) => t !== prev)
    prev = options[int(r, 0, options.length - 1)] ?? 'G'
    tone.push(prev)
  }
  const g = new Grid(16, 16, 'G')
  for (let y = 0; y < 16; y++) {
    for (let x = 0; x < 16; x++) {
      const t = tone[region[y * 16 + x] ?? -1] ?? 'G'
      // joints half a step softer than v1, earth trodden into them here and there
      if (joint(x, y)) g.set(x, y, r() < 0.12 ? 'q' : 's')
      else if (joint(x, y + 1) || joint(x + 1, y)) g.set(x, y, SHADE[t] ?? 'u')
      // the lit edge is broken in places, like a worn arris
      else if ((joint(x, y - 1) || joint(x - 1, y)) && r() < 0.85) g.set(x, y, LIT[t] ?? 'H')
      else g.set(x, y, t)
    }
  }
  for (const [x, y] of c.chips) g.set(x, y, 's')
  // hairline cracks: dark line with its lit lower lip
  for (const [x0, y0, steps] of c.cracks) {
    let [x, y] = [x0, y0]
    for (const st of steps) {
      if ('uGH'.includes(g.get(x, y))) g.set(x, y, 's')
      if ('uG'.includes(g.get(x, y + 1)) && st !== 'd') g.set(x, y + 1, 'H')
      x += st === 'r' ? 1 : 0
      y += st === 'd' ? 1 : st === 'u' ? -1 : 0
    }
  }
  if (c.wear === 'missing') {
    // the flag between the joints is gone: a hollow with a broken, irregular rim (far wall dark, earth bottom, lit near
    // lip), and the cracks it left in the stones round it
    const inHole = (x: number, y: number): boolean => x >= 5 && x <= 11 && y >= 6 && y <= 14 && !(x <= 6 && y <= 7) && !(x >= 11 && y >= 13) && !(x === 11 && y === 6) && !(x === 5 && y === 12)
    for (let y = 5; y <= 15; y++) {
      for (let x = 4; x <= 12; x++) {
        if (!inHole(x, y)) {
          if (inHole(x, y - 1) && inHole(x, y - 2)) g.set(x, y, 'H')
          continue
        }
        const far = !inHole(x, y - 1) || !inHole(x - 1, y)
        const near = !inHole(x, y + 1)
        g.set(x, y, near ? 's' : far ? 'r' : (x + y) % 5 === 0 ? 'W' : 'q')
      }
    }
    for (const [x, y, ch] of [[8, 10, 't'], [9, 10, 'u'], [7, 11, 's']] as const) g.set(x, y, ch)
    for (const [x0, y0, steps] of [[13, 7, 'rdrd'], [3, 13, 'ldld']] as const) {
      let [x, y] = [x0, y0]
      for (const st of steps) {
        g.set(x, y, 's')
        if (st !== 'd' && g.get(x, y + 1) !== 's') g.set(x, y + 1, 'H')
        x += st === 'r' ? 1 : st === 'l' ? -1 : 0
        y += st === 'd' ? 1 : 0
      }
    }
  }
  if (c.wear === 'weeds') {
    // weeds pushing up through the joints: dull olive tufts, lit tips, rooted in the dark joint
    for (const [x, y] of [[7, 3], [7, 11], [11, 8], [13, 8], [2, 0]] as const) {
      g.set(x, y, 'Z')
      if (y > 0) g.set(x, y - 1, 'Y')
      g.set(x + 1, y, 'Z')
    }
  }
  // pits: a dark dent, lit on its lower-right lip
  for (let i = 0, tries = 0; i < c.pits && tries < 40; tries++) {
    const x = int(r, 2, 12)
    const y = int(r, 3, 12)
    if ([[x, y], [x + 1, y], [x + 1, y + 1]].some(([px, py]) => !'uGH'.includes(g.get(px ?? 0, py ?? 0)))) continue
    g.set(x, y, 's')
    if (r() < 0.5) g.set(x + 1, y, 's')
    g.set(x + 1, y + 1, 'H')
    i++
  }
  return sprite(g.rows())
}

// ---------------------------------------------------------------- layer 2: patches (flat floor cover)

export const FORTRESS_PATCH_SIZES = {
  planks_m: [30, 13], planks_l: [46, 21],
  moss_m: [28, 14], moss_l: [44, 20],
  broken_m: [22, 16], broken_l: [34, 22],
  dust_m: [32, 16], dust_l: [48, 22],
  // v2, after the reviewed kinds so their seeds stay the same
  worn_m: [40, 22], worn_l: [60, 30],
} as const
type PatchKind = keyof typeof FORTRESS_PATCH_SIZES

/**
 * Plank floor laid into the flagstones: boards running left-right, 3 px wood + 1 px dark gap, dark old wood a little
 * below the ground's value (no orange, so it sits on the grey stone) with worn lighter top edges, stone dust in the boards, butt joints and nail heads, ragged board
 * ends that stop at different lengths.
 */
function planksPatch(kind: PatchKind, seed: number): Sprite {
  const [w, h] = FORTRESS_PATCH_SIZES[kind]
  const r = createRandom(seed)
  const g = new Grid(w, h)
  const boards = Math.floor((h - 1) / 4)
  for (let i = 0; i < boards; i++) {
    const y0 = 1 + i * 4
    const x0 = int(r, 0, 4)
    const x1 = w - 1 - int(r, 0, 4)
    const butt = int(r, x0 + 6, x1 - 6)
    for (let x = x0; x <= x1; x++) {
      g.set(x, y0 - 1, 'X')
      // dark old wood, its top edge worn lighter in places
      for (let k = 0; k < 3; k++) g.set(x, y0 + k, x === butt ? 'X' : k === 0 && r() < 0.55 ? 'n' : 'q')
      g.set(x, y0 + 3, 'X')
    }
    // grain: short dark dashes along the board, a worn lighter spot
    for (let k = 0; k < (x1 - x0) / 14; k++) {
      const gx = int(r, x0 + 1, x1 - 4)
      const gy = y0 + int(r, 0, 2)
      if (Math.abs(gx - butt) < 3) continue
      g.set(gx, gy, 'W')
      g.set(gx + 1, gy, 'W')
    }
    // grey stone dust trodden into the boards
    for (let k = 0; k < (x1 - x0) / 9; k++) {
      const gx = int(r, x0 + 1, x1 - 3)
      const gy = y0 + int(r, 0, 2)
      if (Math.abs(gx - butt) < 2) continue
      g.set(gx, gy, 't')
      if (r() < 0.5) g.set(gx + 1, gy, 't')
    }
    // nail heads either side of the butt joint
    for (const nx of [butt - 2, butt + 2]) g.set(nx, y0 + 1, 's')
  }
  return sprite(g.rows())
}

/**
 * A well-trodden way: the flagstones worn smooth and a touch lighter (FORTRESS_STONE), their edges rounded off so only
 * stubs of the joints still show; frayed into the paving through 2 px crumbs.
 */
function wornPatch(kind: PatchKind, seed: number): Sprite {
  const [w, h] = FORTRESS_PATCH_SIZES[kind]
  const r = createRandom(seed)
  const g = new Grid(w, h)
  const noise = valueNoise(r, w, h, 5)
  const d = (x: number, y: number): number => Math.hypot((x + 1 - w / 2) / (w / 2 - 1), (y + 0.5 - h / 2) / (h / 2 - 1)) + noise(x, y) * 0.25
  for (let y = 1; y < h - 1; y++) {
    for (let x = 1; x < w - 2; x += 2) {
      const dd = d(x, y)
      if (dd < 0.65 || (dd < 1 && r() < ((1 - dd) / 0.35) * 0.5)) {
        g.set(x, y, 'H')
        g.set(x + 1, y, 'H')
      }
    }
  }
  // stubs of worn joints: short soft lines, rounded off at both ends
  for (let i = 0; i < (w * h) / 150; i++) {
    const x = int(r, 3, w - 8)
    const y = int(r, 3, h - 3)
    const horiz = r() < 0.6
    const len = int(r, 2, 4)
    for (let k = 0; k < len; k++) {
      const [px, py] = horiz ? [x + k, y] : [x, y + k - 1]
      if (g.get(px, py) === 'H' && d(px, py) < 0.6) g.set(px, py, 'G')
    }
  }
  return sprite(g.rows())
}

/**
 * Moss in the shade of the paving: a short crack, three or four low cushions on it (lit tops on the left, damp shade
 * under the right), not a long green line.
 */
function mossPatch(kind: PatchKind, seed: number): Sprite {
  const [w, h] = FORTRESS_PATCH_SIZES[kind]
  const r = createRandom(seed)
  const g = new Grid(w, h)
  const y0 = Math.round(h / 2)
  const x0 = Math.round(w * 0.2)
  const x1 = Math.round(w * 0.8)
  let y = y0
  for (let x = x0; x <= x1; x++) {
    if (r() < 0.3) y = Math.max(3, Math.min(h - 4, y + (r() < 0.5 ? -1 : 1)))
    g.set(x, y, 'r')
    if (g.get(x, y + 1) === '.') g.set(x, y + 1, 'H')
  }
  const n = kind === 'moss_l' ? 4 : 3
  for (let i = 0; i < n; i++) {
    const cx = Math.round(x0 + ((i + 0.5) / n) * (x1 - x0)) + int(r, -2, 2)
    const cy = y0 + int(r, -1, 1)
    const rx = 2.2 + r() * 1.6
    const ry = 1.5 + r()
    for (let yy = Math.floor(cy - ry - 1); yy <= cy + ry + 1; yy++) {
      for (let x = Math.floor(cx - rx - 1); x <= cx + rx + 1; x++) {
        const d = Math.hypot((x + 0.5 - cx) / rx, (yy + 0.5 - cy) / ry)
        if (d >= 1) continue
        const lit = (x + 0.5 - cx) / rx + (yy + 0.5 - cy) / ry < -0.4
        g.set(x, yy, lit ? 'Y' : 'Z')
      }
    }
    // damp shade tucked under the bottom right
    for (let x = Math.floor(cx - rx + 1); x <= cx + rx; x++) if (g.get(x, Math.round(cy + ry)) === '.' || g.get(x, Math.round(cy + ry)) === 'H') g.set(x, Math.round(cy + ry), 's')
  }
  return sprite(g.rows())
}

/**
 * Cracked flagstones: stones split by dark cracks, one stone knocked out. Where it was lies loose gravel around a small
 * shallow hole drawn with the depression cues (far shadow band, dark near bank, lit lip outermost), so the patch reads
 * as broken floor, not a dark blob.
 */
function brokenPatch(kind: PatchKind, seed: number): Sprite {
  const [w, h] = FORTRESS_PATCH_SIZES[kind]
  const r = createRandom(seed)
  const m = blobMask(r, w, h, 1)
  const g = new Grid(w, h)
  const seeds: [number, number][] = Array.from({ length: Math.round((w * h) / 70) }, () => [r() * w, r() * h])
  const owner = (x: number, y: number): number => {
    let best = 0
    let bd = Infinity
    seeds.forEach(([sx, sy], i) => {
      const d = Math.hypot(x + 0.5 - sx, (y + 0.5 - sy) * 1.3)
      if (d < bd) [bd, best] = [d, i]
    })
    return best
  }
  const tones: string[] = seeds.map(() => (r() < 0.4 ? 'H' : r() < 0.7 ? 'G' : 'u'))
  const cx = Math.floor(w / 2)
  const cy = Math.floor(h / 2)
  const missing = owner(cx, cy)
  // the hole: a small ellipse in the middle of the missing stone
  const hrx = kind === 'broken_l' ? 4.5 : 3
  const hry = kind === 'broken_l' ? 2.8 : 2
  const hole = (x: number, y: number): boolean => ((x + 0.5 - cx) / hrx) ** 2 + ((y + 0.5 - cy) / hry) ** 2 < 1
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if (!at(m, x, y)) continue
      const k = owner(x, y)
      const crack = owner(x + 1, y) !== k || owner(x, y + 1) !== k
      if (n4(m, x, y) < 4) {
        if (r() < 0.55) g.set(x, y, crack ? 's' : 'u')
        continue
      }
      if (k !== missing) g.set(x, y, crack ? 'r' : (tones[k] ?? 'G'))
      // a shallow depression (manual 04 §3): far edge a shadow band, body, near edge a dark bank line, then the lit
      // ground lip outermost; a darker ring on the ground just beyond the far edge
      else if (hole(x, y)) g.set(x, y, !hole(x, y - 1) || !hole(x, y + 1) ? 'p' : 'r')
      else if (hole(x, y - 1)) g.set(x, y, 'H')
      else if (hole(x, y + 1)) g.set(x, y, 's')
      // loose gravel where the stone was
      else g.set(x, y, r() < 0.35 ? 'u' : r() < 0.5 ? 's' : r() < 0.6 ? 'H' : 't')
    }
  }
  // chips knocked onto the stones
  for (let i = 0; i < (w * h) / 60; i++) {
    const x = int(r, 1, w - 2)
    const y = int(r, 1, h - 2)
    const ch = g.get(x, y)
    if ((ch === 'G' || ch === 'H') && owner(x, y) !== missing) g.set(x, y, 'u')
  }
  return sprite(g.rows())
}

/** Drifted dust: a pale stone-grey film, denser in the middle, thinning out over the stones, a few warm grains. */
function dustPatch(kind: PatchKind, seed: number): Sprite {
  const [w, h] = FORTRESS_PATCH_SIZES[kind]
  const r = createRandom(seed)
  const m = blobMask(r, w, h, 2)
  const core = blobMask(r, w, h, Math.round(h / 3.5))
  const noise = valueNoise(r, w, h, 4)
  const g = new Grid(w, h)
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if (!at(m, x, y)) continue
      const dense = at(core, x, y) ? 0.8 : 0.35
      if (r() < dense + noise(x, y) * 0.25) g.set(x, y, 'H')
    }
  }
  for (let i = 0; i < (w * h) / 60; i++) {
    const x = int(r, 2, w - 3)
    const y = int(r, 2, h - 3)
    if (at(core, x, y)) g.set(x, y, 'n')
  }
  return sprite(g.rows())
}

// ---------------------------------------------------------------- layer 3: decals

/** Walkable scatter: lit left, shaded right, a 1 px contact shadow; no #222222 outline (that marks obstacles). */
const DECALS: Readonly<Record<string, readonly string[]>> = {
  straw_a: [
    '..h..N..',
    '.N.hN.T.',
    'N.TNTT.T',
    '.TNTTNT.',
    'TTdTdTdT',
    '.ssssss.',
  ],
  straw_b: [
    '.h....N.....',
    'N.N.hN..N.h.',
    '.TNTT.TNTNT.',
    'TdTTdNTdTdTT',
    '.ssssssssss.',
  ],
  arrows: [
    'k............',
    '.kNNNNNNNNNS.',
    'y.TTTTTTTTTPS',
    '..k.......t..',
    '...kNNNNNNTS.',
    '..y.TTTTTTTPS',
    '...sssssssss.',
  ],
  arrow_stuck: [
    'k.k......',
    'ykyx.....',
    '.yyx.....',
    '..xNT....',
    '...NT....',
    '....NT...',
    '....NT...',
    '.....NT..',
    '.....NT..',
    '....sWTss',
    '.....sss.',
  ],
  bones: [
    '.c.......cD.',
    'cDDo....cDo.',
    '.oDDo..DDo..',
    '...oDDDDo...',
    '..cDDooDDo..',
    '.cDo....oDo.',
    '.oo......oo.',
    '.sss....sss.',
  ],
  skull: [
    '..cDDD..',
    '.cDDDDDo',
    'cDDDDDDo',
    'DWWDDWWo',
    'DWLDoWLo',
    '.DDDWDo.',
    '.oDoDoo.',
    '.ssssss.',
  ],
  banner_scrap: [
    '..kk.k.......',
    '.kkkkkkyk.y..',
    'kkDkkkkyyyyy.',
    '.kkDDkkkyyyx.',
    '..kkkDkyyxyy.',
    '...k.kyy.x...',
    '....ssssss...',
  ],
  helmet: [
    'c........c',
    'Do......Do',
    '.Do.PPt.o.',
    '..SPPPtto.',
    '.SPPPtttr.',
    '.PPttttrr.',
    '.tttrrrrr.',
    '..ssssss..',
  ],
}

/** Rubble: a few loose stone blocks and chips, each with its lit top and a contact shadow. */
function rubble(big: boolean): Sprite {
  const g = new Grid(big ? 15 : 11, big ? 8 : 6)
  if (big) {
    block(g, 0, 2, 6, 2, 3)
    block(g, 7, 0, 5, 2, 3)
    block(g, 11, 4, 3, 1, 2)
    block(g, 6, 5, 2, 1, 1)
  } else {
    block(g, 0, 1, 5, 2, 2)
    block(g, 6, 2, 3, 1, 2)
    block(g, 9, 0, 2, 1, 1)
  }
  contactShadow(g)
  return sprite(g.rows())
}

/** Pebbles and chips, one warm one. */
const PEBBLES = [
  '.SP.......',
  'SPPt..on..',
  'PPtt.onnq.',
  '.ss.SP.ss.',
  '...SPPt...',
  '....sss...',
]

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

// ---------------------------------------------------------------- layer 4: obstacles

/** Rect collider flush with a footprint given in sprite pixels (inclusive), relative to the bottom-centre pivot. */
const rectC = (w: number, h: number, x0: number, y0: number, x1: number, y1: number) =>
  ({ kind: 'rect', dx: (x0 + x1 + 1) / 2 - w / 2, dy: (y0 + y1 + 1) / 2 - h, hw: (x1 - x0 + 1) / 2, hh: (y1 - y0 + 1) / 2 }) as const

/** Wood for crates and barrels, lit → deep shade. */
const WOOD = ['M', 'T', 'd', 'q'] as const

/** A supply crate: planked top lit from the left, framed front with a diagonal brace, outlined, in its shadow. */
function crate(): Sprite {
  const g = new Grid(18, 21)
  // top face rows 1..5, front face rows 6..16, x 1..16
  for (let y = 1; y <= 5; y++) for (let x = 1; x <= 16; x++) g.set(x, y, y === 3 ? 'M' : x === 1 || y === 1 ? 'h' : x === 16 ? 'M' : 'N')
  for (let y = 6; y <= 16; y++) {
    for (let x = 1; x <= 16; x++) {
      const frame = x <= 2 || x >= 15 || y === 6 || y >= 15
      g.set(x, y, frame ? (x >= 15 ? 'd' : y === 6 ? 'M' : 'T') : (y - 7) % 3 === 2 ? 'd' : x > 12 ? 'd' : 'T')
    }
  }
  // brace from the bottom-left to the top-right of the panel, lit on top, shade under
  for (let x = 3; x <= 14; x++) {
    const y = Math.round(14 - ((x - 3) * 7) / 11)
    g.set(x, y, 'M')
    if (y + 1 < 15) g.set(x, y + 1, 'q')
  }
  // corner nails
  for (const [x, y] of [[2, 7], [15, 7], [2, 15], [15, 15]] as const) g.set(x, y, 's')
  outline(g)
  groundShadow(g, 9.5, 18, 10, 1.8)
  return sprite(g.rows())
}

/** An upright barrel: lid of planks, bulging staves lit from the left, two iron hoops following the curve. */
function barrel(): Sprite {
  const W = 16
  const H = 21
  const g = new Grid(W, H)
  const cx = 8
  const top = 5
  const bottom = 15
  const ry = 2.5
  const half = (y: number): number => 6 + 0.7 * Math.sin((Math.PI * Math.max(0, Math.min(bottom - top, y - top))) / (bottom - top))
  for (let y = top; y <= bottom + ry; y++) {
    for (let x = 0; x < W; x++) {
      const hw = half(y)
      const dx = x + 0.5 - cx
      if (Math.abs(dx) > hw) continue
      const u = dx / hw
      const arc = Math.sqrt(Math.max(0, 1 - u * u)) * ry
      if (y + 0.5 > bottom + arc) continue
      const tone = cyl(u)
      const stave = Math.round(dx + 20) % 3 === 0
      g.set(x, y, WOOD[Math.min(3, tone + (stave ? 1 : 0))] ?? 'q')
    }
  }
  for (const hy of [top + 2, bottom - 2]) {
    for (let x = 0; x < W; x++) {
      const dx = x + 0.5 - cx
      const hw = half(hy)
      if (Math.abs(dx) > hw) continue
      const y = Math.round(hy + Math.sqrt(Math.max(0, 1 - (dx / hw) ** 2)) * ry)
      g.set(x, y, dx < -2 ? 't' : 'p')
      g.set(x, y + 1, dx < -2 ? 'r' : 'p')
    }
  }
  // the lid: planks across, lit top-left, a dark rim
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const dx = (x + 0.5 - cx) / 6
      const dy = (y + 0.5 - top) / ry
      const d = Math.hypot(dx, dy)
      if (d >= 1) continue
      g.set(x, y, d > 0.72 ? (dx + dy < -0.4 ? 'M' : 'd') : x % 4 === 1 ? 'T' : dx + dy < -0.2 ? 'N' : 'M')
    }
  }
  outline(g)
  groundShadow(g, cx + 0.5, bottom + ry + 1.5, 8, 1.6)
  return sprite(g.rows())
}

/** A stone pillar: square-cut capital and plinth, a round shaft of stacked drums lit from the left, a crack, moss at the foot. */
function pillar(): Sprite {
  const W = 18
  const H = 40
  const g = new Grid(W, H)
  const cx = 9
  // shaft
  for (let y = 7; y <= 31; y++) {
    for (let x = 0; x < W; x++) {
      const dx = x + 0.5 - cx
      if (Math.abs(dx) > 5) continue
      const u = dx / 5
      const yy = y - Math.sqrt(Math.max(0, 1 - u * u)) * 1.5
      const joint = Math.round(yy) % 8 === 0
      g.set(x, y, u < -0.7 && !joint ? 'S' : stoneAt(cyl(u) + (joint ? 1 : 0)))
    }
  }
  // capital: a lit top slab and its front face; plinth: the same at the foot
  for (const [y0, top, front] of [[1, 3, 4], [31, 2, 4]] as const) {
    for (let y = y0; y < y0 + top + front; y++) {
      for (let x = 1; x <= 16; x++) {
        if (y < y0 + top) g.set(x, y, x === 1 || y === y0 ? 'S' : 'P')
        else g.set(x, y, x >= 15 ? 'r' : x >= 11 ? 's' : y === y0 + top ? 'P' : 't')
      }
    }
  }
  // a crack down the shaft, moss at the foot
  for (const [x, y] of [[8, 14], [8, 15], [9, 16], [9, 17], [10, 18], [9, 19]] as const) g.set(x, y, 'r')
  for (const [x, y, ch] of [[1, 36, 'Y'], [2, 36, 'Z'], [2, 35, 'Y'], [3, 36, 'Z'], [14, 36, 'Z']] as const) g.set(x, y, ch)
  outline(g)
  groundShadow(g, cx + 0.5, 37.5, 10, 1.8)
  // a darker core right under the plinth so the column stands off the grey floor
  for (let x = 2; x <= 16; x++) if (g.get(x, 38) === 'r' || g.get(x, 38) === 'u') g.set(x, 38, 'p')
  return sprite(g.rows())
}

/** A 2 px shaft, lit column left, shade column right. */
function shaft(g: Grid, x0: number, y0: number, x1: number, y1: number, lit: string, shade: string): void {
  line(g, x0, y0, x1, y1, lit)
  line(g, x0 + 1, y0, x1 + 1, y1, shade)
}

/**
 * Weapon rack: two posts and two rails in dark wood on a base plank, holding a sword, a spear, an axe and a second
 * sword upright, iron lit from the left.
 */
function weaponRack(): Sprite {
  const g = new Grid(30, 28)
  // weapons first, the front rail goes over them
  // sword: blade, guard, grip, pommel
  const sword = (x: number, y: number): void => {
    for (let k = 0; k < 13; k++) {
      g.set(x, y + k, k === 0 ? 'S' : 'S')
      g.set(x + 1, y + k, k === 0 ? '.' : 'P')
    }
    for (let k = -1; k <= 2; k++) g.set(x + k, y + 13, k < 1 ? 't' : 'r')
    g.set(x, y + 14, 'q')
    g.set(x + 1, y + 14, 'W')
    g.set(x, y + 15, 'q')
    g.set(x + 1, y + 15, 'W')
    g.set(x, y + 16, 'P')
    g.set(x + 1, y + 16, 't')
  }
  sword(5, 6)
  sword(22, 7)
  // spear
  shaft(g, 11, 4, 11, 24, 'N', 'T')
  stamp(g, 10, 0, ['.S.', 'SPt', 'SPt', '.t.'])
  // axe
  shaft(g, 16, 5, 16, 24, 'N', 'T')
  stamp(g, 13, 4, ['.SPP', 'SPPt', 'SPPt', '.tt.'])
  // posts
  for (const x of [1, 27]) for (let y = 4; y <= 25; y++) {
    g.set(x, y, 'd')
    g.set(x + 1, y, 'q')
  }
  // rails: lit top edge, dark underside
  for (const ry of [8, 20]) for (let x = 1; x <= 28; x++) {
    g.set(x, ry, 'T')
    g.set(x, ry + 1, 'q')
  }
  // base plank
  for (let x = 0; x <= 29; x++) {
    g.set(x, 24, x === 0 ? 'M' : 'T')
    g.set(x, 25, 'd')
  }
  outline(g)
  groundShadow(g, 15, 26.5, 16, 1.6)
  return sprite(g.rows())
}

/**
 * Banner pole: a spear-tipped pole on a stone block, a crossbar holding a crimson orc banner (bone-white tusk mark,
 * a fold, a swallow-tail hem).
 */
function bannerPole(): Sprite {
  const W = 16
  const H = 46
  const g = new Grid(W, H)
  // pole and spear tip
  shaft(g, 7, 3, 7, 40, 'N', 'T')
  stamp(g, 6, 0, ['.S..', 'SPt.', '.Pt.'])
  // crossbar
  for (let x = 2; x <= 13; x++) {
    g.set(x, 6, 'T')
    g.set(x, 7, 'd')
  }
  for (const x of [2, 13]) g.set(x, 5, 'M')
  // banner hanging from the bar
  const hem = (x: number): number => 27 - Math.abs(x - 7.5) * 0.8 + (Math.abs(x - 7.5) < 1.5 ? -3 : 0)
  for (let x = 3; x <= 12; x++) {
    for (let y = 8; y <= hem(x); y++) {
      const fold = x === 6 || x === 10
      g.set(x, y, x <= 4 ? 'k' : fold ? 'y' : x >= 11 ? 'y' : 'k')
    }
  }
  // tusk mark: two curved tusks
  for (const [x, y] of [[5, 12], [5, 13], [6, 14], [7, 15], [10, 12], [10, 13], [9, 14], [8, 15], [7, 16], [8, 16], [7, 18], [8, 18]] as const) g.set(x, y, 'D')
  g.set(5, 12, 'c')
  // stone block at the foot
  for (let y = 38; y <= 42; y++) for (let x = 3; x <= 12; x++) g.set(x, y, y <= 39 ? (x === 3 || y === 38 ? 'S' : 'P') : x >= 11 ? 'r' : 't')
  outline(g)
  groundShadow(g, 8.5, 44, 8, 1.6)
  return sprite(g.rows())
}

/** Height of the low wall's front face and depth of its top face. */
const WALL_FRONT = 12
const WALL_TOP = 5

/** Front face of a low wall: two courses of dressed blocks, joints staggered, lit top-left corners, a darker foot. */
function wallFront(g: Grid, x0: number, x1: number, y0: number, seed: number): void {
  const r = createRandom(seed)
  for (let c = 0; c < 2; c++) {
    const cy = y0 + c * 6
    let x = x0 - (c === 0 ? int(r, 2, 4) : int(r, 6, 8))
    while (x <= x1) {
      const bw = int(r, 6, 9)
      const shade = r() < 0.3
      for (let bx = Math.max(x0, x); bx < Math.min(x1 + 1, x + bw); bx++) {
        for (let k = 0; k < 6; k++) {
          const y = cy + k
          if (y >= y0 + WALL_FRONT) continue
          const joint = k === 5 || bx === x + bw - 1
          const lit = k === 0 && bx - x < 2 && bx > x0
          g.set(bx, y, joint ? 'r' : lit ? 'P' : shade ? 's' : 't')
        }
      }
      x += bw
    }
  }
  // a crack through one block, a moss tuft at the foot
  const cx = int(r, x0 + 4, x1 - 4)
  for (const [dx, dy] of [[0, 1], [1, 2], [1, 3], [0, 4]] as const) g.set(cx + dx, y0 + 6 + dy, 'r')
  const mx = int(r, x0 + 1, x1 - 3)
  for (const [dx, ch] of [[0, 'Y'], [1, 'Z'], [2, 'Z']] as const) g.set(mx + dx, y0 + WALL_FRONT - 1, ch)
}

/**
 * Top face of a battlement: merlons (lit capstones, S on the lit edge) and between them the crenels, the walkway a
 * step down in shade with a dark lip where the merlon's side drops to it. `crenel` says which top pixels are walkway.
 */
function wallTop(g: Grid, x0: number, x1: number, y0: number, y1: number, joint: (x: number, y: number) => boolean, crenel: (x: number, y: number) => boolean = () => false): void {
  for (let y = y0; y <= y1; y++) {
    for (let x = x0; x <= x1; x++) {
      if (crenel(x, y)) {
        // the merlon to the left casts its edge onto the walkway: dark first column, shaded stone after; the wall's
        // outer lit face keeps its 1 px light line down the left
        g.set(x, y, x === x0 ? 'P' : !crenel(x - 1, y) || !crenel(x, y - 1) ? 'r' : 's')
        continue
      }
      g.set(x, y, joint(x, y) ? 't' : x === x0 || y === y0 || crenel(x - 1, y) || crenel(x, y - 1) ? 'S' : x === x1 ? 't' : 'P')
    }
  }
}

/** Low stone wall running left-right: capstone top, two courses of blocks in front, outlined, shadow at the foot. */
function wallH(): Sprite {
  const W = 34
  const g = new Grid(W, 22)
  // merlons 5 px, crenels 3 px
  wallTop(g, 1, W - 2, 1, WALL_TOP, (x) => x % 8 === 5, (x) => x % 8 >= 5)
  wallFront(g, 1, W - 2, WALL_TOP + 1, 0x3a11)
  outline(g)
  groundShadow(g, W / 2, 19.5, W / 2, 2)
  return sprite(g.rows())
}

/** Length of the vertical wall's top strip (rows). */
const WALL_V_LEN = 32

/**
 * The same wall turned to run away from the camera, drawn like the camp's vertical fence: a narrow capstone strip
 * seen from above (8 px, capstones staggered across it), the east side face as a shaded 3 px band down its whole
 * length (block joints across it, a darker foot), the near end's front face as tall as the horizontal piece's, and the
 * ground shadow down the right side. The long shaded side is what makes it read as a wall lying along the ground,
 * not a standing column.
 */
function wallV(): Sprite {
  const W = 14
  const H = WALL_V_LEN + WALL_FRONT + 4
  const g = new Grid(W, H)
  const bottom = WALL_V_LEN + WALL_FRONT // last row of the near front face
  // east side face: from the top strip's far end down to the ground at the near end
  for (let y = 1; y <= bottom; y++) {
    const joint = (y + 3) % 7 === 0 && y > 2
    const foot = y >= bottom - 1
    g.set(9, y, joint ? 'r' : foot ? 'r' : y <= 2 ? 't' : 's')
    g.set(10, y, joint || foot ? 'r' : 'u')
    g.set(11, y, joint || foot ? 'p' : 'r')
  }
  // capstones: joints across the strip every 7 rows, a joint along the middle staggered between them
  wallTop(g, 1, 8, 1, WALL_V_LEN, (x, y) => y % 7 === 0 || (x === (Math.floor(y / 7) % 2 === 0 ? 4 : 5) && y % 7 !== 0), (_, y) => y >= 8 && (y - 8) % 8 >= 5 && y < WALL_V_LEN - 1)
  wallFront(g, 1, 8, WALL_V_LEN + 1, 0x3a17)
  outline(g)
  for (let y = WALL_FRONT; y < H - 1; y++) if (g.get(13, y) === '.') g.set(13, y, y % 2 === 0 ? 'u' : '.')
  groundShadow(g, 7, H - 1.5, 7, 1.6)
  return sprite(g.rows())
}

/**
 * Footprint colliders, relative to the pivot (the sprite's bottom centre), flush with the base on the ground: round
 * things circles `r`, straight and boxy things rects (`hw`/`hh` either side; the outline included, the bottom edge on
 * the bottom outline row). The walls' footprint is their top face moved down by the front face's height.
 */
export const FORTRESS_PROPS = {
  crate: { size: [18, 21], collider: rectC(18, 21, 0, 12, 17, 17) },
  barrel: { size: [16, 21], collider: { dx: 0.5, dy: -4.5, r: 6.5 } },
  pillar: { size: [18, 40], collider: { dx: 0.5, dy: -5.5, r: 7 } },
  rack: { size: [30, 28], collider: rectC(30, 28, 0, 22, 29, 26) },
  banner: { size: [16, 46], collider: { dx: 0.5, dy: -4.5, r: 4.5 } },
  wall_h: { size: [34, 22], collider: rectC(34, 22, 0, 1 + WALL_FRONT, 33, 1 + WALL_TOP + WALL_FRONT) },
  wall_v: { size: [14, WALL_V_LEN + WALL_FRONT + 4], collider: rectC(14, WALL_V_LEN + WALL_FRONT + 4, 0, 1 + WALL_FRONT, 11, 1 + WALL_V_LEN + WALL_FRONT) },
} as const

// ---------------------------------------------------------------- gimmick: arrow tower

/**
 * Arrow tower gimmick (spec §4.1): the same footprint collider for the intact and the destroyed tower (the stump still
 * blocks), and the muzzle point where arrows leave (the mounted crossbow on the parapet). All relative to the pivot,
 * the sprite's bottom centre.
 */
export const FORTRESS_TOWER = {
  intact: { key: 'fortress_tower', size: [30, 58] },
  /** Below half HP (optional frame): cracked drum, a merlon knocked off, the pennant torn, one bow arm snapped. */
  damaged: { key: 'fortress_tower_damaged', size: [30, 58] },
  broken: { key: 'fortress_tower_broken', size: [36, 32] },
  collider: { dx: 0, dy: -6.5, rx: 11, ry: 5 },
  muzzle: { dx: 0, dy: -38 },
} as const

/**
 * Stone drum of a round tower from row `top` to its base ellipse at `base`, lit from the left; mortar courses curve
 * with the front of the drum and the joints stagger course to course. `cut(x)` (optional) is the top row per column.
 */
function towerDrum(g: Grid, cx: number, top: number, base: number, rx: number, ry: number, cut?: (x: number) => number): void {
  for (let y = 0; y < g.h; y++) {
    for (let x = 0; x < g.w; x++) {
      const dx = x + 0.5 - cx
      if (Math.abs(dx) >= rx) continue
      const u = dx / rx
      const arc = Math.sqrt(Math.max(0, 1 - u * u)) * ry
      if (y + 0.5 > base + arc || y < (cut ? cut(x) : top)) continue
      const yy = y - arc - top
      const course = Math.floor(yy / 5)
      const s = (Math.asin(u) / (Math.PI / 2)) * 2.4 + course * 0.5
      const joint = yy - course * 5 < 1 || Math.abs(s - Math.round(s)) < 0.09
      g.set(x, y, u < -0.7 && !joint ? 'S' : stoneAt(cyl(u) + (joint ? 1 : 0)))
    }
  }
}

/** Fills an ellipse, choosing each pixel's char from its normalised offset. */
function fillEllipse(g: Grid, cx: number, cy: number, rx: number, ry: number, ch: (dx: number, dy: number) => string): void {
  for (let y = 0; y < g.h; y++) {
    for (let x = 0; x < g.w; x++) {
      const dx = (x + 0.5 - cx) / rx
      const dy = (y + 0.5 - cy) / ry
      if (dx * dx + dy * dy < 1) g.set(x, y, ch(dx, dy))
    }
  }
}

/**
 * A squat round stone tower: a drum of dressed stone with two arrow slits, a wider crenellated parapet on corbels, a
 * plank floor inside it with a mounted crossbow aimed toward the camera, a crimson banner hanging on the lit side.
 */
/** Rows of the tower body (drum, parapet, ballista); the sprite adds TOWER_HEAD rows above for the pennant. */
const TOWER_BODY_H = 50
const TOWER_HEAD = 8

function tower(state: 'intact' | 'damaged' = 'intact'): Sprite {
  const W = FORTRESS_TOWER.intact.size[0]
  const H = TOWER_BODY_H
  const g = new Grid(W, H)
  const cx = W / 2
  const base = H - 7
  towerDrum(g, cx, 17, base, 10, 4)
  // the parapet's shadow on the top of the drum
  for (let y = 17; y <= 19; y++) for (let x = 0; x < W; x++) if (g.get(x, y) !== '.') g.set(x, y, y === 17 ? 'p' : g.get(x, y) === 'P' ? 't' : 'r')
  // arrow slits with a lit sill
  for (const [sx, sy] of [[cx - 4, 25], [cx + 3, 28]] as const) {
    // lit from inside: a crimson glow down the slit, darker at its head
    for (let y = sy; y < sy + 5; y++) g.set(sx, y, y === sy ? 'y' : 'k')
    g.set(sx, sy + 5, 'P')
  }
  // corbels under the parapet
  for (let x = 2; x < W - 2; x++) {
    const dx = x + 0.5 - cx
    if (Math.abs(dx) > 11.5) continue
    const y = Math.round(16 + Math.sqrt(Math.max(0, 1 - (dx / 12) ** 2)) * 4.5)
    if (x % 3 !== 0) g.set(x, y, Math.abs(dx) > 8 && dx > 0 ? 'r' : 's')
  }
  // parapet band: rim ellipse at row 8, front face down to row 14
  const pr = 12.5
  const pry = 4.5
  const pTop = 9
  const pBot = 14
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const dx = x + 0.5 - cx
      if (Math.abs(dx) >= pr) continue
      const u = dx / pr
      const arc = Math.sqrt(Math.max(0, 1 - u * u)) * pry
      if (y + 0.5 > pBot + arc || y + 0.5 < pTop + arc) continue
      const joint = Math.round(y - arc) === pTop + 3 || Math.abs(((Math.asin(u) / (Math.PI / 2)) * 3.5) % 1) < 0.1
      g.set(x, y, u < -0.7 && !joint ? 'S' : stoneAt(cyl(u) + (joint ? 1 : 0)))
    }
  }
  // walkway on the wall top, plank floor inside
  fillEllipse(g, cx, pTop, pr, pry, (dx, dy) => (dx + dy < -0.9 ? 'S' : 'P'))
  fillEllipse(g, cx, pTop, pr - 2.5, pry - 1.5, (dx) => (Math.round((dx + 1) * 6) % 3 === 0 ? 'W' : 'q'))
  // merlons round the rim: the far ones show their shaded inner faces, the near ones their lit outer faces
  const merlon = (front: boolean): void => {
    for (let i = 0; i < 10; i++) {
      const th = ((i + 0.5) / 10) * Math.PI * 2
      const sin = Math.sin(th)
      if (sin > 0 !== front) continue
      const mx = Math.round(cx + Math.cos(th) * (pr - 1.2) - 1)
      const my = Math.round(pTop + sin * (pry - 0.8))
      const u = Math.cos(th)
      for (let k = 0; k < 3; k++) {
        for (let j = 0; j < 3; j++) g.set(mx + j, my - 3 + k, k === 0 ? (j === 0 ? 'S' : 'P') : front ? stoneAt(cyl(u * 0.9 + (j - 1) * 0.15)) : j === 2 ? 'r' : 's')
      }
    }
  }
  merlon(false)
  merlon(true)
  // a ballista on its swivel mount, aimed straight at the camera and raised over the parapet so the tower reads as a
  // live turret at ×1: the wooden stock running back, a 16 px steel bow across its front (lit top edge, shaded under
  // edge, tips bent back), the string drawn back to the stock, the bolt's pale head under the bow (FORTRESS_TOWER.muzzle)
  const bow = new Grid(W, H)
  stamp(bow, 7, 1, [
    '.......Md.......',
    '.......Md.......',
    '......DMdD......',
    '.....D.Md.D.....',
    '....D..Md..D....',
    '...D...Md...D...',
    '..D....Md....D..',
    '.D.....Md.....D.',
    'P......Md......t',
    'SSSSSSSPPPPPPPPt',
    '.rrrrrroorrrrrr.',
    '.......cc.......',
  ])
  if (state === 'damaged') for (let y = 0; y < H; y++) for (let x = 17; x < W; x++) if (y >= 7 && y <= 11) bow.set(x, y, '.')
  outline(bow)
  over(g, bow)
  // crimson banner hanging from the parapet on the lit side
  for (let y = 14; y <= 23; y++) {
    for (let x = 5; x <= 7; x++) {
      if (y === 23 && x === 6) continue
      g.set(x, y, x === 7 ? 'y' : 'k')
    }
  }
  g.set(6, 17, 'D')
  g.set(6, 18, 'D')
  // the sprite: the body under TOWER_HEAD rows for a crimson pennant on a pole at the back, flying to the right
  const out = new Grid(W, H + TOWER_HEAD)
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (g.get(x, y) !== '.') out.set(x, y + TOWER_HEAD, g.get(x, y))
  for (let y = 1; y <= TOWER_HEAD + 6; y++) if (out.get(5, y) === '.') out.set(5, y, y === 1 ? 'N' : 'q')
  const pennant = state === 'damaged' ? ['kkk.y', 'kk.y.', 'ky...'] : ['kkkkkkk.', 'kkkkkky.', 'kkkkyy..', 'kkyy....', 'ky......']
  stamp(out, 6, 2, pennant)
  if (state === 'damaged') {
    // a merlon knocked off the front right, cracks down the drum's face
    for (let y = TOWER_HEAD + 6; y <= TOWER_HEAD + 13; y++) for (let x = 20; x <= 24; x++) if (y < TOWER_HEAD + 9 || x > 21) out.set(x, y, '.')
    const crack = [[19, 24], [20, 25], [20, 26], [21, 27], [20, 28], [20, 29], [21, 30], [22, 31], [22, 32], [21, 33], [11, 30], [12, 31], [12, 32], [11, 33], [11, 34]] as const
    for (const [x, y] of crack) {
      if (out.get(x, y + TOWER_HEAD) === '.') continue
      out.set(x, y + TOWER_HEAD, 'V')
      if (out.get(x + 1, y + TOWER_HEAD) !== '.' && !crack.some(([cx2, cy2]) => cx2 === x + 1 && cy2 === y)) out.set(x + 1, y + TOWER_HEAD, 'P')
    }
  }
  outline(out)
  groundShadow(out, cx + 1, base + 2 + TOWER_HEAD, 13, 2.6)
  if (state === 'damaged') for (const [x, y] of [[24, 54], [26, 53], [4, 55]] as const) if (out.get(x, y) === '.' || out.get(x, y) === 'u') out.set(x, y, 's')
  return sprite(out.rows())
}

/**
 * The tower after it is destroyed: a jagged stump of the drum (taller on the left), its broken top showing the wall
 * thickness and the dark hollow inside, a snapped beam sticking out of it, fallen blocks round the foot, the torn banner
 * on the ground. Same base and collider as the intact tower.
 */
function towerBroken(): Sprite {
  const [W, H] = FORTRESS_TOWER.broken.size
  const g = new Grid(W, H)
  const cx = W / 2
  const base = H - 7
  const rx = 10
  // jagged top: high on the left, stepping down to the right in block-sized steps
  const cut = (x: number): number => {
    const dx = x + 0.5 - cx
    return dx < -6 ? 3 : dx < -2 ? 7 : dx < 3 ? 10 : dx < 7 ? 9 : 12
  }
  towerDrum(g, cx, 3, base, rx, 4, cut)
  // broken top surface: each column's top two pixels lit (wall thickness), the hollow behind the front wall
  for (let x = 0; x < W; x++) {
    const dx = x + 0.5 - cx
    if (Math.abs(dx) >= rx) continue
    const c = cut(x)
    g.set(x, c, Math.abs(dx) > rx - 1.5 ? 'P' : 'S')
    if (g.get(x, c + 1) !== '.') g.set(x, c + 1, 'P')
  }
  fillEllipse(g, cx + 0.5, 13, rx - 2.5, 2.6, (dx, dy) => (dy < -0.3 ? 'p' : dx < -0.4 ? 'V' : 'p'))
  // snapped beam leaning out of the hollow
  shaft(g, 17, 13, 24, 5, 'N', 'T')
  g.set(24, 4, 'h')
  g.set(25, 4, 'N')
  // the crossbow's broken bow arm on the rim
  line(g, 8, 9, 11, 7, 'P')
  outline(g)
  // fallen blocks round the foot (outlined, they are part of the obstacle), then the torn banner lying flat
  const rubbleG = new Grid(W, H)
  for (const [x, y, w, t, f] of [[0, 21, 5, 2, 3], [4, 25, 4, 1, 2], [27, 20, 6, 2, 3], [31, 24, 4, 2, 2], [11, 27, 3, 1, 2], [21, 26, 4, 1, 2]] as const) block(rubbleG, x, y, w, t, f)
  outline(rubbleG)
  over(g, rubbleG)
  stamp(g, 23, 27, ['.kkky.', 'kkDkyy', '.k.yy.'])
  groundShadow(g, cx + 1, base + 2, 15, 2.6)
  return sprite(g.rows())
}

// ---------------------------------------------------------------- gimmick: spike trap

/**
 * Spike trap plate (spec §4.2): a 32×32 plate sunk into the floor (`plate` inside the sprite, its edge = the hit
 * square); the sprite has `plate.y` rows above it for the raised spikes. Pivot = the plate centre. Frames: `down`
 * (retracted), `rattle` (warning: loop the two at `rattleFps`), `up` (raised).
 */
export const FORTRESS_SPIKES = {
  size: [32, 36],
  plate: { x: 0, y: 4, w: 32, h: 32 },
  pivot: [16, 20],
  down: 'fortress_spikes_down',
  rattle: ['fortress_spikes_rattle_0', 'fortress_spikes_rattle_1'],
  rattleFps: 12,
  up: 'fortress_spikes_up',
} as const

/**
 * Slots on the plate, row by row (local y of each 2 px slot, left x of each 3 px slot): rows of four and three
 * alternate, staggered, so raised spikes never stack into a column.
 */
const SLOTS: readonly (readonly [number, readonly number[]])[] = [
  [6, [3, 11, 18, 26]],
  [12, [7, 14, 22]],
  [18, [3, 11, 18, 26]],
  [24, [7, 14, 22]],
]

/** One raised spike, rows from the tip down: a white glint, then 2 and 3 px of steel lit left, shaded right. */
const SPIKE = ['.c.', '.St', '.St', 'SPt', 'SPt', 'Ptr'] as const

type SpikeState = 'down' | 'rattle0' | 'rattle1' | 'up'

/**
 * The plate: far edge a stained line then a 2 px shadow band (the recess's far wall), side walls dark, near edge a dark
 * line then the lit stone lip outermost; the blue-grey iron body in four panels (each lit along its top edge)
 * with rivets, 4×4 slots. Retracted: dark
 * slots, dull tips deep inside. Rattle: the body jolts 1 px and steel tips glint in the slots. Up: outlined steel spikes,
 * a white glint at each tip, blood on a few.
 */
function spikePlate(state: SpikeState): Sprite {
  const [W, H] = FORTRESS_SPIKES.size
  const { y: oy } = FORTRESS_SPIKES.plate
  const g = new Grid(W, H)
  const shift = state === 'rattle0' ? -1 : state === 'rattle1' ? 1 : 0
  // body (shifted when rattling), then the fixed recess edges over it
  for (let y = 3; y <= 29; y++) {
    for (let x = 1; x <= 30; x++) {
      const bx = x - shift
      const seam = bx === 15 || y === 16
      // each panel's top edge catches the light, so the iron reads as four panels instead of one dark slab
      const lit = (y === 4 || y === 17) && bx > 2 && bx !== 16 && bx < 30
      const lit2 = (y === 5 || y === 18) && bx > 3 && bx !== 16 && bx !== 17 && bx < 29 && (bx + y) % 3 !== 0
      g.set(x, oy + y, seam ? 'J' : y === 3 || bx === 1 ? 'J' : lit ? 'P' : lit2 ? 'P' : 'I')
    }
  }
  for (const [rx, ry] of [[3, 2], [12, 2], [19, 2], [28, 2]] as const) {
    for (const yy of [ry + 1, ry + 13, ry + 27]) if (yy < 30 && yy > 3) g.set(rx + shift, oy + yy, 't')
  }
  for (const [sy, xs] of SLOTS) {
    for (const sx of xs) {
      // slots: navy iron shadow over a dark row, not black, so the plate is not the darkest thing on screen
      for (let k = 0; k < 3; k++) {
        g.set(sx + k + shift, oy + sy, 'J')
        g.set(sx + k + shift, oy + sy + 1, 'p')
      }
      if (state === 'down') g.set(sx + 1 + shift, oy + sy + 1, 's')
      if (state === 'rattle0' || state === 'rattle1') {
        g.set(sx + shift, oy + sy + 1, 'P')
        g.set(sx + 1 + shift, oy + sy + 1, 'S')
        g.set(sx + 1 + shift, oy + sy, 'P')
      }
    }
  }
  for (let x = 0; x < W; x++) {
    g.set(x, oy, 'u')
    g.set(x, oy + 1, 'p')
    g.set(x, oy + 2, 'r')
    g.set(x, oy + 30, 'p')
    g.set(x, oy + 31, 'H')
  }
  for (let y = 1; y <= 30; y++) {
    g.set(0, oy + y, 'p')
    g.set(31, oy + y, y === 30 ? 'p' : 'r')
  }
  g.set(0, oy, 'u')
  g.set(31, oy + 31, 'H')
  if (state === 'up') {
    // far rows first, each row outlined so nearer spikes overlap the ones behind
    let n = 0
    for (const [sy, xs] of SLOTS) {
      const row = new Grid(W, H)
      for (const sx of xs) {
        const tipY = oy + sy + 2 - SPIKE.length
        stamp(row, sx, tipY, SPIKE)
        if (n % 5 === 2) row.set(sx + 1, tipY + 2, 'k')
        if (n % 5 === 2) row.set(sx + 1, tipY + 3, 'y')
        n++
      }
      outline(row)
      over(g, row)
    }
  }
  return sprite(g.rows())
}

// ---------------------------------------------------------------- gimmick: boiling oil

/**
 * Boiling oil (spec §4.3). `pool`: the 6 s puddle, hit ellipse `rx`×`ry` round `center` (sprite pixels), its outer
 * ring on the ellipse; loops `fortress_oil_{0..5}` at `fps`. `pour`: the one-shot splash when the oil lands,
 * `fortress_oil_pour_{0..5}`, pivot = the landing point (the pool's centre), ending as the full pool. fx-style keys.
 */
export const FORTRESS_OIL = {
  pool: { size: [44, 24], center: [22, 13], rx: 20, ry: 10, frames: 6, fps: 8 },
  pour: { size: [52, 56], pivot: [26, 43], frames: 6, fps: 12 },
} as const

/** Bubble life, one stage per frame: forming, small dome, big dome, pop spray, ripple, gone. Rows centred on the bubble. */
const BUBBLE: readonly (readonly string[])[] = [
  ['z'],
  ['zz', 'eV'],
  ['.zz.', 'zeVz', '.zz.'],
  ['.zzz.', 'zeVVz', 'zVVVz', '.zzz.'],
  ['O...O', '..e..', 'A...A'],
  ['.R.R.'],
]

/** Bubbles: x, y offset from the centre (in ellipse units), phase. Three phases two apart keep the pool always busy. */
const BUBBLES: readonly (readonly [number, number, number])[] = [[-0.45, -0.05, 0], [0.2, 0.2, 2], [0.5, -0.25, 4], [-0.1, -0.4, 3]]

/**
 * Sunken oil: far edge the stained stone ring then a 2 px shadow band; near edge a black line then the lit stone lip
 * outermost; the body near-black with dark-red heat drifting through it, a cool sheen on the far side, orange glints.
 */
function oilPuddle(g: Grid, cx: number, cy: number, rx: number, ry: number, frame: number, glints: boolean): void {
  const inside = (x: number, y: number, k: number): boolean => ((x + 0.5 - cx) / (rx - k)) ** 2 + ((y + 0.5 - cy) / (ry - k)) ** 2 < 1
  const heat = valueNoise(createRandom(0x011), 64, 32, 5)
  const t = (frame / 6) * Math.PI * 2
  for (let y = 0; y < g.h; y++) {
    for (let x = 0; x < g.w; x++) {
      if (!inside(x, y, 0)) continue
      const dy = (y + 0.5 - cy) / ry
      const ring = !inside(x, y, 1) ? 0 : !inside(x, y, 2) ? 1 : !inside(x, y, 3) ? 2 : 3
      const near = dy > 0.3
      if (ring === 0) g.set(x, y, near ? 'H' : 'u')
      else if (ring === 1) g.set(x, y, near ? 'K' : 'p')
      else if (ring === 2 && !near) g.set(x, y, 'V')
      else {
        const h = heat(x + Math.cos(t) * 2 + 8, y + Math.sin(t) * 1.5 + 8)
        g.set(x, y, h > 0.35 ? 'R' : h > -0.2 ? 'E' : 'K')
      }
    }
  }
  if (rx < 6) return
  // sheen: a thin curved highlight in the far half, shimmering a pixel across the loop
  for (let i = -4; i <= 4; i++) {
    const x = Math.round(cx - rx * 0.25 + i * (rx / 12) + (frame % 3 === 0 ? 0 : 1))
    const y = Math.round(cy - ry * 0.5 + (i * i) / 10)
    if (inside(x, y, 3)) g.set(x, y, Math.abs(i) < 2 ? 'v' : 'w')
  }
  if (!glints) return
  // orange heat glints twinkling
  const G = [[-0.6, 0.3], [-0.2, 0.5], [0.35, 0.45], [0.7, 0.1], [0.05, -0.2], [-0.7, -0.1]] as const
  G.forEach(([ux, uy], i) => {
    const x = Math.round(cx + ux * rx)
    const y = Math.round(cy + uy * ry)
    if ((i + frame) % 3 === 0) {
      g.set(x, y, 'O')
      g.set(x + 1, y, 'A')
    } else if ((i + frame) % 3 === 1) g.set(x, y, 'z')
  })
}

function oilPool(frame: number): Sprite {
  const { size: [w, h], center: [cx, cy], rx, ry } = FORTRESS_OIL.pool
  const g = new Grid(w, h)
  oilPuddle(g, cx, cy, rx, ry, frame, true)
  for (const [ux, uy, ph] of BUBBLES) {
    const art = BUBBLE[(frame + ph) % BUBBLE.length] ?? []
    const bw = Math.max(...art.map((s) => s.length), 0)
    stamp(g, Math.round(cx + ux * rx - bw / 2), Math.round(cy + uy * ry - art.length / 2), art)
  }
  return sprite(g.rows())
}

/** A falling or flying oil drop: dark with a hot rim and an orange highlight. */
const DROP = ['.O.', 'AEz', '.z.'] as const

/**
 * The pour, one-shot: a glob falls (its shadow on the floor), stretches into a stream and hits; a crown of drops
 * flies out on the floor plane and falls back while the puddle spreads to the full pool.
 */
function oilPour(frame: number): Sprite {
  const { size: [w, h], pivot: [px, py] } = FORTRESS_OIL.pour
  const { rx: RX, ry: RY } = FORTRESS_OIL.pool
  const g = new Grid(w, h)
  // puddle radius per frame (fraction of the pool), the drop ring's radius and height
  const spread = [0, 0.15, 0.45, 0.7, 0.9, 1][frame] ?? 1
  if (spread > 0) oilPuddle(g, px, py, Math.max(2, RX * spread), Math.max(1.2, RY * spread), frame, frame >= 3)
  else fillEllipse(g, px, py, 4, 2, () => 'r')
  if (frame === 0) {
    stamp(g, px - 3, 6, ['...z...', '..zEz..', '.zEEEz.', 'zOEEEKz', 'zAEEEKz', 'zOEEEKz', '.zEEKz.', '..zzz..'])
  }
  if (frame === 1 || frame === 2) {
    // the stream: dark, a hot edge on the lit side, a glint every few rows, thicker where it lands
    const y0 = frame === 1 ? 12 : 26
    for (let y = y0; y < py; y++) {
      // a 5 px stream (7 px where it lands), wobbling a pixel side to side as it falls
      const wide = py - y < 4 ? 2 : 1
      const sway = Math.round(Math.sin((y + frame * 3) / 3)) * (py - y > 6 ? 1 : 0)
      const c = px + sway
      g.set(c - 1 - wide, y, (y + frame) % 4 === 0 ? 'O' : 'z')
      for (let x = c - wide; x <= c + wide; x++) g.set(x, y, x === c - wide && (y + frame) % 3 === 0 ? 'A' : 'E')
      g.set(c + 1 + wide, y, 'K')
    }
    // drops flung off the stream
    for (const [dx, dy] of [[-5, 8], [5, 16], [-4, 22]] as const) if (y0 + dy < py - 3) stamp(g, px + dx - 1, y0 + dy, DROP)
    if (frame === 1) stamp(g, px - 3, y0 - 5, ['..zz..', '.zEEz.', 'zOEEEz', 'zAEEEK', '.zEEK.'])
  }
  if (frame >= 2) {
    const ringR = [0, 0, 0.55, 0.95, 1.15, 1.2][frame] ?? 1
    const lift = [0, 0, 5, 7, 3, 0][frame] ?? 0
    for (let i = 0; i < 10; i++) {
      const th = (i / 10) * Math.PI * 2 + 0.3
      const x = Math.round(px + Math.cos(th) * RX * ringR)
      const y = Math.round(py + Math.sin(th) * RY * ringR - lift * (1 - (frame === 4 ? 0.5 : 0)) - (i % 3))
      if (frame === 5) {
        g.set(x, y, 'E')
        g.set(x + 1, y, i % 2 === 0 ? 'z' : 'E')
      } else stamp(g, x - 1, y - 1, DROP)
    }
  }
  return sprite(g.rows())
}

// ---------------------------------------------------------------- set

const PATCH_ART: Record<PatchKind, (kind: PatchKind, seed: number) => Sprite> = {
  planks_m: planksPatch, planks_l: planksPatch,
  moss_m: mossPatch, moss_l: mossPatch,
  broken_m: brokenPatch, broken_l: brokenPatch,
  dust_m: dustPatch, dust_l: dustPatch,
  worn_m: wornPatch, worn_l: wornPatch,
}

/**
 * Texture keys: `fortress_base_{0..13}` (9-13: worn and big-stone variants for rare clumps), `fortress_patch_{kind}`, `fortress_decal_{kind}`, `fortress_prop_{kind}`,
 * `fortress_tower`, `fortress_tower_broken`, `fortress_spikes_{down,rattle_0,rattle_1,up}`, `fortress_oil_{0..5}`
 * (loop), `fortress_oil_pour_{0..5}` (one-shot). Merged into `SPRITES`; the animations are registered in `createAnimations`.
 */
export const SPRITES_FORTRESS: Readonly<Record<string, Sprite>> = {
  ...Object.fromEntries(BASE_COURSES.map((_, n) => [`fortress_base_${n}`, baseTile(n)])),
  ...Object.fromEntries((Object.keys(FORTRESS_PATCH_SIZES) as PatchKind[]).map((k, i) => [`fortress_patch_${k}`, PATCH_ART[k](k, 0xf04 + i * 7177)])),
  ...Object.fromEntries(Object.entries(DECALS).map(([k, rows]) => [`fortress_decal_${k}`, sprite(rows)])),
  fortress_decal_rubble_s: rubble(false),
  fortress_decal_rubble_l: rubble(true),
  fortress_decal_pebbles: sprite(PEBBLES),
  fortress_decal_chain: chain(),
  fortress_prop_crate: crate(),
  fortress_prop_barrel: barrel(),
  fortress_prop_pillar: pillar(),
  fortress_prop_rack: weaponRack(),
  fortress_prop_banner: bannerPole(),
  fortress_prop_wall_h: wallH(),
  fortress_prop_wall_v: wallV(),
  fortress_tower: tower(),
  fortress_tower_damaged: tower('damaged'),
  fortress_tower_broken: towerBroken(),
  fortress_spikes_down: spikePlate('down'),
  fortress_spikes_rattle_0: spikePlate('rattle0'),
  fortress_spikes_rattle_1: spikePlate('rattle1'),
  fortress_spikes_up: spikePlate('up'),
  ...Object.fromEntries(Array.from({ length: FORTRESS_OIL.pool.frames }, (_, f) => [`fortress_oil_${f}`, oilPool(f)])),
  ...Object.fromEntries(Array.from({ length: FORTRESS_OIL.pour.frames }, (_, f) => [`fortress_oil_pour_${f}`, oilPour(f)])),
}
