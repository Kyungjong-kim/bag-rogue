import { createRandom } from '../../../core/rng'
import type { Palette, Sprite } from '../grid'
import { PALETTE_0X72 as C } from '../gen/0x72'
import { Grid } from './draw'

/**
 * Stage gates (stage gate spec §1-§2): the way into the next theme, rising out of the floor where the boss fell, drawn
 * from that theme's own look. 0x72 palette only. Each gate has `idle` frames (a 3-frame loop). The rise is made in code
 * from one picture (masked at the floor line, pushed up, shaken), so there are no rise frames; gates that lead down
 * (stairs, hole, default ladder) have a standing frame that rises alone (`_frame`) and opens into the full gate at the
 * end. Common art: the floor cracking (2 frames), the torn scar left after, and debris chunks in each floor's colours.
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

/** Forest → swamp: an arch of two twisted vine trunks, leaves and hanging moss; murky bog green and a muddy slope inside. */
function swampGate(f: number): Grid {
  const W = 40
  const H = 44
  const g = new Grid(W, H)
  // inside the arch: the bog seen through it, darker down the slope
  ellipse(g, 20, 30, 12, 16, (_, dy) => (dy > 0.45 ? 'w' : dy > 0.05 ? 'Z' : dy > -0.4 ? 'Q' : 'Z'))
  for (let y = 33; y <= 40; y++) for (let x = 12; x <= 28; x++) if ((x + y) % 3 === 0 && g.get(x, y) !== '.') g.set(x, y, 'X')
  // the trunks: twisting up and bending over into the arch
  for (let y = 6; y <= 41; y++) {
    const t = (41 - y) / 35
    const lx = Math.round(6 + Math.sin(y * 0.45) * 1.2 + t * t * 6)
    const rx = Math.round(33 - Math.sin(y * 0.45 + 1) * 1.2 - t * t * 6)
    for (let k = 0; k < 4; k++) {
      g.set(lx + k, y, k === 0 ? 'T' : k === 3 ? 'n' : 'd')
      g.set(rx - k, y, k === 0 ? 'n' : k === 3 ? 'T' : 'd')
    }
  }
  // the crown: leaves along the top of the arch, hanging moss strands
  for (let x = 6; x <= 34; x++) {
    const top = 4 + Math.round(Math.abs(x - 20) * 0.18 + Math.sin(x * 1.3) * 1.2)
    for (let y = top; y <= top + 4; y++) g.set(x, y, y === top ? 'm' : (x + y) % 4 === 0 ? 'Z' : y < top + 3 ? 'l' : 'Y')
  }
  for (const [x, len] of [[13, 8], [18, 5], [24, 9], [28, 6]] as const) for (let y = 9; y < 9 + len; y++) g.set(x + (y % 3 === 0 ? 1 : 0), y, y === 8 + len ? 'Y' : 'Z')
  outline(g)
  shadow(g, 21, 42, 16, 2)
  // idle: fireflies drifting in the arch's mouth
  const flies = [[[15, 22], [24, 18], [20, 28]], [[16, 20], [25, 21], [19, 26]], [[14, 23], [23, 17], [21, 29]]][f] ?? []
  for (const [x, y] of flies) g.set(x, y, 'm')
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
  stamp(g, 20, 4, ['cDDo', 'DKKD', '.oo.'])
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

/** Hell → abyss: a tear in the air, violet at its ragged edges, black-indigo inside, pale sparks along it. */
function abyssGate(f: number): Grid {
  const W = 32
  const H = 44
  const g = new Grid(W, H)
  for (let y = 2; y <= 40; y++) {
    const t = (y - 2) / 38
    const half = Math.round(Math.sin(t * Math.PI) * 9 + Math.sin(y * 0.9 + f * 1.7) * 1.2)
    const cx = 16 + Math.round(Math.sin(y * 0.25) * 2)
    for (let x = cx - half; x <= cx + half; x++) {
      const d = Math.abs(x - cx) / Math.max(1, half)
      g.set(x, y, d > 0.85 ? 'x' : d > 0.65 ? 'v' : d > 0.3 ? 'R' : 'E')
    }
  }
  const sparks = [[[10, 12], [22, 20], [14, 30], [19, 8]], [[11, 14], [21, 23], [15, 33], [18, 10]], [[9, 16], [23, 18], [13, 27], [20, 6]]][f] ?? []
  for (const [x, y] of sparks) g.set(x, y, 'i')
  // a faint violet ring on the ground under it
  ellipse(g, 16, 41, 11, 2.5, (_, __, d) => (g.get(16, 41) === '.' && d > 0.6 ? 'x' : null))
  return g
}

/** Abyss (the last theme): a pillar of light rising from a bright ring on the ground, sparks drifting up. */
function lightGate(f: number): Grid {
  const W = 28
  const H = 48
  const g = new Grid(W, H)
  ellipse(g, 14, 43, 12, 3.5, (_, __, d) => (d > 0.75 ? 'f' : d > 0.45 ? 'b' : 'c'))
  for (let y = 2; y <= 43; y++) {
    const half = 4 + Math.round(Math.sin(y * 0.5 + f * 2) * 0.6)
    for (let x = 14 - half; x <= 13 + half; x++) {
      const d = Math.abs(x + 0.5 - 14) / half
      if (y < 6 && d > 0.6) continue
      g.set(x, y, d < 0.4 ? 'c' : d < 0.75 ? 'i' : 'g')
    }
  }
  const sparks = [[[6, 30], [21, 22], [8, 14]], [[6, 26], [21, 18], [8, 10]], [[6, 22], [21, 14], [8, 6]]][f] ?? []
  for (const [x, y] of sparks) g.set(x, y, 'f')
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

/** The floor cracking where the gate will rise (2 frames: a small star, then wide cracks). Floor class, dark lines. */
function riseCrack(frame: number): Grid {
  const g = new Grid(48, 24)
  const r = createRandom(0xc7a)
  const arms = frame === 0 ? 5 : 8
  for (let i = 0; i < arms; i++) {
    let a = (i / arms) * Math.PI * 2 + r() * 0.5
    let x = 24
    let y = 12
    const len = frame === 0 ? 7 + r() * 4 : 14 + r() * 8
    for (let k = 0; k < len; k++) {
      a += (r() - 0.5) * 0.5
      x += Math.cos(a)
      y += Math.sin(a) * 0.5
      g.set(Math.round(x), Math.round(y), k < len * 0.4 ? 'E' : 'K')
      if (frame === 1 && k < len * 0.3) g.set(Math.round(x), Math.round(y) + 1, 'E')
    }
  }
  return g
}

/** The torn ground left round the gate's foot: a ragged dark ring, upturned clods on its rim, cracks running out. */
function riseScar(): Grid {
  const g = new Grid(48, 24)
  const r = createRandom(0x5ca)
  ellipse(g, 24, 13, 20, 9, (_, __, d) => (d > 0.78 ? (r() < 0.7 ? 'E' : null) : d > 0.62 && r() < 0.4 ? 'K' : null))
  for (let i = 0; i < 8; i++) {
    const a = r() * Math.PI * 2
    let x = 24 + Math.cos(a) * 20
    let y = 13 + Math.sin(a) * 9
    for (let k = 0; k < 4; k++) {
      x += Math.cos(a)
      y += Math.sin(a) * 0.5
      g.set(Math.round(x), Math.round(y), 'K')
    }
  }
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
  rift: { size: [32, 44], pivot: [16, 42], frameOnly: false },
  light: { size: [28, 48], pivot: [14, 44], frameOnly: false },
  default: { size: [30, 38], pivot: [15, 36], frameOnly: true },
} as const
export const GATE_IDLE_FPS = 6
/** Common rise art: `gate_crack_{0,1}` and `gate_scar` (48×24, centred on the pivot), `gate_debris_{theme}_{0..2}`. */
export const GATE_RISE_ART = { crack: { size: [48, 24] }, scar: { size: [48, 24] }, debrisThemes: Object.keys(DEBRIS_RAMPS), debrisKinds: 3 } as const

const GATE_ART: Record<keyof typeof GATES, (f: number, open?: boolean) => Grid> = {
  vines: swampGate, palisade: campGate, portcullis: fortressGate, stairs: stairsGate, hole: holeGate, rift: abyssGate, light: lightGate, default: defaultGate,
}

/**
 * Keys: `gate_{kind}_idle_{0..2}`, `gate_{kind}_frame` (gates that lead down: the standing frame without the opening),
 * `gate_crack_{0,1}`, `gate_scar`, `gate_debris_{theme}_{0..2}`.
 */
export const SPRITES_GATES: Readonly<Record<string, Sprite>> = {
  ...Object.fromEntries(
    (Object.keys(GATES) as (keyof typeof GATES)[]).flatMap((id) => {
      const art = GATE_ART[id]
      const idle = [0, 1, 2].map((f) => [`gate_${id}_idle_${f}`, sprite(art(f).rows())] as const)
      return GATES[id].frameOnly ? [...idle, [`gate_${id}_frame`, sprite(art(0, false).rows())] as const] : idle
    }),
  ),
  gate_crack_0: sprite(riseCrack(0).rows()),
  gate_crack_1: sprite(riseCrack(1).rows()),
  gate_scar: sprite(riseScar().rows()),
  ...Object.fromEntries(Object.keys(DEBRIS_RAMPS).flatMap((t) => [0, 1, 2].map((k) => [`gate_debris_${t}_${k}`, sprite(debris(t, k).rows())] as const))),
}
