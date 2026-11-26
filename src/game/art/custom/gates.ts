import { createRandom } from '../../../core/rng'
import type { Palette, Sprite } from '../grid'
import { PALETTE_0X72 as C } from '../gen/0x72'
import { Grid } from './draw'

/**
 * Stage gates (stage gate spec §2): the way into the next theme, opened where the boss fell, drawn from that theme's
 * own look. 0x72 palette only. Each gate has `idle` frames (a 3-frame loop: light, leaves, flames, sparks) and
 * `appear` frames (3, played once: the gate rises out of the ground or opens out of a crack). No collider: the player
 * walks into it. Pivot = bottom centre (standing gates) or the opening's centre (gates in the floor), see `GATES`.
 * For review: not in `SPRITES` yet.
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

/** Fortress → dungeon: stairs going down into the dark, in a stone frame set in the floor (after 0x72 `floor_stairs`). */
function dungeonGate(f: number): Grid {
  const W = 36
  const H = 30
  const g = new Grid(W, H)
  // frame: lit top and left, shaded right and bottom
  for (let y = 2; y <= 27; y++) for (let x = 2; x <= 33; x++) g.set(x, y, y < 5 || x < 5 ? (y === 2 || x === 2 ? 'o' : 'n') : y > 24 || x > 30 ? 'q' : '.')
  // steps going down: each step's tread lit, its riser dark, darker the deeper
  const tread = ['n', 'q', 'W', 'X', 'L']
  for (let i = 0; i < 5; i++) {
    const y0 = 5 + i * 4
    for (let x = 5; x <= 30; x++) {
      g.set(x, y0, tread[i] ?? 'L')
      g.set(x, y0 + 1, tread[i] ?? 'L')
      g.set(x, y0 + 2, 'E')
      g.set(x, y0 + 3, 'E')
    }
    for (let x = 5; x <= 30; x += 6) g.set(x + i, y0, 'X')
  }
  // dust motes drifting up out of the dark (idle)
  const motes = [[[12, 20], [22, 15], [17, 10]], [[13, 18], [21, 13], [18, 8]], [[12, 16], [22, 11], [17, 6]]][f] ?? []
  for (const [x, y] of motes) g.set(x, y, 'o')
  outline(g)
  return g
}

/** Dungeon → hell: the floor split open into a ragged hole (after 0x72 `hole`), lava glowing deep inside, cracks running out. */
function hellGate(f: number): Grid {
  const W = 40
  const H = 26
  const g = new Grid(W, H)
  const r = createRandom(0x8e11)
  // cracks radiating out over the floor, lit orange at their roots
  for (const [a, len] of [[0.2, 9], [2.6, 8], [3.6, 7], [5.6, 9], [1.4, 5]] as const) {
    let x = 20
    let y = 13
    for (let k = 0; k < len + 10; k++) {
      x += Math.cos(a + (r() - 0.5) * 0.6)
      y += Math.sin(a + (r() - 0.5) * 0.6) * 0.55
      const px = Math.round(x)
      const py = Math.round(y)
      if (Math.hypot((px - 20) / 11, (py - 13) / 6) < 1) continue
      g.set(px, py, k < 13 && (k + f) % 4 === 0 ? 'A' : 'E')
    }
  }
  // the hole: far wall in shadow, the glow pulsing deep inside, near edge dark then lit lip
  ellipse(g, 20, 13, 13, 7.5, (_, dy, d) => {
    if (d > 0.88) return dy > 0 ? 'q' : 'E'
    if (d > 0.76) return 'E'
    if (dy < -0.35) return 'K'
    const glow = [0.35, 0.5, 0.42][f] ?? 0.4
    return d < glow ? 'b' : d < glow + 0.18 ? 'O' : d < glow + 0.32 ? 'A' : 'z'
  })
  for (const [x, y] of [[11, 9], [27, 8], [15, 17], [29, 15]] as const) g.set(x, y, 'X')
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

/** Default (a theme without its own gate yet): a ladder going down a hole in the floor (after 0x72 `floor_ladder`). */
function ladderGate(f: number): Grid {
  const W = 24
  const H = 24
  const g = new Grid(W, H)
  ellipse(g, 12, 12, 11, 10, (_, dy, d) => (d > 0.85 ? (dy < 0 ? 'u' : 's') : d > 0.72 ? 'p' : 'E'))
  for (let y = 4; y <= 19; y++) {
    g.set(8, y, 'T')
    g.set(15, y, 'd')
    if (y % 3 === 0) for (let x = 9; x <= 14; x++) g.set(x, y, y > 15 ? 'q' : 'M')
  }
  // a glint travelling down the rails (idle)
  g.set(8, 6 + f * 4, 'h')
  outline(g)
  return g
}

// ---------------------------------------------------------------- appear frames

/**
 * The gate appearing (3 frames, once): standing gates rise out of the ground (only the lower rows shown, dust at the
 * foot); gates in the floor open out from their centre (an ellipse that grows).
 */
function appear(full: Grid, style: 'rise' | 'open', frame: number): Grid {
  const g = new Grid(full.w, full.h)
  const k = [0.3, 0.6, 0.85][frame] ?? 1
  for (let y = 0; y < full.h; y++) {
    for (let x = 0; x < full.w; x++) {
      const ch = full.get(x, y)
      if (ch === '.') continue
      const show =
        style === 'rise' ? y >= full.h * (1 - k) : Math.hypot((x + 0.5 - full.w / 2) / (full.w / 2), (y + 0.5 - full.h / 2) / (full.h / 2)) < k
      if (show) g.set(x, y, ch)
    }
  }
  // dust and chips thrown up round the base
  const r = createRandom(0xa99 + frame)
  for (let i = 0; i < 10 - frame * 3; i++) {
    const x = Math.round(full.w / 2 + (r() - 0.5) * full.w * 0.9)
    const y = Math.round(full.h - 2 - r() * (style === 'rise' ? 6 : full.h * 0.6))
    if (g.get(x, y) === '.') g.set(x, y, r() < 0.5 ? 'o' : 'n')
  }
  return g
}

/**
 * Gates by the theme they lead into, with how they appear and their pivot (relative to the sprite's top-left).
 * Keys: `gate_{id}_idle_{0..2}`, `gate_{id}_appear_{0..2}`.
 */
export const GATES = {
  swamp: { size: [40, 44], pivot: [20, 42], appear: 'rise' },
  camp: { size: [44, 40], pivot: [22, 38], appear: 'rise' },
  fortress: { size: [44, 44], pivot: [22, 42], appear: 'rise' },
  dungeon: { size: [36, 30], pivot: [18, 15], appear: 'open' },
  hell: { size: [40, 26], pivot: [20, 13], appear: 'open' },
  abyss: { size: [32, 44], pivot: [16, 42], appear: 'rise' },
  light: { size: [28, 48], pivot: [14, 44], appear: 'rise' },
  ladder: { size: [24, 24], pivot: [12, 12], appear: 'open' },
} as const
export const GATE_IDLE_FPS = 6
export const GATE_APPEAR_FPS = 5

const GATE_ART: Record<keyof typeof GATES, (f: number) => Grid> = {
  swamp: swampGate, camp: campGate, fortress: fortressGate, dungeon: dungeonGate, hell: hellGate, abyss: abyssGate, light: lightGate, ladder: ladderGate,
}

export const SPRITES_GATES: Readonly<Record<string, Sprite>> = Object.fromEntries(
  (Object.keys(GATES) as (keyof typeof GATES)[]).flatMap((id) => {
    const art = GATE_ART[id]
    const idle = [0, 1, 2].map((f) => [`gate_${id}_idle_${f}`, sprite(art(f).rows())] as const)
    const appearing = [0, 1, 2].map((f) => [`gate_${id}_appear_${f}`, sprite(appear(art(0), GATES[id].appear, f).rows())] as const)
    return [...idle, ...appearing]
  }),
)
