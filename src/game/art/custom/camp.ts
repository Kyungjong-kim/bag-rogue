import { createRandom } from '../../../core/rng'
import type { Palette, Sprite } from '../grid'
import { PALETTE_0X72 as C } from '../gen/0x72'
import { Grid, at, blobMask, int, n4, valueNoise, type Mask } from './draw'

/**
 * 캠프 (camp) floor and gimmick assets, by layer (camp spec §5), 0x72 palette plus two ground colours (CAMP_GROUND,
 * CAMP_DAMP). Assets for review: nothing places them yet. The ground is packed warm-brown earth, away from the forest
 * greens and the bog's green-grey; props are wood, hide, bone and cool stone; the campfire owns the hot colours.
 *
 * a outline · B ground · K damp earth · q/W/X/L earth and wood darks · n/v/o light earths · t/M/N/h straw, wood, hide ·
 * z rust hide · D/c bone · y/k/x dull crimson cloth and paint · P/j/S/J cool stone and iron · s/r/u/T/p ash greys ·
 * Y/Z dried olive · campfire only: E charcoal, G/F/R embers, O/A/e/f/b/w flame
 */
/**
 * The camp ground: packed warm-brown earth. 0x72's earths are either pink-grey (#775c55, the forest's dirt) or dark
 * grey-brown (#483b3a), and a two-colour checker shimmers. Only the ground tiles use it.
 */
export const CAMP_GROUND = '#6b4b3a'
/**
 * The second and last exception: earth one step darker than the ground (0x72 jumps straight to #483b3a), for ground
 * clods, damp patches, ruts, prints and the soft rim of prop and tent shadows. Never in decals or the campfire.
 */
export const CAMP_DAMP = '#5b4134'

const P: Palette = {
  a: C.a, B: CAMP_GROUND, K: CAMP_DAMP,
  q: C.q, W: C.W, X: C.X, L: C.L,
  n: C.n, v: C['$'], o: C.o, D: C.D, c: C.c,
  t: C['%'], M: C.M, N: C.N, h: C.h, z: C.z,
  y: C.y, k: C.k, x: C.x,
  P: C.P, j: C['#'], S: C.S, J: C.J, s: C.s, r: C.r, u: C.u, T: C.t, p: C.p,
  Y: C.Y, Z: C.Z,
  E: C.E, G: C['9'], F: C['!'], R: C.j, O: C.O, A: C.A, e: C['3'], f: C.B, b: C.b, w: C['5'],
}

/** Palette chars only the campfire may use: no decoration or prop shares the fire's colours. */
export const CAMP_FIRE_CHARS = 'EGFROAefbw'

const sprite = (rows: readonly string[]): Sprite => ({ palette: P, rows: [...rows] })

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
      if (d < 0.7) g.set(x, y, 'q')
      else if (d < 1 || (d < 1.15 && (x + y) % 2 === 0)) g.set(x, y, 'K')
    }
  }
}

/** Cylinder tone across its width, lit from the left: u in [-1, 1] → ramp index 0 (lit) .. 3 (deep shade). */
const cyl = (u: number): number => (u < -0.5 ? 0 : u < 0.2 ? 1 : u < 0.65 ? 2 : 3)

// ---------------------------------------------------------------- layer 1: ground

/** Faint marks, all 1 px inside the tile so tiles are seamless: a pebble on its shadow, damp clods (no reddish specks: they read as embers). */
const BASE_MARKS: readonly (readonly string[])[] = [['n', 'K'], ['K'], ['KK'], ['K', '.K'], ['nK']]

function baseTile(n: number): Sprite {
  const r = createRandom(0xca9 + n * 7919)
  const g = new Grid(16, 16, 'B')
  const marks = [4, 3, 3, 2][n] ?? 3
  const used: [number, number][] = []
  for (let i = 0, tries = 0; i < marks && tries < 60; tries++) {
    const art = BASE_MARKS[int(r, 0, BASE_MARKS.length - 1)] ?? ['K']
    const w = Math.max(...art.map((s) => s.length))
    const x = int(r, 1, 15 - w)
    const y = int(r, 1, 15 - art.length)
    if (used.some(([ux, uy]) => Math.abs(ux - x) < 5 && Math.abs(uy - y) < 5)) continue
    used.push([x, y])
    art.forEach((row, dy) => [...row].forEach((ch, dx) => ch !== '.' && g.set(x + dx, y + dy, ch)))
    i++
  }
  return sprite(g.rows())
}

// ---------------------------------------------------------------- layer 2: patches (flat ground cover)

export const CAMP_PATCH_SIZES = {
  ruts_m: [48, 14], ruts_l: [80, 16],
  prints: [44, 16],
  straw_m: [36, 20], straw_l: [56, 28],
  ash_m: [28, 16], ash_l: [44, 22],
  damp_m: [36, 20], damp_l: [56, 28],
} as const
type PatchKind = keyof typeof CAMP_PATCH_SIZES

/** How likely a pixel survives toward the ends of a long mark, so ruts and trails fade into the ground. */
const fade = (x: number, w: number): number => Math.min(1, Math.min(x + 1, w - x) / (w * 0.22))

/** Cart ruts: two shallow damp grooves with a darker bottom line, a crumb of lighter earth on the ridge, fading at the ends. */
function rutsPatch(kind: PatchKind, seed: number): Sprite {
  const [w, h] = CAMP_PATCH_SIZES[kind]
  const r = createRandom(seed)
  const g = new Grid(w, h)
  const phase = r() * 6
  for (const base of [3, h - 5]) {
    for (let x = 0; x < w; x++) {
      if (r() > fade(x, w) + 0.15) continue
      const y = Math.round(base + Math.sin(x / 13 + phase) * 1.2)
      g.set(x, y, 'K')
      g.set(x, y + 1, r() < fade(x, w) ? 'q' : 'K')
      if (r() < 0.12) g.set(x, y - 1, 'K')
      if (r() < 0.07 && fade(x, w) > 0.6) g.set(x, y + 2, 'n')
    }
  }
  // hoof and boot dents between the ruts
  for (let i = 0; i < w / 10; i++) {
    const x = int(r, 4, w - 6)
    const y = int(r, 6, h - 8)
    if (r() > fade(x, w)) continue
    g.set(x, y, 'K')
    g.set(x + 1, y, 'K')
  }
  return sprite(g.rows())
}

/** A trail of boot prints: pairs of short damp ovals with a darker heel, walking left to right. */
function printsPatch(kind: PatchKind, seed: number): Sprite {
  const [w, h] = CAMP_PATCH_SIZES[kind]
  const r = createRandom(seed)
  const g = new Grid(w, h)
  for (let i = 0, x = 2; x < w - 4; i++, x += int(r, 5, 7)) {
    const y = (i % 2 === 0 ? 3 : 9) + int(r, 0, 1)
    if (r() > fade(x, w) + 0.25) continue
    for (const [dx, dy, ch] of [[0, 0, 'K'], [1, 0, 'K'], [2, 0, 'K'], [0, 1, 'q'], [1, 1, 'K'], [2, 1, 'K'], [3, 1, 'K'], [1, 2, 'K'], [2, 2, 'K']] as const) {
      g.set(x + dx, y + dy, ch)
    }
  }
  return sprite(g.rows())
}

/** Trampled dry grass: blades flattened one way, pale straw over greyer earth, a ragged edge that thins out. */
function strawPatch(kind: PatchKind, seed: number): Sprite {
  const [w, h] = CAMP_PATCH_SIZES[kind]
  const r = createRandom(seed)
  const m = blobMask(r, w, h, 2)
  const g = new Grid(w, h)
  const core = blobMask(r, w, h, Math.round(h / 4))
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if (!at(m, x, y)) continue
      const edge = n4(m, x, y) < 4
      if ((!edge || r() < 0.5) && (at(core, x, y) || r() < 0.3)) g.set(x, y, 'n')
    }
  }
  // blades: long strokes all leaning the same way (trampled), straw only in the middle, greyer toward the rim
  for (let i = 0; i < (w * h) / 16; i++) {
    const x = int(r, 1, w - 6)
    const y = int(r, 1, h - 3)
    const len = int(r, 3, 5)
    if (!at(m, x, y) || !at(m, x + len, y + 1)) continue
    const lit = at(core, x, y) && r() < 0.7
    for (let k = 0; k < len; k++) g.set(x + k, y + (k * 2 >= len ? 1 : 0), lit ? (k === 0 && r() < 0.35 ? 'N' : 't') : 'o')
  }
  return sprite(g.rows())
}

/** An old burnt spot: grey ash fading into the earth through damp, a few soot clusters; no embers, no ring (that is the fire pit). */
function ashPatch(kind: PatchKind, seed: number): Sprite {
  const [w, h] = CAMP_PATCH_SIZES[kind]
  const r = createRandom(seed)
  const m = blobMask(r, w, h, 2)
  const g = new Grid(w, h)
  const core = blobMask(r, w, h, Math.round(h / 3.5))
  const noise = valueNoise(r, w, h, 4)
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if (!at(m, x, y)) continue
      const edge = n4(m, x, y) < 4
      if (edge) {
        if (r() < 0.6) g.set(x, y, 'K')
        continue
      }
      // ash lies in drifts: grey where the noise is high, burnt earth between them
      const v = noise(x, y) + (at(core, x, y) ? 0.35 : -0.2)
      g.set(x, y, v > 0.25 ? 'T' : v > -0.05 ? 'u' : 'K')
    }
  }
  // soot clusters inside the core
  for (let i = 0; i < (w * h) / 60; i++) {
    const x = int(r, 2, w - 4)
    const y = int(r, 2, h - 3)
    if (!at(core, x, y) || !at(core, x + 1, y)) continue
    g.set(x, y, 's')
    g.set(x + 1, y, 's')
    if (r() < 0.5) g.set(x, y + 1, 's')
  }
  return sprite(g.rows())
}

/** Damp earth: a darker stain close to the ground's value, a few wetter clusters, crumbs of dry earth on the rim. */
function dampPatch(kind: PatchKind, seed: number): Sprite {
  const [w, h] = CAMP_PATCH_SIZES[kind]
  const r = createRandom(seed)
  const m = blobMask(r, w, h, 2)
  const wet: Mask = blobMask(r, w, h, Math.round(h / 3))
  const g = new Grid(w, h)
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if (!at(m, x, y)) continue
      if (n4(m, x, y) < 4 && r() < 0.4) continue
      g.set(x, y, at(wet, x, y) && n4(wet, x, y) === 4 && r() < 0.35 ? 'q' : 'K')
    }
  }
  for (let y = 1; y < h - 1; y++) {
    for (let x = 1; x < w - 1; x++) {
      if (at(m, x, y) || n4(m, x, y) === 0 || r() > 0.08) continue
      g.set(x, y, 'n')
    }
  }
  return sprite(g.rows())
}

// ---------------------------------------------------------------- layer 3: decals

/** Walkable scatter: lit left, shaded right, a 1 px contact shadow; no #222222 outline (that marks obstacles). */
const DECALS: Readonly<Record<string, readonly string[]>> = {
  bone: [
    '.cD.......c.',
    'cDDDDDDDDDDo',
    '.oDoooooooDo',
    '..o......oo.',
    '.qqqqqqqqqq.',
  ],
  bones: [
    '.c.......cD.',
    'cDDo....cDo.',
    '.oDDo..DDo..',
    '...oDDDDo...',
    '..cDDooDDo..',
    '.cDo....oDo.',
    '.oo......oo.',
    '.qqq....qqq.',
  ],
  skull: [
    '..cDDD..',
    '.cDDDDDo',
    'cDDDDDDo',
    'DXXDDXXo',
    'DXLDoXLo',
    '.DDDXDo.',
    '.oDoDoo.',
    '.qqqqqq.',
  ],
  ribs: [
    '..c.c.c.c...',
    '.cDDDDDDDDo.',
    'cD.D.D.D.Do.',
    'D.D.D.D.D.o.',
    'o.o.o.o.o.o.',
    '.o.o.o.o.o..',
    '.qqqqqqqqq..',
  ],
  spear_broken: [
    '.............S...',
    'NM.NMMMMMMMMjSSS.',
    'tv.vttttttttjPPPS',
    '...........jjPP..',
    '.qq.qqqqqqqqqqq..',
  ],
  arrows: [
    'D............',
    '.DNNNNNNNNNS.',
    'o.tttttttttPS',
    '..D.......j..',
    '...DNNNNNNtS.',
    '..o.tttttttPS',
    '...qqqqqqqqq.',
  ],
  arrow_stuck: [
    'c....',
    '.D...',
    'o.N..',
    '...t.',
    '....t',
    '....t',
    '...qj',
  ],
  straw_a: [
    '..h..N..',
    '.N.hN.t.',
    'N.tNtt.t',
    '.tNttNt.',
    'ttvtvtvt',
    '.qqqqqq.',
  ],
  straw_b: [
    '.h....N.....',
    'N.N.hN..N.h.',
    '.tNtt.tNtNt.',
    'tvttvNtvtvtt',
    '.qqqqqqqqqq.',
  ],
  pebbles: [
    '.So.......',
    'SPPj..oD..',
    'PPjj.onnq.',
    '.qq.Sj.qq.',
    '...SPPj...',
    '....qqq...',
  ],
  cloth: [
    '..kk.......',
    '.kkkyk.kk..',
    'kkyykkkyyk.',
    '.kyyyyykyy.',
    '..yxyyxyx..',
    '...qqqqqq..',
  ],
  shield_broken: [
    '...ttMM...',
    '..tMMtNM..',
    '.vjjjjjjv.',
    'vtMttMtvv.',
    'vttvtMtvq.',
    '.vvtvvvq..',
    '..qqqqq...',
  ],
}

// ---------------------------------------------------------------- layer 4: obstacles

/** Stake wood, lit → deep shade. */
const WOOD = ['M', 't', 'v', 'q'] as const

/** A pointed stake: a lit cylinder from `top` to `bottom`, sharpened over its top `tip` rows; the cut facets catch the light. */
function stake(g: Grid, cx: number, top: number, bottom: number, w: number, tip: number, grain: number): void {
  for (let y = top; y <= bottom; y++) {
    const k = y - top
    const hw = k < tip ? Math.max(0.5, ((k + 1) / tip) * (w / 2)) : w / 2
    for (let x = Math.floor(cx - hw); x < cx + hw; x++) {
      const u = (x + 0.5 - cx) / hw
      let ch: string = WOOD[cyl(u)] ?? 'q'
      if (k < tip) ch = u < 0 ? 'N' : 'v'
      else if (x === Math.floor(cx + grain) && k > tip + 1 && (k + x) % 5 !== 0) ch = 'v'
      g.set(x, y, ch)
    }
  }
}

/** Palisade running left-right: sharpened stakes of uneven height, a twine lashing across, a damp shadow at the foot. */
function fenceH(): Sprite {
  const g = new Grid(34, 22)
  const tops = [2, 0, 3, 1, 0, 2]
  tops.forEach((t, i) => stake(g, 3.5 + i * 5.4, t, 18, 5, 3, i % 2 === 0 ? 0.6 : -0.4))
  for (let x = 1; x < 33; x++) {
    if (g.get(x, 11) === '.' || g.get(x, 11) === 'K') continue
    g.set(x, 11, x % 5 === 0 ? 't' : 'N')
    g.set(x, 12, 'q')
  }
  outline(g)
  groundShadow(g, 17, 19.5, 17, 2.2)
  return sprite(g.rows())
}

/** Palisade running away from the camera: a column of stakes, each nearer one hiding the foot of the one behind. */
function fenceV(): Sprite {
  const n = 6
  const g = new Grid(10, 5 * (n - 1) + 22)
  const tops = [1, 5, 11, 15, 21, 25]
  const offs = [0, 0.5, -0.5, 0.5, 0, -0.5]
  tops.forEach((top, i) => {
    // the stake behind falls into this one's shadow just above its tip
    for (let y = top - 2; y < top + 3; y++) {
      for (let x = 0; x < g.w; x++) {
        const ch = g.get(x, y)
        if ('Mt'.includes(ch)) g.set(x, y, 'v')
        else if (ch === 'N' || ch === 'v') g.set(x, y, 'q')
      }
    }
    stake(g, 5 + (offs[i] ?? 0), top, top + 17, 6, 3, i % 2 === 0 ? 0.6 : -0.5)
    // twine lashing round each stake
    if (i < n - 1) for (let x = 2; x < 8; x++) g.set(x + Math.round(offs[i] ?? 0), top + 5, x % 3 === 0 ? 't' : 'N')
  })
  outline(g)
  groundShadow(g, 5, g.h - 2.5, 4.5, (5 * (n - 1)) / 2 + 3)
  return sprite(g.rows())
}

/** One cut log end: bark ring, pale face with growth rings, lit top-left. */
function logEnd(g: Grid, cx: number, cy: number, rr: number): void {
  for (let y = Math.floor(cy - rr - 1); y <= cy + rr + 1; y++) {
    for (let x = Math.floor(cx - rr - 1); x <= cx + rr + 1; x++) {
      const dx = x + 0.5 - cx
      const dy = y + 0.5 - cy
      const d = Math.hypot(dx, dy)
      if (d > rr) continue
      if (d > rr - 1) g.set(x, y, dx + dy < -1 ? 'v' : 'q')
      else if (d < 0.9) g.set(x, y, 'v')
      else if (Math.abs(d - rr * 0.55) < 0.45) g.set(x, y, 't')
      else g.set(x, y, dx + dy < -1.2 ? 'h' : 'N')
    }
  }
}

/** Woodpile: a pyramid of logs lying toward the camera, bark tops running back, cut ends in front. */
function logPile(): Sprite {
  const g = new Grid(26, 22)
  const ends: [number, number][] = [[5.5, 16], [13, 16.5], [20.5, 16], [9.2, 10.4], [16.8, 10.6], [13, 5]]
  // bark backs: each log's top surface recedes up-screen from its end
  for (const [cx, cy] of ends) {
    for (let y = Math.floor(cy - 6.5); y < cy; y++) {
      for (let x = Math.floor(cx - 3.5); x < cx + 3.5; x++) {
        const u = (x + 0.5 - cx) / 3.5
        g.set(x, y, ['t', 'v', 'z', 'q'][cyl(u)] ?? 'q')
      }
    }
  }
  for (const [cx, cy] of ends) logEnd(g, cx, cy, 3.6)
  outline(g)
  groundShadow(g, 13, 19.5, 13, 2.4)
  return sprite(g.rows())
}

/** A cool grey boulder, faceted, lit top-left, sitting in its own shadow. */
const BOULDER = [
  '.....aaaaa......',
  '...aaSSPPPaa....',
  '..aSSPPPPPPja...',
  '.aSPPPPPPPjjja..',
  '.aPPPPPPPjjjjja.',
  'aSPPPPPPjjjjjJa.',
  'aPPPPPjjjjjjJJJa',
  'aPPPjjjjPjjJJJJa',
  'ajPPjjjjjjjJJJJa',
  '.ajjjjjjjJJJJJa.',
  '..aaaaaaaaaaaaq.',
  '.KqqqqqqqqqqqqK.',
  '...KKKKKKKKKK...',
]

/** Draws a thin straight shaft from (x0, y0) to (x1, y1) in `ch`. */
function line(g: Grid, x0: number, y0: number, x1: number, y1: number, ch: string): void {
  const n = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0))
  for (let i = 0; i <= n; i++) g.set(Math.round(x0 + ((x1 - x0) * i) / n), Math.round(y0 + ((y1 - y0) * i) / n), ch)
}

/** A 2 px shaft, lit column left, shade column right. */
function shaft(g: Grid, x0: number, y0: number, x1: number, y1: number, lit: string, shade: string): void {
  line(g, x0, y0, x1, y1, lit)
  line(g, x0 + 1, y0, x1 + 1, y1, shade)
}

/** Weapon rack: a dark trestle (two crossed legs and a bar), two spears and an axe leaning on it, a painted shield in front. */
function weaponRack(): Sprite {
  const g = new Grid(26, 28)
  // trestle legs and bar in dark wood
  for (const x of [2, 20]) {
    shaft(g, x, 26, x + 3, 9, 'v', 'q')
    shaft(g, x + 3, 26, x, 9, 'v', 'q')
  }
  for (let x = 1; x < 25; x++) {
    g.set(x, 9, 'v')
    g.set(x, 10, 'q')
  }
  // spears and an axe in pale wood, iron heads above the bar
  const head = [[0, 0, 'S'], [0, 1, 'S'], [1, 1, 'P'], [-1, 2, 'S'], [0, 2, 'P'], [1, 2, 'j'], [0, 3, 'P'], [1, 3, 'j']] as const
  for (const [x0, y0, x1] of [[9, 1, 8], [14, 0, 13]] as const) {
    shaft(g, x0, y0 + 4, x1, 26, 'N', 't')
    for (const [dx, dy, ch] of head) g.set(x0 + dx, y0 + dy, ch)
  }
  shaft(g, 18, 4, 17, 26, 'N', 't')
  for (const [x, y, ch] of [[20, 3, 'S'], [21, 3, 'P'], [20, 4, 'P'], [21, 4, 'P'], [22, 4, 'j'], [20, 5, 'P'], [21, 5, 'j'], [22, 5, 'j'], [20, 6, 'j'], [22, 6, 'j']] as const) g.set(x, y, ch)
  // round shield leaning in front: pale wood face lit left, dark rim, a crimson band and an iron boss
  for (let y = 15; y < 27; y++) {
    for (let x = 1; x < 13; x++) {
      const dx = x + 0.5 - 6.5
      const dy = y + 0.5 - 21
      const d = Math.hypot(dx / 5.2, dy / 5.6)
      if (d >= 1) continue
      const band = Math.abs(dx + dy * 0.6) < 1.2
      g.set(x, y, d > 0.8 ? (dx + dy < -2 ? 'v' : 'q') : band ? (dx < 0 ? 'k' : 'y') : dx + dy < -1.5 ? 'M' : 't')
    }
  }
  for (const [x, y, ch] of [[6, 20, 'S'], [7, 20, 'P'], [6, 21, 'P'], [7, 21, 'j']] as const) g.set(x, y, ch)
  outline(g)
  groundShadow(g, 13, 25.8, 12.5, 2)
  return sprite(g.rows())
}

/** Skull totem: a pole with a horned skull on top, a crossbar hung with small skulls and a crimson rag, bones at its foot. */
function skullTotem(): Sprite {
  const g = new Grid(18, 36)
  stake(g, 9, 8, 33, 4, 1, 0.5)
  for (let x = 2; x < 16; x++) {
    g.set(x, 13, 't')
    g.set(x, 14, 'v')
  }
  const art: [number, number, readonly string[]][] = [
    // horned skull on top
    [2, 0, [
      'o............o',
      'Do..........Do',
      '.Do..cDDD..Dq.',
      '..DocDDDDDoDq.',
      '...cDDDDDDDo..',
      '...DXXDDXXDo..',
      '...DXLDoXLDo..',
      '....DDDXDDo...',
      '....oDoDoDo...',
    ]],
    // two small skulls hung from the bar ends
    [1, 15, ['..D..', '.cDD.', 'cDDDo', 'DXDXo', '.DoD.', '.o.o.']],
    [12, 15, ['..D..', '.cDD.', 'cDDDo', 'DXDXo', '.DoD.', '.o.o.']],
    // a torn crimson rag down the pole's front
    [7, 15, ['kkyk', 'kyyk', '.kyy', '.ky.', '..y.']],
    // bones at the foot
    [3, 30, ['cDo.......Dc', '.oDDo..oDDo.', '...........']],
  ]
  for (const [x0, y0, rows] of art) rows.forEach((row, dy) => [...row].forEach((ch, dx) => ch !== '.' && g.set(x0 + dx, y0 + dy, ch)))
  outline(g)
  groundShadow(g, 9, 33.5, 7, 1.8)
  return sprite(g.rows())
}

/** Footprint colliders, relative to the pivot (the sprite's bottom centre): circles `r` or ellipses `rx`/`ry`. */
export const CAMP_PROPS = {
  fence_h: { size: [34, 22], collider: { dx: 0, dy: -4, rx: 16, ry: 3 } },
  fence_v: { size: [10, 47], collider: { dx: 0, dy: -17, rx: 4, ry: 13 } },
  logpile: { size: [26, 22], collider: { dx: 0, dy: -6, rx: 11, ry: 5 } },
  boulder: { size: [16, 13], collider: { dx: 0, dy: -6, r: 7 } },
  rack: { size: [26, 28], collider: { dx: 0, dy: -3, rx: 11, ry: 3 } },
  totem: { size: [18, 36], collider: { dx: 0, dy: -3, r: 4 } },
} as const

// ---------------------------------------------------------------- gimmick: tent

/** Hide ramp for the tent, lit → deep shade. */
const HIDE = ['h', 'M', 't', 'v', 'z'] as const

/**
 * Orc tent: a hide cone on crossed poles, lit from the left, stitched panels and one patch of greyer hide, a crimson
 * tusk mark, the flap folded back from a dark doorway at the front. Pivot = bottom centre.
 */
function tent(): Sprite {
  const W = 40
  const H = 36
  const g = new Grid(W, H)
  const cx = 20
  const apex = 5
  const base = 31
  const rx = 17
  // the hide cone: half width grows from the apex to the base, the base edge bulges down toward the camera
  const half = (y: number): number => (y < apex ? -1 : Math.pow((y - apex) / (base - apex), 0.85) * rx)
  for (let y = apex; y <= base + 3; y++) {
    for (let x = 0; x < W; x++) {
      const dx = x + 0.5 - cx
      const hw = half(Math.min(y, base))
      if (Math.abs(dx) > hw) continue
      if (y > base && ((dx / rx) ** 2 + ((y - base) / 3.5) ** 2 >= 1)) continue
      const u = dx / Math.max(1, hw)
      const v = u * 1.1 + (y - apex) / (base - apex) * 0.25
      g.set(x, y, HIDE[v < -0.6 ? 0 : v < -0.1 ? 1 : v < 0.45 ? 2 : v < 0.85 ? 3 : 4] ?? 'z')
    }
  }
  // seams radiating from the apex, with stitches
  for (const s of [-0.62, -0.2, 0.3, 0.72]) {
    for (let y = apex + 3; y <= base + 1; y++) {
      const x = Math.round(cx + s * half(Math.min(y, base)) - 0.5)
      if (g.get(x, y) === '.' || g.get(x, y) === 'K' || g.get(x, y) === 'q') continue
      g.set(x, y, (y + Math.round(s * 10)) % 3 === 0 ? 'N' : s < 0 ? 't' : 'z')
    }
  }
  // a patch of greyer hide on the lit side, stitched round
  for (let y = 19; y <= 24; y++) {
    for (let x = 9; x <= 14; x++) {
      if (g.get(x, y) === '.' || Math.abs(x - 11.5) + Math.abs(y - 21.5) > 4.5) continue
      const edge = Math.abs(x - 11.5) + Math.abs(y - 21.5) > 3.5
      g.set(x, y, edge ? ((x + y) % 2 === 0 ? 'N' : 'q') : x < 11 ? 'o' : 'n')
    }
  }
  // crimson tusk mark on the shaded side
  for (const [x, y] of [[27, 17], [28, 17], [26, 18], [29, 18], [26, 19], [29, 19], [27, 20], [28, 20], [25, 18], [30, 18]] as const) g.set(x, y, 'k')
  for (const [x, y] of [[27, 18], [28, 18], [27, 19], [28, 19]] as const) g.set(x, y, 'y')
  // doorway: a dark triangle from mid height to the base, deepest at the back
  for (let y = 18; y <= base + 2; y++) {
    const hw = ((y - 18) / (base - 18)) * 5.2
    for (let x = 0; x < W; x++) {
      const dx = x + 0.5 - (cx + 1)
      if (Math.abs(dx) > hw || g.get(x, y) === '.' || g.get(x, y) === 'K' || g.get(x, y) === 'q') continue
      g.set(x, y, y < 22 ? 'X' : Math.abs(dx) > hw - 1.2 ? 'L' : 'X')
    }
  }
  // the folded-back flap on the left of the doorway: lit hide with a dark fold line
  for (let y = 21; y <= base + 1; y++) {
    const x0 = Math.round(cx + 1 - ((y - 18) / (base - 18)) * 5.2) - 1
    const len = Math.max(1, Math.round((y - 20) / 3))
    for (let k = 0; k < len; k++) g.set(x0 - k, y, k === 0 ? 'v' : 'h')
    g.set(x0 - len, y, 'M')
  }
  // poles crossing above the apex
  for (const [x0, y0, x1, y1] of [[19, 6, 15, 1], [21, 6, 25, 1]] as const) line(g, x0, y0, x1, y1, 'n')
  for (const [x, y] of [[15, 1], [25, 1]] as const) g.set(x, y, 'o')
  // lashing at the apex
  for (const [x, y] of [[19, 5], [20, 5], [21, 5], [19, 6], [21, 6]] as const) g.set(x, y, 'N')
  outline(g)
  groundShadow(g, cx, base + 1.5, rx + 2, 3.2)
  return sprite(g.rows())
}

/**
 * The tent after it is destroyed: the cone torn down to a ragged ring of hide on the same base, the dark inside showing
 * over the front wall, a flap fallen outward, snapped poles leaning across. Pivot = bottom centre, same base as the tent.
 */
function tentBroken(): Sprite {
  const W = 40
  const H = 24
  const g = new Grid(W, H)
  const r = createRandom(0x7e47)
  const cx = 20
  const base = 19
  const rx = 17
  const ry = 3.6
  const noise = valueNoise(r, W, 1, 3)
  // torn wall height per column: ragged, lowest at the front middle where the doorway was
  const wall = (x: number, back: boolean): number => {
    const dx = (x + 0.5 - cx) / rx
    return Math.max(1, (back ? 7 : 5) + noise(x, 0) * 3 - (back ? 0 : 2.5 * Math.exp(-((dx / 0.25) ** 2))) - Math.abs(dx) * 2)
  }
  for (let x = 0; x < W; x++) {
    const dx = (x + 0.5 - cx) / rx
    if (Math.abs(dx) >= 1) continue
    const s = Math.sqrt(1 - dx * dx) * ry
    const near = Math.round(base + s)
    const far = Math.round(base - s)
    // the inside face of the back wall: in shade on the left, catching light on the right
    for (let y = Math.round(far - wall(x, true)); y <= near; y++) g.set(x, y, dx > 0.25 ? 'v' : 'z')
    // the floor inside, in deep shadow right behind the front wall
    for (let y = far + 1; y <= near; y++) g.set(x, y, 'X')
    // the front wall: the cone's hide, lit from the left; its torn top edge catches the light
    const top = Math.round(near - wall(x, false))
    for (let y = top; y <= near; y++) g.set(x, y, HIDE[cyl(dx * 1.1) + (y === near ? 1 : 0)] ?? 'z')
    g.set(x, top, dx < 0.3 ? 'h' : 'M')
  }
  // stitched seams down the front wall
  for (const sx of [-0.62, -0.2, 0.3, 0.72]) {
    const x = Math.round(cx + sx * rx)
    const near = Math.round(base + Math.sqrt(1 - sx * sx) * ry)
    for (let y = Math.round(near - wall(x, false)) + 1; y < near; y++) g.set(x, y, y % 2 === 0 ? 'N' : sx < 0 ? 't' : 'z')
  }
  // the crimson tusk mark, torn in half on the front wall
  for (const [x, y, ch] of [[28, 19, 'k'], [29, 19, 'k'], [27, 20, 'k'], [30, 20, 'y'], [28, 21, 'k'], [29, 21, 'k']] as const) g.set(x, y, ch)
  // a flap fallen outward on the left, lying flat, lit along its fold
  for (const [x, y, ch] of [[1, 18, 'h'], [2, 18, 'M'], [3, 18, 'M'], [0, 19, 'M'], [1, 19, 't'], [2, 19, 't'], [3, 19, 'v'], [1, 20, 't'], [2, 20, 'v']] as const) g.set(x, y, ch)
  // snapped poles leaning out of the ring, pale splintered tops
  for (const [x0, y0, x1, y1] of [[13, 18, 8, 2], [25, 17, 31, 3]] as const) {
    shaft(g, x0, y0, x1, y1, 'n', 'q')
    g.set(x1, y1, 'N')
    g.set(x1 + 1, y1, 'h')
  }
  outline(g)
  groundShadow(g, cx, base + ry + 0.8, rx + 2, 2.2)
  return sprite(g.rows())
}

/**
 * Tent gimmick (spec §4.1): the same footprint collider for the intact and the destroyed tent (the rubble still
 * blocks), and the doorway point goblins step out of. All relative to the pivot, the sprite's bottom centre.
 */
export const CAMP_TENT = {
  intact: { key: 'camp_tent', size: [40, 36] },
  broken: { key: 'camp_tent_broken', size: [40, 24] },
  collider: { dx: 0, dy: -6, rx: 16, ry: 5 },
  entrance: { dx: 1, dy: 3 },
} as const

// ---------------------------------------------------------------- gimmick: campfire

/**
 * Campfire hazard sizes (spec §4.3): the hit ellipse is `rx`×`ry` round `center` (sprite pixels); the sprite's outer
 * ash ring sits on it. Flames rise above it. Pivot = the ellipse centre. Frames `camp_fire_{s,l}_f0..f3` loop.
 */
export const CAMP_FIRE = {
  s: { size: [14, 18], center: [7, 14], rx: 7, ry: 4 },
  l: { size: [20, 22], center: [10, 17], rx: 10, ry: 5 },
} as const

/**
 * A fire pit sunk into the ground with flames on it. Ring (the hit ellipse's edge), far side: grey ash, a 1-2 px
 * charcoal shadow band; near side: the lit earth lip outermost, a dark line inside it. Bed: charcoal with glowing
 * embers and two charred logs crossed. Flames: tongues swaying with the frame, deep red edge, orange, yellow, a pale core.
 */
function campfire(size: keyof typeof CAMP_FIRE, frame: number): Sprite {
  const { size: [w, h], center: [cx, cy], rx, ry } = CAMP_FIRE[size]
  const g = new Grid(w, h)
  const r = createRandom(0xf1e + (size === 's' ? 0 : 99))
  // the pit
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const dx = (x + 0.5 - cx) / rx
      const dy = (y + 0.5 - cy) / ry
      const d = Math.hypot(dx, dy)
      if (d >= 1) continue
      const nearSide = dy > 0.25
      const ring = d > 1 - 1.15 / Math.min(rx, ry * 1.6)
      const inner = d > 1 - 2.2 / Math.min(rx, ry * 1.6)
      if (ring) g.set(x, y, nearSide ? 'n' : dy < -0.3 ? 'T' : 'u')
      else if (inner) g.set(x, y, nearSide ? 'p' : dy < -0.2 ? 'p' : 's')
      else g.set(x, y, r() < 0.3 ? 'E' : 'p')
    }
  }
  // embers in the bed
  const embers = size === 's' ? 4 : 7
  for (let i = 0, made = 0; i < 40 && made < embers; i++) {
    const x = int(r, cx - rx + 2, cx + rx - 3)
    const y = int(r, cy - ry + 2, cy + ry - 2)
    if (g.get(x, y) !== 'E' && g.get(x, y) !== 'p') continue
    g.set(x, y, (i + frame) % 3 === 0 ? 'R' : 'F')
    made++
  }
  // two charred logs crossed under the flames, glowing ends
  const lx = size === 's' ? 4 : 6
  for (const [x0, y0, x1, y1] of [[cx - lx, cy + 1, cx + lx - 1, cy - 1], [cx - lx, cy - 1, cx + lx - 1, cy + 1]] as const) {
    line(g, x0, y0, x1, y1, 'W')
    line(g, x0, y0 + 1, x1, y1 + 1, 'E')
    g.set(x0, y0, frame % 2 === 0 ? 'R' : 'O')
    g.set(x1, y1, frame % 2 === 0 ? 'O' : 'R')
  }
  // flames: a few tongues whose height and sway cycle over the 4 frames
  const t = (frame / 4) * Math.PI * 2
  const big = size === 'l'
  const tongues: [number, number, number, number][] = big
    ? [[-3.2, 6, 1.8, 0], [-0.8, 11, 2.6, 1.7], [1.8, 9, 2.3, 3.4], [3.8, 5.5, 1.6, 5.1]]
    : [[-2, 5, 1.6, 0.4], [0, 8, 2.2, 2.1], [2, 5.5, 1.5, 4]]
  const heat = new Float32Array(w * h)
  const fy = cy + 0.5
  for (const [ox, len, wd, ph] of tongues) {
    const L = len * (1 + 0.18 * Math.sin(t + ph))
    const sway = 0.9 * Math.sin(t * 1 + ph * 1.3)
    for (let y = 0; y < h; y++) {
      const k = (fy - (y + 0.5)) / L
      if (k < -0.05 || k > 1) continue
      const xc = cx + ox + sway * k * k * 1.6
      const hw = wd * (1 - k) ** 0.8 * (k < 0.15 ? 0.8 + k : 1)
      for (let x = 0; x < w; x++) {
        const q = Math.abs(x + 0.5 - xc) / Math.max(0.35, hw)
        if (q > 1) continue
        const v = (1 - q) * (1 - k * 0.75)
        const i = y * w + x
        heat[i] = Math.max(heat[i] ?? 0, v + 0.15 * (1 - k))
      }
    }
  }
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const v = heat[y * w + x] ?? 0
      if (v <= 0.02) continue
      g.set(x, y, v > 0.78 ? 'w' : v > 0.6 ? 'b' : v > 0.42 ? 'f' : v > 0.24 ? 'e' : v > 0.1 ? 'O' : 'R')
    }
  }
  // a dark red rim round the flame tongues above the pit so they hold up on the earth
  const flame = (x: number, y: number): boolean => 'wbfeOR'.includes(g.get(x, y)) && heat[y * w + x]! > 0.02
  const rim: [number, number][] = []
  for (let y = 0; y < cy - ry + 1; y++) {
    for (let x = 0; x < w; x++) {
      if (g.get(x, y) !== '.') continue
      if (flame(x - 1, y) || flame(x + 1, y) || flame(x, y + 1)) rim.push([x, y])
    }
  }
  for (const [x, y] of rim) g.set(x, y, 'F')
  // sparks drifting up: one or two per frame, rising frame to frame
  const sparks = big ? [[-3, 0], [3, 2], [0, 1]] : [[-2, 0], [2, 2]]
  for (const [sx, s0] of sparks) {
    const k = (frame + (s0 ?? 0)) % 4
    const y = Math.round(cy - ry - (big ? 9 : 6) - k * 1.5)
    const x = Math.round(cx + (sx ?? 0) + (k % 2))
    if (y >= 0 && g.get(x, y) === '.') g.set(x, y, k < 2 ? 'b' : 'e')
  }
  return sprite(g.rows())
}

// ---------------------------------------------------------------- set

const PATCH_ART: Record<PatchKind, (kind: PatchKind, seed: number) => Sprite> = {
  ruts_m: rutsPatch, ruts_l: rutsPatch, prints: printsPatch,
  straw_m: strawPatch, straw_l: strawPatch,
  ash_m: ashPatch, ash_l: ashPatch,
  damp_m: dampPatch, damp_l: dampPatch,
}

/**
 * Texture keys: `camp_base_{0..3}`, `camp_patch_{kind}`, `camp_decal_{kind}`, `camp_prop_{kind}`, `camp_tent`,
 * `camp_tent_broken`, `camp_fire_{s,l}_f{0..3}` (4-frame loops).
 */
export const SPRITES_CAMP: Readonly<Record<string, Sprite>> = {
  ...Object.fromEntries([0, 1, 2, 3].map((n) => [`camp_base_${n}`, baseTile(n)])),
  ...Object.fromEntries((Object.keys(CAMP_PATCH_SIZES) as PatchKind[]).map((k, i) => [`camp_patch_${k}`, PATCH_ART[k](k, 0xca3 + i * 7177)])),
  ...Object.fromEntries(Object.entries(DECALS).map(([k, rows]) => [`camp_decal_${k}`, sprite(rows)])),
  camp_prop_fence_h: fenceH(),
  camp_prop_fence_v: fenceV(),
  camp_prop_logpile: logPile(),
  camp_prop_boulder: sprite(BOULDER),
  camp_prop_rack: weaponRack(),
  camp_prop_totem: skullTotem(),
  camp_tent: tent(),
  camp_tent_broken: tentBroken(),
  ...Object.fromEntries((['s', 'l'] as const).flatMap((s) => [0, 1, 2, 3].map((f) => [`camp_fire_${s}_f${f}`, campfire(s, f)]))),
}
