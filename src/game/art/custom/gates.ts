import { createRandom } from '../../../core/rng'
import type { Palette, Sprite } from '../grid'
import { PALETTE_0X72 as C } from '../gen/0x72'
import { DUNGEON_STONE } from './dungeon'
import { Grid } from './draw'
import { FORTRESS_STONE } from './fortress'
import { HELL_STONE } from './hell'

/**
 * Stage gates (stage gate spec §1-§2): the way into the next theme, rising out of the floor where the boss fell, drawn
 * from that theme's own look. 0x72 palette, plus the fortress, dungeon and hell stone colours for the lit lip of the
 * cracks on those floors (their documented exceptions, manual 03). Each gate has `idle` frames (a 3-frame loop). The rise is made in code
 * from one picture (masked at the floor line, pushed up, shaken), so there are no rise frames; gates that lead down
 * (stairs, hole, default ladder) have a standing frame that rises alone (`_frame`) and opens into the full gate at the
 * end. Common art, per floor (the theme the gate opens in): the floor cracking (3 stages), the torn scar left after,
 * and debris chunks in that floor's colours.
 * No collider. Pivot = bottom centre. For review: not in `SPRITES` yet.
 */

const P: Palette = {
  a: C.a,
  // stone and iron greys
  S: C.S, P: C.P, t: C.t, u: C.u, s: C.s, r: C.r, p: C.p, V: C.V, J: C['#'],
  // earth, wood, hide
  h: C.h, N: C.N, M: C.M, T: C['%'], d: C['$'], n: C.n, q: C.q, W: C.W, X: C.X, L: C.L,
  // bone, cloth
  c: C.c, D: C.D, o: C.o, k: C.k, y: C.y,
  // greens (bog)
  Y: C.Y, Z: C.Z, Q: C.Q, l: C.l, m: C.m, w: C.w,
  // fire and lava
  O: C.O, A: C.A, b: C.b, f: C['5'], B: C.B, z: C.z, E: C.E, K: C.K,
  // abyss violets, light
  x: C.x, v: C.T, R: C.R, i: C.d, g: C.g,
  // bog water shine; the floors' lit lips (one step above each ground)
  U: C['7'], e: FORTRESS_STONE, j: DUNGEON_STONE, G: HELL_STONE,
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

function ellipse(g: Grid, cx: number, cy: number, rx: number, ry: number, ch: (dx: number, dy: number, d: number) => string | null): void {
  for (let y = 0; y < g.h; y++) {
    for (let x = 0; x < g.w; x++) {
      const dx = (x + 0.5 - cx) / rx
      const dy = (y + 0.5 - cy) / ry
      const d = Math.hypot(dx, dy)
      if (d >= 1) continue
      const c = ch(dx, dy, d)
      if (c) g.set(x, y, c)
    }
  }
}

function shadow(g: Grid, cx: number, cy: number, rx: number, ry: number): void {
  for (let y = 0; y < g.h; y++) {
    for (let x = 0; x < g.w; x++) {
      if (g.get(x, y) !== '.') continue
      const d = Math.hypot((x + 0.5 - cx) / rx, (y + 0.5 - cy) / ry)
      if (d < 1) g.set(x, y, d < 0.7 ? 'X' : 'W')
    }
  }
}

/** A standing post: 3 tones across its width (lit, mid, shade). */
function post(g: Grid, x0: number, y0: number, w: number, h: number, ramp: readonly [string, string, string]): void {
  for (let y = y0; y < y0 + h; y++) for (let x = x0; x < x0 + w; x++) g.set(x, y, x === x0 ? ramp[0] : x === x0 + w - 1 ? ramp[2] : ramp[1])
}

// ---------------------------------------------------------------- the gates

/**
 * Forest → swamp: two gnarled tree roots bending up out of the ground and meeting overhead in an arch, moss on their
 * backs; through it the dark of the swamp and its still water, glints drifting on the surface (idle) and a firefly.
 */
function swampGate(f: number): Grid {
  const W = 40
  const H = 44
  const g = new Grid(W, H)
  // the swamp through the arch: shadow above, still dark water below with drifting glints
  ellipse(g, 20, 28, 11, 15, (_, dy) => (dy > 0.2 ? 'w' : dy > -0.2 ? 'Z' : 'L'))
  const glints = [[[15, 34], [23, 37], [19, 40]], [[16, 34], [24, 37], [18, 40]], [[17, 34], [22, 37], [19, 39]]][f] ?? []
  for (const [x, y] of glints) {
    g.set(x, y, 'U')
    g.set(x + 1, y, 'Y')
  }
  // the roots: thick and knotted, rising from the ground on each side and bending in to meet overhead
  const root = (side: -1 | 1): void => {
    for (let i = 0; i <= 60; i++) {
      const t = i / 60
      // up from the ground, bending inward faster near the top
      const y = Math.round(41 - Math.sin(t * Math.PI * 0.5) * 33)
      const x = Math.round(20 + side * (14 - Math.pow(t, 1.6) * 13) + Math.sin(t * 9) * 0.8)
      const thick = Math.round(5 - t * 2)
      for (let k = 0; k < thick; k++) {
        const xx = x + side * (k - Math.floor(thick / 2))
        const lit = side < 0 ? k === 0 : k === thick - 1
        g.set(xx, y, lit ? 'o' : k === Math.floor(thick / 2) ? 'n' : 'q')
      }
      // moss on the root's back
      if (i % 7 === 3) g.set(x, y - 1, 'Z')
      if (i % 11 === 5) g.set(x + side, y - 1, 'Y')
    }
    // rootlets spreading at the foot
    stamp(g, side < 0 ? 2 : 33, 39, side < 0 ? ['q....', '.qq..', '...qq'] : ['....q', '..qq.', 'qq...'])
  }
  root(-1)
  root(1)
  // where they meet: a knot
  stamp(g, 17, 6, ['.onn.', 'onnqq', '.nqq.'])
  g.set(f === 1 ? 26 : 13, f === 2 ? 20 : 18, 'm')
  outline(g)
  shadow(g, 21, 42, 17, 2)
  return g
}

/**
 * Swamp → camp: an orc palisade gate swung open: two sharpened stake posts, a lintel with a hide and a skull, the two
 * stake doors standing open outward; through it the dark camp beyond, its packed brown earth coming up to the sill.
 */
function campGate(f: number): Grid {
  const W = 44
  const H = 40
  const g = new Grid(W, H)
  // the way through: shadow under the lintel, the camp's earth path toward the camera
  for (let y = 11; y <= 36; y++) {
    for (let x = 14; x <= 29; x++) {
      const path = y > 22 && Math.abs(x - 21.5) < 3 + (y - 22) * 0.45
      g.set(x, y, y < 16 ? 'L' : y < 22 ? 'X' : path ? ((x * 7 + y * 3) % 11 === 0 ? 'n' : 'd') : 'q')
    }
  }
  // the posts: thick stakes with sharpened tops, lashed
  for (const x0 of [9, 30]) {
    post(g, x0, 6, 5, 31, ['T', 'd', 'n'])
    stamp(g, x0, 2, ['..T..', '.TdN.', 'Tddnn', 'Tddnn'])
    for (const y of [14, 26]) for (let x = x0; x < x0 + 5; x++) g.set(x, y, 'N')
  }
  // lintel, a hide hung over it (flutters on idle), a skull on top
  for (let x = 9; x <= 34; x++) for (const y of [8, 9, 10]) g.set(x, y, y === 8 ? 'T' : y === 10 ? 'n' : 'd')
  const hide = [['oDDDDo', '.oDDo.', '..oo..'], ['oDDDDo', '.oDDDo', '...oo.'], ['oDDDDo', 'oDDDo.', '.oo...']][f] ?? []
  stamp(g, 19, 11, hide)
  g.set(21, 12, 'k')
  g.set(22, 12, 'k')
  // a horned skull over the lintel, crossed bones lashed to the left post
  stamp(g, 18, 2, ['c......c', 'Dc....cD', '.ocDDo..', '..DKKD..', '...oo...'])
  stamp(g, 8, 17, ['c...c', '.D.D.', '..o..', '.D.D.', 'c...c'])
  // the doors: stake panels standing open outward, seen edge-on and darker (in their own shade)
  for (const [x0, lean] of [[3, 1], [36, -1]] as const) {
    for (let k = 0; k < 3; k++) {
      const x = x0 + k * 2 * (lean > 0 ? 1 : -1) + (lean > 0 ? 0 : 1)
      for (let y = 11 + k; y <= 35 - k; y++) {
        g.set(x, y, k === 0 ? 'n' : 'W')
        g.set(x + 1, y, 'W')
      }
      g.set(x, 10 + k, 'n')
    }
  }
  outline(g)
  shadow(g, 22, 38, 20, 2)
  return g
}

/** Camp → fortress: a stone gateway, its portcullis raised (spiked bars at the top of the passage), torches each side. */
function fortressGate(f: number): Grid {
  const W = 44
  const H = 44
  const g = new Grid(W, H)
  // the dark passage, the fortress floor showing at its foot
  for (let y = 12; y <= 39; y++) for (let x = 13; x <= 30; x++) g.set(x, y, y > 33 ? 't' : y > 30 ? 'u' : 'V')
  // pillars of dressed stone
  for (const x0 of [5, 31]) {
    post(g, x0, 8, 8, 32, ['P', 't', 's'])
    for (let y = 12; y < 40; y += 6) for (let x = x0; x < x0 + 8; x++) g.set(x, y, 'r')
  }
  // arch: voussoirs round the top of the passage, keystone lit
  for (let x = 9; x <= 34; x++) {
    const dx = (x + 0.5 - 22) / 13
    const top = Math.round(4 + (1 - Math.sqrt(Math.max(0, 1 - dx * dx))) * 6)
    for (let y = top; y <= top + 5; y++) g.set(x, y, y === top ? 'S' : (x - 9) % 4 === 0 ? 'r' : y > top + 3 ? 's' : 'P')
  }
  stamp(g, 20, 3, ['SPPt', 'PPts', 'Ptts'])
  // portcullis raised: a row of iron bars with spikes hanging just under the arch
  for (let x = 14; x <= 29; x += 3) for (let y = 11; y <= 15; y++) g.set(x, y, y === 15 ? 'P' : 'J')
  for (let x = 13; x <= 30; x++) g.set(x, 12, 'J')
  // torches on the pillars (idle: the flames flicker)
  for (const tx of [8, 34]) {
    stamp(g, tx, 19, ['p', 'd', 'd'])
    const flame = [['.b.', 'bfb', 'OAO'], ['b..', 'bfb', 'OAO'], ['..b', 'bfb', 'OAO']][(f + (tx > 20 ? 1 : 0)) % 3] ?? []
    stamp(g, tx - 1, 16, flame)
  }
  outline(g)
  shadow(g, 22, 42, 20, 2)
  return g
}

/**
 * Fortress → dungeon: a low crypt arch of old dungeon stone (pillars, voussoirs, a skull on the keystone) standing over
 * stairs that go down into the dark (after 0x72 `floor_stairs`). `open` false: the arch alone, the floor under it intact.
 */
function stairsGate(f: number, open = true): Grid {
  const W = 36
  const H = 40
  const g = new Grid(W, H)
  if (open) {
    // the stairs, receding under the arch: each tread lit, each riser dark, darker the deeper
    const tread = ['o', 'n', 'q', 'W', 'X']
    for (let i = 0; i < 5; i++) {
      const y0 = 34 - i * 4
      for (let x = 10; x <= 25; x++) {
        g.set(x, y0, tread[i] ?? 'X')
        g.set(x, y0 + 1, tread[i] ?? 'X')
        g.set(x, y0 + 2, 'E')
        g.set(x, y0 + 3, 'E')
      }
    }
    for (let y = 12; y <= 17; y++) for (let x = 10; x <= 25; x++) g.set(x, y, 'K')
    // dust motes drifting up out of the dark (idle)
    const motes = [[[14, 30], [21, 24], [17, 18]], [[15, 28], [20, 22], [18, 16]], [[14, 26], [21, 20], [17, 14]]][f] ?? []
    for (const [x, y] of motes) g.set(x, y, 'D')
  }
  // pillars of old dungeon stone, courses lit on the left
  for (const x0 of [4, 26]) {
    post(g, x0, 10, 6, 28, ['o', 'n', 'q'])
    for (let y = 14; y < 38; y += 5) for (let x = x0; x < x0 + 6; x++) g.set(x, y, 'q')
  }
  // the arch
  for (let x = 4; x <= 31; x++) {
    const dx = (x + 0.5 - 18) / 14
    const top = Math.round(3 + (1 - Math.sqrt(Math.max(0, 1 - dx * dx))) * 6)
    for (let y = top; y <= top + 6; y++) g.set(x, y, y === top ? 'D' : (x - 4) % 5 === 0 ? 'q' : y > top + 4 ? 'n' : 'o')
  }
  stamp(g, 16, 3, ['cDDo', 'DKKD', '.oo.'])
  outline(g)
  shadow(g, 18, 38.5, 16, 1.6)
  return g
}

/**
 * Dungeon → hell: the floor split open into a hole glowing with lava deep inside (after 0x72 `hole`), ringed by jagged
 * rocks thrust up round it — tall at the back, low in front so the glow shows. `open` false: the rock ring alone.
 */
function holeGate(f: number, open = true): Grid {
  const W = 44
  const H = 36
  const g = new Grid(W, H)
  const cx = 22
  const cy = 26
  if (open) {
    ellipse(g, cx, cy, 14, 7, (_, dy, d) => {
      if (d > 0.84) return 'E'
      if (dy < -0.3) return 'K'
      const glow = [0.35, 0.5, 0.42][f] ?? 0.4
      return d < glow ? 'b' : d < glow + 0.18 ? 'O' : d < glow + 0.32 ? 'A' : 'z'
    })
  }
  // the rock ring: shards standing round the hole, back ones tall, front ones low; lit left faces, glow-lit inner edges
  const shards: readonly (readonly [number, number, number, number])[] = [
    [5, 26, 5, 14], [10, 21, 5, 18], [17, 19, 5, 16], [24, 19, 5, 19], [31, 21, 5, 15], [36, 26, 4, 12],
    [8, 33, 5, 6], [20, 34, 6, 4], [31, 33, 5, 6],
  ]
  for (const [x0, base, w, hgt] of shards) {
    for (let y = base - hgt; y <= base; y++) {
      const t = (y - (base - hgt)) / hgt
      const lean = Math.round((1 - t) * (x0 < cx ? 1 : -1))
      for (let x = x0; x < x0 + w; x++) {
        if (y < base - hgt + 2 && (x === x0 || x === x0 + w - 1)) continue
        const inner = open && (x0 < cx ? x === x0 + w - 1 : x === x0) && y > base - hgt + 2
        g.set(x + lean, y, inner && (y + f) % 3 === 0 ? 'A' : x === x0 ? 'u' : x === x0 + w - 1 ? 'p' : 's')
      }
    }
  }
  outline(g)
  return g
}

/**
 * Hell → abyss: a violet tear in the air, ragged at its edges, black-indigo inside, with shards of obsidian torn loose
 * floating round it (each with its shadow on the ground); sparks drift along the tear (idle) and the shards bob.
 */
function abyssGate(f: number): Grid {
  const W = 38
  const H = 46
  const g = new Grid(W, H)
  // the shadows of the floating shards and of the tear on the ground
  for (const [x, w] of [[6, 4], [27, 5], [15, 9]] as const) for (let k = 0; k < w; k++) g.set(x + k, 43, k === 0 || k === w - 1 ? 'W' : 'X')
  for (let y = 4; y <= 40; y++) {
    const t = (y - 4) / 36
    const half = Math.round(Math.sin(t * Math.PI) * 10 + Math.sin(y * 0.9 + f * 1.7) * 1.2)
    const cx = 19 + Math.round(Math.sin(y * 0.25) * 2)
    for (let x = cx - half; x <= cx + half; x++) {
      const d = Math.abs(x - cx) / Math.max(1, half)
      g.set(x, y, d > 0.85 ? 'x' : d > 0.65 ? 'v' : d > 0.3 ? 'R' : 'E')
    }
  }
  // obsidian shards: black glass, a violet-lit facet, a pale glint; bobbing a pixel on idle
  const shards: readonly (readonly [number, number, readonly string[]])[] = [
    [3, 22, ['.v.', 'vER', 'ERR', 'ER.', '.R.']],
    [29, 14, ['..v.', '.vER', 'vERR', 'ERR.', '.R..']],
    [5, 6, ['.v', 'vE', 'ER']],
    [30, 32, ['.v.', 'vER', '.R.']],
    [12, 38, ['vEER', '.ER.']],
  ]
  shards.forEach(([x, y, rows], i) => {
    const bob = (f + i) % 3 === 0 ? -1 : 0
    stamp(g, x, y + bob, rows)
    g.set(x + 1, y + bob, 'i')
  })
  const sparks = [[[12, 12], [25, 22], [16, 32], [21, 8]], [[13, 15], [24, 25], [17, 35], [20, 11]], [[11, 18], [26, 20], [15, 29], [22, 6]]][f] ?? []
  for (const [x, y] of sparks) g.set(x, y, 'i')
  return g
}

/**
 * Abyss (the last theme): a round stone dais (lit top, carved front, glowing runes) with a broad pillar of light rising
 * from it, a bright ring where it meets the stone, sparks drifting up (idle).
 */
function lightGate(f: number): Grid {
  const W = 36
  const H = 48
  const g = new Grid(W, H)
  // dais: front face, then the top face over it
  for (let y = 38; y <= 43; y++) for (let x = 3; x <= 32; x++) {
    const dx = (x + 0.5 - 18) / 15
    if (Math.abs(dx) > 1 - (y - 38) * 0.0) continue
    g.set(x, y, x < 8 ? 't' : x > 28 ? 'p' : (x + y) % 6 === 0 && y === 40 ? 'i' : 's')
  }
  ellipse(g, 18, 38, 15, 4.5, (dx, dy) => (dy < -0.5 || dx < -0.8 ? 'S' : 'P'))
  // runes round the top glowing
  for (const x of [7, 12, 24, 29]) g.set(x, 38, 'i')
  // the beam
  for (let y = 1; y <= 38; y++) {
    const half = 6 + Math.round(Math.sin(y * 0.45 + f * 2) * 0.7)
    for (let x = 18 - half; x <= 17 + half; x++) {
      const d = Math.abs(x + 0.5 - 18) / half
      if (y < 4 && d > 0.6) continue
      g.set(x, y, d < 0.35 ? 'c' : d < 0.7 ? 'i' : 'g')
    }
  }
  ellipse(g, 18, 38, 8, 2.2, (_, __, d) => (d < 0.6 ? 'c' : 'f'))
  const sparks = [[[6, 28], [29, 20], [9, 12]], [[6, 24], [29, 16], [9, 8]], [[6, 20], [29, 12], [9, 4]]][f] ?? []
  for (const [x, y] of sparks) g.set(x, y, 'f')
  outline(g)
  shadow(g, 18, 45, 17, 2)
  return g
}

/**
 * Default (a theme without its own gate yet): a ladder going down a hole (after 0x72 `floor_ladder`) under a timber
 * head frame — two posts and a beam with a rope. `open` false: the head frame alone.
 */
function defaultGate(f: number, open = true): Grid {
  const W = 30
  const H = 38
  const g = new Grid(W, H)
  if (open) {
    ellipse(g, 15, 30, 10, 6, (_, dy, d) => (d > 0.8 ? (dy < 0 ? 'E' : 's') : 'E'))
    for (let y = 25; y <= 35; y++) {
      g.set(12, y, 'T')
      g.set(18, y, 'd')
      if (y % 3 === 0) for (let x = 13; x <= 17; x++) g.set(x, y, 'M')
    }
    // a glint travelling down the rails (idle)
    g.set(12, 26 + f * 3, 'h')
  }
  for (const x0 of [3, 24]) post(g, x0, 6, 3, 30, ['T', 'd', 'n'])
  for (let x = 2; x <= 27; x++) for (const y of [4, 5, 6]) g.set(x, y, y === 4 ? 'T' : y === 6 ? 'n' : 'd')
  for (let y = 7; y <= (open ? 24 : 14); y++) g.set(15, y, 'N')
  outline(g)
  shadow(g, 15, 36.5, 14, 1.5)
  return g
}

// ---------------------------------------------------------------- common: the floor cracking, the scar, debris

/** Per floor: the crack's lit lip (the ground one step lighter) and dark line. */
const FLOOR_LIPS: Readonly<Record<string, readonly [lip: string, dark: string]>> = {
  forest: ['Y', 'X'], swamp: ['Z', 'X'], camp: ['n', 'L'], fortress: ['e', 'X'], dungeon: ['j', 'X'], hell: ['G', 'E'], abyss: ['G', 'E'],
}
/** Crack and scar art size; the centre (the gate's pivot) is at its middle. */
const CRACK_W = 56
const CRACK_H = 28

/** Draws a crack pixel as a depression: the dark line, its lit lip on the near (lower) side. */
function crackAt(g: Grid, x: number, y: number, lip: string, dark: string): void {
  g.set(x, y, dark)
  if (g.get(x, y + 1) === '.' || g.get(x, y + 1) === lip) g.set(x, y + 1, lip)
}

/**
 * The floor cracking (spec §1.3, 3 stages growing out from the middle): seven seeded arms, each grown to 35 / 65 /
 * 100 % of its length, drawn as depressions (dark line, lit lip outside), widening near the middle in the last stage.
 */
function riseCrack(theme: string, stage: number, grid?: Grid): Grid {
  const [lip, dark] = FLOOR_LIPS[theme] ?? ['G', 'E']
  const g = grid ?? new Grid(CRACK_W, CRACK_H)
  const r = createRandom(0xc7a)
  const grow = [0.35, 0.65, 1][stage] ?? 1
  for (let i = 0; i < 7; i++) {
    let a = (i / 7) * Math.PI * 2 + r() * 0.5
    let x = CRACK_W / 2
    let y = CRACK_H / 2
    const len = (12 + r() * 10) * grow
    for (let k = 0; k < len; k++) {
      a += (r() - 0.5) * 0.6
      x += Math.cos(a)
      y += Math.sin(a) * 0.5
      crackAt(g, Math.round(x), Math.round(y), lip, dark)
      if (stage === 2 && k < 4) crackAt(g, Math.round(x) + 1, Math.round(y), lip, 'E')
    }
  }
  return g
}

/**
 * The torn ground left round the gate's foot: the grown cracks, a broken rim round the foot (its near arc a dark line
 * with the lit lip outside, the far arc a dark line), and clods of the floor lying on it.
 */
function riseScar(theme: string): Grid {
  const [lip, dark] = FLOOR_LIPS[theme] ?? ['G', 'E']
  const g = riseCrack(theme, 2)
  const cx = CRACK_W / 2
  const cy = CRACK_H / 2
  for (let i = 0; i < 90; i++) {
    const a = (i / 90) * Math.PI * 2
    if (Math.sin(a * 5) > 0.75) continue // breaks in the rim
    const x = Math.round(cx + Math.cos(a) * 15)
    const y = Math.round(cy + 1 + Math.sin(a) * 6)
    crackAt(g, x, y, lip, dark)
  }
  const ramp = DEBRIS_RAMPS[theme] ?? DEBRIS_RAMPS.dungeon ?? ['o', 'n', 'q', 'D']
  for (const [x, y] of [[8, 20], [45, 18], [14, 6], [42, 7], [30, 24]] as const) stamp(g, x, y, [`${ramp[0]}${ramp[1]}`, `${ramp[1]}${ramp[2]}`])
  return g
}

/** Debris chunks thrown up by the rising gate, in each floor's colours: lit, mid, shade (and a top accent). */
const DEBRIS_RAMPS: Readonly<Record<string, readonly [string, string, string, string]>> = {
  forest: ['n', 'q', 'X', 'Y'],
  swamp: ['Y', 'Z', 'X', 'Q'],
  camp: ['T', 'd', 'q', 'T'],
  fortress: ['P', 't', 's', 'S'],
  dungeon: ['o', 'n', 'q', 'D'],
  hell: ['u', 'r', 'V', 'u'],
  abyss: ['v', 'x', 'R', 'v'],
}
const DEBRIS_SHAPES: readonly (readonly string[])[] = [
  ['.44.', '4112', '1122', '.23.'],
  ['41.', '122', '.2.'],
  ['.411', '41122', '.1223', '..33.'],
]

function debris(theme: string, kind: number): Grid {
  const ramp = DEBRIS_RAMPS[theme] ?? DEBRIS_RAMPS.dungeon ?? ['o', 'n', 'q', 'D']
  const rows = DEBRIS_SHAPES[kind] ?? DEBRIS_SHAPES[0] ?? []
  const g = new Grid((rows[0]?.length ?? 4) + 2, rows.length + 2)
  stamp(g, 1, 1, rows.map((row) => [...row].map((c) => (c === '1' ? ramp[1] : c === '2' ? ramp[2] : c === '3' ? 'X' : c === '4' ? ramp[0] : '.')).join('')))
  outline(g)
  return g
}

/** Gates by kind (the `GateKind` of `src/battle/gate.ts`): size, pivot (bottom centre), and whether a standing frame rises alone. */
export const GATES = {
  vines: { size: [40, 44], pivot: [20, 42], frameOnly: false },
  palisade: { size: [44, 40], pivot: [22, 38], frameOnly: false },
  portcullis: { size: [44, 44], pivot: [22, 42], frameOnly: false },
  stairs: { size: [36, 40], pivot: [18, 38], frameOnly: true },
  hole: { size: [44, 36], pivot: [22, 34], frameOnly: true },
  rift: { size: [38, 46], pivot: [19, 43], frameOnly: false },
  light: { size: [36, 48], pivot: [18, 44], frameOnly: false },
  default: { size: [30, 38], pivot: [15, 36], frameOnly: true },
} as const
export const GATE_IDLE_FPS = 6
/**
 * Common rise art, per floor theme (the stage the gate opens in): `gate_crack_{theme}_{0..2}` and `gate_scar_{theme}`
 * (centred on the pivot), `gate_debris_{theme}_{0..2}`.
 */
export const GATE_RISE_ART = { crack: { size: [CRACK_W, CRACK_H], stages: 3 }, scar: { size: [CRACK_W, CRACK_H] }, themes: Object.keys(DEBRIS_RAMPS), debrisKinds: 3 } as const

const GATE_ART: Record<keyof typeof GATES, (f: number, open?: boolean) => Grid> = {
  vines: swampGate, palisade: campGate, portcullis: fortressGate, stairs: stairsGate, hole: holeGate, rift: abyssGate, light: lightGate, default: defaultGate,
}

/**
 * Keys: `gate_{kind}_idle_{0..2}`, `gate_{kind}_frame` (gates that lead down: the standing frame without the opening),
 * `gate_crack_{theme}_{0..2}`, `gate_scar_{theme}`, `gate_debris_{theme}_{0..2}`.
 */
export const SPRITES_GATES: Readonly<Record<string, Sprite>> = {
  ...Object.fromEntries(
    (Object.keys(GATES) as (keyof typeof GATES)[]).flatMap((id) => {
      const art = GATE_ART[id]
      const idle = [0, 1, 2].map((f) => [`gate_${id}_idle_${f}`, sprite(art(f).rows())] as const)
      return GATES[id].frameOnly ? [...idle, [`gate_${id}_frame`, sprite(art(0, false).rows())] as const] : idle
    }),
  ),
  ...Object.fromEntries(Object.keys(DEBRIS_RAMPS).flatMap((t) => [0, 1, 2].map((k) => [`gate_crack_${t}_${k}`, sprite(riseCrack(t, k).rows())] as const))),
  ...Object.fromEntries(Object.keys(DEBRIS_RAMPS).map((t) => [`gate_scar_${t}`, sprite(riseScar(t).rows())] as const)),
  ...Object.fromEntries(Object.keys(DEBRIS_RAMPS).flatMap((t) => [0, 1, 2].map((k) => [`gate_debris_${t}_${k}`, sprite(debris(t, k).rows())] as const))),
}
