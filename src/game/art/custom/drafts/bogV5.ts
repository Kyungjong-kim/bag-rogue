// REVIEW DRAFT (swamp v5, 2026-11-26): not imported by the game. It replaces `custom/bog.ts` once the user approves;
// until then `bog.ts` stays what the game draws. Changes from bog.ts: olive ground (BOG_GROUND / BOG_DAMP retuned,
// BOG_SOIL proposed as a third exception),
// lone tufts on the ground tiles and variants 4-9 for rare clumps (flat wet ovals with a glint), small ragged wet-soil
// patches (`soil_m`, `soil_l`), two-tone wet muck, murky teal-to-olive pools with an algae band, the wet half-sunk boulder,
// the round rotten log, the mossy stump foot, wet grey-brown dead trees with long hanging moss and a two-tone water mark under a bright tide line.
// Wiring notes: FloorSetDef.wear for bog (no baseEdges) and the soil patches in FLOOR_SETS.bog, pool dressing counts,
// tests/game/bog.test.ts (ground tile rules, BOG_DAMP outside pools, the water chars 'IwOuc…' for the colliders).
import { createRandom } from '../../../../core/rng'
import type { Palette, Sprite } from '../../grid'
import { PALETTE_0X72 as C } from '../../gen/0x72'
import { Grid, at, blobMask, int, n4, type Mask } from '../draw'

/**
 * 늪지대 (bog) floor assets, by layer (spec §8), 0x72 palette plus two ground colours (BOG_GROUND, BOG_DAMP). Assets for review:
 * nothing places them yet. The ground is a dark murky green-grey under muted olive foliage, so the brown mud puddles,
 * the green poison pool and the green enemies stay clear.
 *
 * a outline · B ground · w/I/R/d cool darks · G grey · Z/h/g/l murky olive (no vivid forest greens) · m dried tan tips ·
 * X/W/q/n/o/D muck and dead wood · x violet-brown ·
 * L/v/z/M rotten wood and cattail browns · s/c/j stone · u/k water light · p/e/y lily flower
 */
/**
 * The one colour outside the 0x72 palette: the bog ground, a dark low-saturation olive (v4: tilted from green toward
 * yellow-brown so the swamp no longer reads as the forest). 0x72 has no dark murky olive (its only dark green, #3e5442,
 * is the forest's grass), and a 1 px checker of two palette colours shimmered. Only the ground tiles use it.
 */
export const BOG_GROUND = '#383f2d'
/** The second and last exception: damp ground one small step darker (pool rims, wet stains), same olive hue. */
export const BOG_DAMP = '#30362a'
/**
 * Proposed third exception (v5, needs the user's agreement): wet soil, the ground's value with its hue nudged toward
 * brown. 0x72's nearest browns are a full value step off (#3b3332 darker, reading as a hole) or the mud hazard's own
 * body colour (#483b3a), which hazards keep for themselves (manual 04).
 */
export const BOG_SOIL = '#3e3c2c'

const P: Palette = {
  a: C.a, B: BOG_GROUND, K: BOG_DAMP, J: C.J, w: C.w, I: C.I, R: C.R,
  Z: C.Z, h: C.Y, g: C.Z, l: C.Y, m: C['%'], d: C.w,
  X: C.X, W: C.W, q: C.q, n: C.n, o: C.o, D: C.D,
  L: C.L, v: C['$'], z: C.z, M: C.M, x: C.x,
  s: C.P, c: C.S, j: C['#'], G: C.r, N: C.s,
  u: C['7'], T: C.v, k: C.g, p: C.C, e: C.c, y: C.b,
  // murky swamp water toward the near bank (dull olive, far from the poison pool's bright green)
  O: C.Z,
  // wet soil patches only
  E: BOG_SOIL,
}

const sprite = (rows: readonly string[]): Sprite => ({ palette: P, rows: [...rows] })

// ---------------------------------------------------------------- layer 1: ground

/**
 * Ground texture in clumps, not scattered specks: low grass tufts (blades lit 'Z' on the top left, their roots in
 * damp 'K' to the bottom right), a soft damp blotch, a lit olive tip here and there. Everything stays 1 px inside
 * the tile so tiles are seamless. Tiles 4-6 are the rare worn variants laid in clumps: a dense sedge with dried
 * tips, low moss bumps, a short root breaking the surface.
 */
const TUFTS: readonly (readonly string[])[] = [
  ['Z.Z', 'ZZK', '.K.'],
  ['.Z..', 'ZZ.Z', 'KZKK'],
  ['Z.Z.Z', 'ZKZZK', '.KKK.'],
  ['Z.', 'ZK'],
]
/** Plain tiles: how many lone tufts (0-2), placed anywhere so neighbours never line up; one lit olive tip on tile 0. */
const BASE_TUFTS = [1, 0, 2, 1] as const

function stampIn(g: Grid, x0: number, y0: number, rows: readonly string[]): boolean {
  const w = rows[0]?.length ?? 0
  if (x0 < 1 || y0 < 1 || x0 + w > 15 || y0 + rows.length > 15) return false
  rows.forEach((row, y) => [...row].forEach((ch, x) => ch !== '.' && g.set(x0 + x, y0 + y, ch)))
  return true
}

/**
 * A wet patch seen from above: a flat horizontal oval of damp ground (BOG_DAMP, one small step darker), kept 2 px
 * inside the tile so it never shows the tile's square edge, and one 1 px glint near its top left so it reads as water
 * lying on the ground, not a bush or a hole.
 */
function wetStain(g: Grid, blobs: readonly (readonly [cx: number, cy: number, rx: number, ry: number])[]): void {
  const d = (x: number, y: number): number => Math.min(...blobs.map(([cx, cy, rx, ry]) => Math.hypot((x + 0.5 - cx) / rx, (y + 0.5 - cy) / ry)))
  for (let y = 2; y < 14; y++) for (let x = 2; x < 14; x++) if (d(x, y) < 1 && g.get(x, y) === 'B') g.set(x, y, 'K')
  const [cx, cy, rx, ry] = blobs[0] ?? [8, 8, 4, 2]
  g.set(Math.round(cx - rx * 0.45), Math.round(cy - ry * 0.35), 's')
}

function baseTile(n: number): Sprite {
  const r = createRandom(0xb0c + n * 7919)
  const g = new Grid(16, 16, 'B')
  const lone = BASE_TUFTS[n as 0 | 1 | 2 | 3]
  if (lone !== undefined) {
    const used: [number, number][] = []
    for (let i = 0, tries = 0; i < lone && tries < 40; tries++) {
      const t = TUFTS[int(r, 0, TUFTS.length - 1)] ?? ['Z']
      const x = int(r, 1, 12)
      const y = int(r, 1, 12)
      if (used.some(([ux, uy]) => Math.abs(ux - x) < 6 && Math.abs(uy - y) < 6)) continue
      if (stampIn(g, x, y, t)) {
        used.push([x, y])
        if (n === 0 && i === 0) g.set(x, y, 'h')
        i++
      }
    }
    return sprite(g.rows())
  }
  if (n >= 7) {
    // wet dark stains over a wide stretch of ground, three shapes
    const shapes = [[[7.5, 8.5, 5.2, 1.9]], [[6, 6.5, 3.6, 1.5], [9.5, 10, 4.2, 1.7]], [[8, 9.5, 5.6, 1.7], [5, 6, 2.6, 1.2]]] as const
    wetStain(g, shapes[n - 7] ?? [])
    if (n === 8) stampIn(g, 11, 2, TUFTS[3] ?? [])
    return sprite(g.rows())
  }
  if (n === 4) {
    // dense sedge: tufts packed into one corner-to-middle clump, dried tan tips on a few blades
    for (const [x, y, t] of [[2, 3, 2], [6, 2, 1], [9, 4, 0], [3, 7, 1], [7, 6, 2], [11, 7, 0], [5, 10, 3], [9, 10, 1]] as const) stampIn(g, x, y, TUFTS[t] ?? [])
    for (const [x, y] of [[2, 3], [7, 2], [11, 4], [8, 6]] as const) g.set(x, y, 'm')
    for (const [x, y] of [[4, 7], [6, 3]] as const) g.set(x, y, 'h')
  } else if (n === 5) {
    // low moss bumps among the grass: lit olive tops on the left, the damp shade tucked under the right
    for (const [x0, y0, rows] of [[3, 5, ['.hZ.', 'hZZK', '.KK.']], [8, 8, ['.hZZ.', 'hZZZK', 'ZZZK.', '.KK..']], [11, 3, ['hZ', 'ZK']]] as const) stampIn(g, x0, y0, rows)
    stampIn(g, 5, 10, TUFTS[3] ?? [])
  } else {
    // a short root breaking the surface: lit top, shaded underside, one end sunk in damp ground
    for (const [x, y] of [[4, 9], [5, 8], [6, 8], [7, 8], [8, 8], [9, 9]] as const) {
      g.set(x, y, 'n')
      g.set(x, y + 1, 'q')
      if (g.get(x, y + 2) === 'B') g.set(x, y + 2, 'K')
    }
    g.set(10, 9, 'q')
    g.set(10, 10, 'K')
    g.set(3, 10, 'K')
    g.set(4, 10, 'K')
    stampIn(g, 9, 4, TUFTS[0] ?? [])
  }
  return sprite(g.rows())
}

// ---------------------------------------------------------------- layer 2: patches (flat ground cover)

export const BOG_PATCH_SIZES = {
  moss_m: [40, 24], moss_l: [64, 36],
  muck_m: [36, 20], muck_l: [56, 30],
  pool_s: [32, 18], pool_m: [48, 26], pool_l: [72, 38],
  soil_m: [32, 18], soil_l: [48, 26],
} as const
type PatchKind = keyof typeof BOG_PATCH_SIZES

/** Steps from each mask pixel to the outside (4-neighbour), 0 outside. */
function depthOf(m: Mask, w: number, h: number): Int16Array {
  const d = new Int16Array(w * h)
  let frontier: [number, number][] = []
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if (at(m, x, y) && n4(m, x, y) < 4) {
        d[y * w + x] = 1
        frontier.push([x, y])
      }
    }
  }
  for (let step = 2; frontier.length > 0; step++) {
    const next: [number, number][] = []
    for (const [x, y] of frontier) {
      for (const [nx, ny] of [[x + 1, y], [x - 1, y], [x, y + 1], [x, y - 1]] as const) {
        if (!at(m, nx, ny) || (d[ny * w + nx] ?? 0) > 0) continue
        d[ny * w + nx] = step
        next.push([nx, ny])
      }
    }
    frontier = next
  }
  return d
}

/** Moss carpet: a low cushion of moss, bumps lit on their top left with a wet dark under them, a clustered shadow below. */
function mossPatch(kind: PatchKind, seed: number): Sprite {
  const [w, h] = BOG_PATCH_SIZES[kind]
  const r = createRandom(seed)
  const m = blobMask(r, w, h, 3)
  const g = new Grid(w, h)
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (at(m, x, y)) g.set(x, y, 'Z')
  // cushions of mixed sizes, back to front: lit top-left, wet dark tucked under the bottom-right
  const cushions = Array.from({ length: Math.round((w * h) / 26) }, () => [int(r, 2, w - 3), int(r, 2, h - 3), 1.1 + r() * 1.6] as const)
  cushions.sort((a, b) => a[1] - b[1])
  for (const [cx, cy, cr] of cushions) {
    for (let y = Math.floor(cy - cr); y <= cy + cr + 1; y++) {
      for (let x = Math.floor(cx - cr); x <= cx + cr + 1; x++) {
        if (n4(m, x, y) < 4) continue
        const dx = (x + 0.5 - cx) / cr
        const dy = (y + 0.5 - cy) / cr
        const d = Math.hypot(dx, dy)
        if (d < 1) g.set(x, y, dx * 0.6 + dy * 0.8 < -0.2 ? 'h' : 'Z')
        else if (d < 1.3 && dx + dy > 1.1) g.set(x, y, 'w')
      }
    }
  }
  // lone pixels join their neighbours
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const ch = g.get(x, y)
      if (ch === '.') continue
      const ns = [g.get(x - 1, y), g.get(x + 1, y), g.get(x, y - 1), g.get(x, y + 1)].filter((c) => c !== '.')
      if (!ns.includes(ch)) g.set(x, y, ns.includes('Z') ? 'Z' : (ns[0] ?? ch))
    }
  }
  // a few raised bumps over the far edge, a clustered wet shadow under the near edge
  for (let x = 0; x < w; x++) {
    const top = Array.from({ length: h }, (_, y) => y).find((y) => at(m, x, y))
    if (top !== undefined && r() < 0.12) {
      g.set(x, top - 1, 'h')
      if (x + 1 < w && at(m, x + 1, top)) g.set(x + 1, top - 1, 'h')
    }
  }
  let shade = 0
  for (let x = 0; x < w; x++) {
    if (shade === 0 && r() < 0.3) shade = int(r, 2, 6)
    if (shade === 0) continue
    shade--
    for (let y = h - 1; y > 0; y--) {
      if (at(m, x, y - 1) && !at(m, x, y)) {
        g.set(x, y, 'w')
        break
      }
    }
  }
  // stray dark specks inside the carpet go back to moss
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if (g.get(x, y) !== 'w' || !at(m, x, y)) continue
      if (![g.get(x - 1, y), g.get(x + 1, y), g.get(x, y - 1), g.get(x, y + 1)].includes('w')) g.set(x, y, 'Z')
    }
  }
  return sprite(g.rows())
}

/**
 * Wet muck: shallow soaked ground, one step back from the mud hazard (manual 04: hazards own their colours; the mud
 * puddle keeps its lighter brown body and thick bank). Two tones only: the dark coal body with a softer umber band
 * along its top-left (the light side of a shallow dip), a thin broken darker line on the far edge, one wet glint, a few
 * grass blades leaning over the rim so it lies in the ground.
 */
function muckPatch(kind: PatchKind, seed: number): Sprite {
  const [w, h] = BOG_PATCH_SIZES[kind]
  const r = createRandom(seed)
  const m = blobMask(r, w, h, 2)
  const g = new Grid(w, h)
  const cx = w / 2
  const cy = h / 2
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if (!at(m, x, y)) continue
      const far = !at(m, x, y - 1) && Math.sin(x * 0.8) > -0.3
      // the inner rim on the near (lower right) side catches the light; the far top-left inner rim is in shade
      const nearRim = n4(m, x, y) === 4 && (!at(m, x + 2, y) || !at(m, x, y + 2)) && (x - cx) / w + (y - cy) / h > 0.1
      g.set(x, y, far ? 'L' : nearRim ? 'W' : 'X')
    }
  }
  const gx = Math.round(w * 0.32)
  const gy = Math.round(h * 0.38)
  g.set(gx, gy, 's')
  if (w > 40) g.set(gx + 1, gy, 's')
  for (let x = 3; x < w - 3; x++) {
    if (r() > 0.09) continue
    const top = [...Array(h).keys()].find((y) => at(m, x, y))
    if (top === undefined || top < 2) continue
    g.set(x, top - 1, 'Z')
    g.set(x + 1, top, 'h')
  }
  return sprite(g.rows())
}

/**
 * Wet soil: a small patch of ground with its hue nudged toward brown at the same value (BOG_SOIL), the faintest of the
 * dark-ish ground marks (mud hazard > wet muck > soil). A ragged edge, not a smooth curve: notches bitten in where
 * grass blades grow into it, blades standing on it here and there. Flat, no rim, no glint.
 */
function soilPatch(kind: PatchKind, seed: number): Sprite {
  const [w, h] = BOG_PATCH_SIZES[kind]
  const r = createRandom(seed)
  const m = blobMask(r, w, h, 2)
  const g = new Grid(w, h)
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (at(m, x, y)) g.set(x, y, 'E')
  // notches: at some edge pixels the ground bites 2 px in, a grass blade standing in the bite
  for (let y = 1; y < h - 1; y++) {
    for (let x = 1; x < w - 1; x++) {
      if (g.get(x, y) !== 'E' || n4(m, x, y) === 4 || r() > 0.22) continue
      const dx = at(m, x - 1, y) ? (at(m, x + 1, y) ? 0 : -1) : 1
      const dy = at(m, x, y - 1) ? (at(m, x, y + 1) ? 0 : -1) : 1
      g.set(x, y, '.')
      if (g.get(x + dx, y + dy) === 'E') g.set(x + dx, y + dy, 'Z')
    }
  }
  // a few blades standing on the soil: lit tip over its root
  for (let i = 0; i < (w * h) / 160; i++) {
    const x = int(r, 3, w - 4)
    const y = int(r, 3, h - 4)
    if (g.get(x, y) !== 'E' || g.get(x, y + 1) !== 'E') continue
    g.set(x, y, 'Z')
    g.set(x, y + 1, 'K')
  }
  // lone pixels go
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if (g.get(x, y) === '.') continue
      if ([g.get(x - 1, y), g.get(x + 1, y), g.get(x, y - 1), g.get(x, y + 1)].every((c) => c === '.')) g.set(x, y, '.')
    }
  }
  return sprite(g.rows())
}

/**
 * Standing water sunk into the ground. Far (top) side, outside in: damp darkened ground fraying 1 px into the floor,
 * then a 2-3 px shadow where the bank wall falls into the water. Near (bottom) side, outside in: the lit lip of the
 * ground that sticks out, then a dark line of the bank wall in shadow, then water. The sides blend between the two.
 * Murky teal water at or below the ground's value near the banks, a slightly lighter middle, a few short glints.
 */
function poolPatch(kind: PatchKind, seed: number): Sprite {
  const [w, h] = BOG_PATCH_SIZES[kind]
  const r = createRandom(seed)
  const m = blobMask(r, w, h, 2)
  const depth = depthOf(m, w, h)
  const top: number[] = []
  const bot: number[] = []
  for (let x = 0; x < w; x++) {
    for (let y = 0; y < h; y++) {
      if (!at(m, x, y)) continue
      top[x] ??= y
      bot[x] = y
    }
  }
  const band = h >= 30 ? 3 : 2
  // how far toward the near (bottom) side a pixel is: below +0.2 it is the near side, above -0.1 the far side,
  // between them the lit lip and the damp ring alternate so the sides blend
  const near = (x: number, y: number): boolean => {
    const v = (y + 0.5 - h / 2) / (h / 2)
    return v > 0.2 || (v > -0.1 && (x + y) % 2 === 0)
  }
  const g = new Grid(w, h)
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if (!at(m, x, y)) {
        // on the far side the damp ring frays outward by at most 1 px; the near side ends on the lit lip
        if (n4(m, x, y) > 0 && !near(x, y) && r() < 0.3) g.set(x, y, 'K')
        continue
      }
      const d = depth[y * w + x] ?? 0
      const dt = y - (top[x] ?? y)
      // the lip is the bog ground catching the light: #3e5442, the 0x72 colour one step lighter than BOG_GROUND
      // far bank's shadow band, then the water lightens toward the near side; never brighter in the middle
      const v = dt / Math.max(1, (bot[x] ?? y) - (top[x] ?? y))
      if (d === 1) g.set(x, y, near(x, y) ? 'Z' : 'K')
      else if (d === 2 && near(x, y)) g.set(x, y, 'I')
      else g.set(x, y, dt <= band ? 'I' : v < 0.45 ? 'w' : 'O')
    }
  }
  // the near reflection: a broken bright line just inside the near bank's dark line
  for (let x = 0; x < w; x++) {
    const yb = [...Array(h).keys()].reverse().find((y) => g.get(x, y) === 'I' && g.get(x, y - 1) === 'O')
    if (yb !== undefined && Math.sin(x * 0.9) + Math.sin(x * 0.37) > 0.2) g.set(x, yb - 1, 'h')
  }
  // algae and floating scum: a broken band of 1-2 px dots just inside the bank
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if ((depth[y * w + x] ?? 0) !== 3 || !'wO'.includes(g.get(x, y))) continue
      const v = Math.sin(x * 1.3 + y * 0.7) + Math.sin(x * 0.41 + seed)
      if (v > 0.9) g.set(x, y, g.get(x, y) === 'w' ? 'Z' : 'h')
    }
  }
  // short glints in the lighter lower half, a pale head on some
  for (let i = 0, made = 0; i < 60 && made < Math.max(1, Math.round(w / 24)); i++) {
    const x = int(r, 3, w - 7)
    const y = int(r, Math.round(h / 2), h - 4)
    const len = int(r, 3, 5)
    if (![...Array(len).keys()].every((k) => g.get(x + k, y) === 'O' && g.get(x + k, y - 1) === 'O' && g.get(x + k, y + 1) === 'O')) continue
    // a small glint: one pale pixel, a short dull run after it
    for (let k = 0; k < Math.min(len, 3); k++) g.set(x + k, y, k === 0 ? 'c' : 'h')
    made++
  }
  return sprite(g.rows())
}

// ---------------------------------------------------------------- layer 3: decals

/** Walkable scatter: lit left, shaded right, a 1 px contact shadow; no #222222 outline (that marks obstacles). */
const DECALS: Readonly<Record<string, readonly string[]>> = {
  reed_a: [
    '..m....',
    '..l..m.',
    '..l..l.',
    '.ml..lg',
    '.lg..lg',
    '.lg.lgd',
    '.lglgd.',
    'lggdgd.',
    'lgdgd..',
    '.gddd..',
    '.IIII..',
  ],
  reed_b: [
    '....m....',
    '....l...m',
    '.m..l..lg',
    '.l..lg.l.',
    '.lg.lg.l.',
    '..l.lglg.',
    '..lglgdg.',
    'm.lgdgd..',
    'lg.lgdg..',
    '.lglgd...',
    '.lgdgd...',
    '..gddd...',
    '..IIII...',
  ],
  cattail_a: [
    '..h...',
    '..h...',
    '.Mzz..',
    '.MzL..',
    '.MzL..',
    '.zzL..',
    '..g...',
    '..l..m',
    '.ml..l',
    '.lg.lg',
    '.lglgd',
    '.gdgd.',
    '.IIII.',
  ],
  cattail_b: [
    '.h.......',
    '.h.....h.',
    'Mzz....h.',
    'MzL...Mzz',
    'MzL...MzL',
    'zzL...MzL',
    '.l....zzL',
    '.l..m..g.',
    '.lg.l..l.',
    '.lg.lg.l.',
    '..lglglg.',
    '..lgdgd..',
    '..gddd...',
    '..IIII...',
  ],
  grass_swamp: [
    '.m.....m.',
    '.l..m..l.',
    '.lg.l.lg.',
    '..l.lglg.',
    'l.lglgd.m',
    'lglgdgdlg',
    '.gdgddgd.',
    '.IIIIIII.',
  ],
  moss_a: [
    '..lhh...',
    '.lhhhd..',
    'lhhhhhd.',
    'hhdhhddw',
    '.dddddw.',
    '.IIIIII.',
  ],
  moss_b: [
    '...lh..lh...',
    '..lhhh.hhd..',
    '.lhhhhdhhhd.',
    'lhhdhhhhdhdw',
    'hhddhddhdddw',
    '.ddwdddddww.',
    '..IIIIIIII..',
  ],
  mushroom_pale: [
    '..eDD..',
    '.eDDDo.',
    'eDDDDoo',
    'oooooon',
    '.nqqqn.',
    '..Do...',
    '..Do...',
    '.IIII..',
  ],
  mushrooms_brown: [
    '.MMvv.....',
    'Mvvvvx....',
    'vvvvxxL.Mv',
    'qqqqqqLMvx',
    '..Do...qqq',
    '..Do.Mx.D.',
    '..Do.qq.D.',
    '.IIIIIIIII',
  ],
  lilypad_a: [
    '..lllll...',
    '.lggggg.l.',
    'lggdgg..gl',
    'lgggdgggdg',
    '.gggggddd.',
    '..IIIIII..',
  ],
  lilypad_b: [
    '....ee.....',
    '...epee....',
    '..epyype...',
    '.llpppplll.',
    'lgggdggg.gl',
    'lggggdgg.gg',
    '.gggggdddd.',
    '..IIIIIII..',
  ],
  twig_dead: [
    '......on..',
    '.ooooonqo.',
    'onnnqnnnqn',
    '.qqLqqLqq.',
    '..IIIIII..',
  ],
  branch_dead: [
    '..........on..',
    '..on.....onq..',
    '.onqoooooonq..',
    'onnnnnqnnnnnoo',
    '.qqLqqqLqqqqnq',
    '..IIIIIIIIIII.',
  ],
}

// ---------------------------------------------------------------- layer 4: obstacles

/** A limb from (x0, y0) to (x1, y1), thickness tapering t0 → t1, in a depth layer: 0 behind the trunk, 1 trunk, 2 in front. */
type Limb = readonly [x0: number, y0: number, x1: number, y1: number, t0: number, t1: number, layer: 0 | 1 | 2]

interface DeadTreeSpec {
  limbs: readonly Limb[]
  /** Ground shadow ellipse under the roots. */
  shadow: readonly [cx: number, cy: number, rx: number, ry: number]
  /** Knot holes (centre, half sizes) on the trunk. */
  holes: readonly (readonly [x: number, y: number, rx: number, ry: number])[]
  /** Broken stub tips: pale cut wood. */
  stubs: readonly (readonly [x: number, y: number])[]
  /** Moss hangs only from limbs above this row. */
  mossAbove: number
  seed: number
}

/** Wet dead wood ramp, light → dark: pale grey-brown, taupe, wet grey shade, coal deep shade. */
const WOOD = ['o', 'n', 'N', 'X'] as const

/**
 * A dead tree drawn as lit cylinders. Every limb is shaded across its width from the top-left light (highlight
 * column, mid, two shade steps), back limbs a step darker and hidden by the trunk, front limbs a step lighter and
 * outlined where they cross it; cracks run along the trunk, knot holes and broken stubs break the silhouette, roots
 * splay onto a dithered shadow, and two-tone moss hangs from the branches.
 */
function deadTree(g: Grid, spec: DeadTreeSpec): void {
  const r = createRandom(spec.seed)
  const { w, h } = g
  // soft ground shadow: a slightly darker wet ring, dithered at the edge, darker right under the roots
  const [sx, sy, srx, sry] = spec.shadow
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const d = Math.hypot((x + 0.5 - sx) / srx, (y + 0.5 - sy) / sry)
      if (d < 0.55) g.set(x, y, 'I')
      else if (d < 0.85 || (d < 1.05 && (x + y) % 2 === 0)) g.set(x, y, 'w')
    }
  }
  const layer = new Int8Array(w * h).fill(-1)
  const tone = new Float32Array(w * h)
  const along = new Float32Array(w * h)
  const across = new Float32Array(w * h)
  const owner = new Int16Array(w * h).fill(-1)
  for (const pass of [0, 1, 2] as const) {
    spec.limbs.forEach(([x0, y0, x1, y1, t0, t1, ly], k) => {
      if (ly !== pass) return
      const len = Math.hypot(x1 - x0, y1 - y0) || 1
      const px = -(y1 - y0) / len
      const py = (x1 - x0) / len
      for (let y = 0; y < h; y++) {
        for (let x = 0; x < w; x++) {
          const qx = x + 0.5 - x0
          const qy = y + 0.5 - y0
          const t = Math.min(1, Math.max(0, (qx * (x1 - x0) + qy * (y1 - y0)) / (len * len)))
          const rad = Math.max(0.55, (t0 + (t1 - t0) * t) / 2)
          const u = (qx * px + qy * py) / rad
          const cx = x0 + (x1 - x0) * t
          const cy = y0 + (y1 - y0) * t
          if (Math.hypot(x + 0.5 - cx, y + 0.5 - cy) > rad) continue
          const i = y * w + x
          // cylinder normal across the limb, lit from the top left; back limbs darker, front limbs lighter
          const nx = px * u
          const ny = py * u
          tone[i] = -(nx * 0.75 + ny * 0.65) + (pass === 0 ? -0.45 : pass === 2 ? 0.12 : 0)
          layer[i] = pass
          owner[i] = k
          along[i] = t
          across[i] = u
        }
      }
    })
  }
  const lay = (x: number, y: number): number => (x < 0 || y < 0 || x >= w || y >= h ? -1 : (layer[y * w + x] ?? -1))
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = y * w + x
      if (lay(x, y) < 0) continue
      const v = tone[i] ?? 0
      g.set(x, y, WOOD[v > 0.42 ? 0 : v > -0.12 ? 1 : v > -0.5 ? 2 : 3] ?? 'L')
    }
  }
  // cracks along thick trunk limbs: wavy lines following the limb, in the shade tones
  spec.limbs.forEach(([, , , , t0], k) => {
    if (t0 < 3.6) return
    for (let c = 0; c < 2; c++) {
      const uc = -0.25 + r() * 0.75
      const ta = r() * 0.5
      const tb = ta + 0.25 + r() * 0.3
      for (let y = 0; y < h; y++) {
        for (let x = 0; x < w; x++) {
          const i = y * w + x
          if (owner[i] !== k) continue
          const t = along[i] ?? 0
          const u = across[i] ?? 0
          if (t < ta || t > tb || Math.abs(u - (uc + Math.sin(t * 14 + c * 2) * 0.12)) > 0.2) continue
          g.set(x, y, (tone[i] ?? 0) > 0.42 ? 'q' : 'L')
        }
      }
    }
  })
  // knot holes: deep shadow, the far rim dark, the near lower rim catching light
  for (const [hx, hy, hrx, hry] of spec.holes) {
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const d = Math.hypot((x + 0.5 - hx) / hrx, (y + 0.5 - hy) / hry)
        if (lay(x, y) !== 1) continue
        if (d < 1) g.set(x, y, 'R')
        else if (d < 1.6) g.set(x, y, y + 0.5 > hy ? 'o' : 'L')
      }
    }
  }
  for (const [x, y] of spec.stubs) {
    g.set(x, y, 'D')
    g.set(x, y + 1, 'o')
  }
  // moss clumps on the upper side of front limbs, catching the light
  for (let y = 1; y < spec.mossAbove; y++) {
    for (let x = 1; x < w - 1; x++) {
      if (lay(x, y) !== 2 || lay(x, y - 1) >= 0 || r() > 0.2) continue
      g.set(x, y, 'h')
      if (lay(x + 1, y) === 2 && lay(x + 1, y - 1) < 0) g.set(x + 1, y, 'Z')
    }
  }
  // outline: dark brown on lit outer edges, #222222 elsewhere; a dark line where a nearer layer crosses a farther one
  const wood = (x: number, y: number): boolean => lay(x, y) >= 0
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const here = lay(x, y)
      if (here < 0) {
        if (!(wood(x - 1, y) || wood(x + 1, y) || wood(x, y - 1) || wood(x, y + 1))) continue
        const litSide = (wood(x + 1, y) || wood(x, y + 1)) && !wood(x - 1, y) && !wood(x, y - 1)
        g.set(x, y, litSide ? 'L' : 'a')
        continue
      }
      // a farther pixel just right of / below a nearer limb sits in its shadow line
      const nearer = [lay(x - 1, y), lay(x, y - 1)].some((l) => l > here)
      if (nearer && g.get(x, y) !== 'R') g.set(x, y, 'a')
    }
  }
  // two to four long moss strands hanging from the branches, 1 px wide: lit tip, darker below
  const cand: [number, number][] = []
  for (let x = 1; x < w - 1; x++) {
    for (let y = 2; y < spec.mossAbove; y++) {
      if (wood(x, y - 1) && !wood(x, y) && lay(x, y - 1) !== 1) {
        cand.push([x, y])
        break
      }
    }
  }
  for (let i = cand.length - 1; i > 0; i--) {
    const j = int(r, 0, i)
    const t = cand[i]
    const u = cand[j]
    if (t && u) [cand[i], cand[j]] = [u, t]
  }
  const picked: [number, number][] = []
  for (const c of cand) if (picked.length < 4 && picked.every(([px]) => Math.abs(px - c[0]) >= 4)) picked.push(c)
  for (const [x, y] of picked) {
    const len = int(r, 5, 8)
    for (let k = 0; k < len && y + k < h && !wood(x, y + k); k++) g.set(x, y + k, k % 3 === 2 ? 'Z' : 'h')
  }
  // the water mark round the foot: a bright 1 px tide line, then a dark teal band, then wet brown down to the roots
  for (let y = h - 7; y < h - 1; y++) {
    for (let x = 0; x < w; x++) {
      if (lay(x, y) < 1 || g.get(x, y) === 'a' || g.get(x, y) === 'L') continue
      g.set(x, y, y === h - 7 ? 'u' : y <= h - 5 ? 'w' : 'W')
    }
  }
}

function deadTreeBig(): Sprite {
  const g = new Grid(28, 38)
  deadTree(g, {
    limbs: [
      // behind the trunk: thinner, darker
      [13, 18, 20.5, 10, 2.6, 1.1, 0],
      [19.2, 11.5, 21.5, 6, 1.2, 0.9, 0],
      [12.8, 9, 7, 4.5, 1.8, 0.9, 0],
      // trunk with a slight S-lean
      [14, 36.5, 13, 27, 6.6, 5.2, 1],
      [13, 27.5, 12.4, 19, 5.2, 4.2, 1],
      [12.4, 19.5, 13.4, 12, 4.2, 3.2, 1],
      [13.4, 12.5, 12, 6, 3.2, 2, 1],
      [12, 6.5, 10.6, 2, 2, 1.1, 1],
      // in front: a long branch up-left, a lower one to the right, a broken stub, roots
      [11, 21.2, 4.5, 14, 3, 1.3, 2],
      [6.6, 15.6, 3.6, 10, 1.4, 1, 2],
      [15.6, 24, 22.5, 19.5, 2.8, 1.3, 2],
      [21, 20.3, 25, 17.6, 1.3, 1, 2],
      [14.6, 15, 16.8, 13.4, 2.4, 2.2, 2],
      [13, 35, 7.4, 37.2, 3, 1.2, 2],
      [15.6, 35.2, 21.2, 37, 2.8, 1.1, 2],
      [14.4, 35.6, 15.2, 37.6, 2.2, 1.6, 2],
    ],
    shadow: [14.5, 36.8, 11, 1.8],
    holes: [[13.4, 25.5, 1.2, 1.7]],
    stubs: [[16, 12]],
    mossAbove: 26,
    seed: 0xdead,
  })
  return sprite(g.rows())
}

function deadTreeSmall(): Sprite {
  const g = new Grid(20, 28)
  deadTree(g, {
    limbs: [
      [10, 14, 15, 8, 1.8, 1, 0],
      [9.7, 9, 6.5, 4.5, 1.4, 0.9, 0],
      [10, 26.6, 10.6, 19, 4.6, 3.6, 1],
      [10.6, 19.5, 9.5, 12, 3.6, 2.5, 1],
      [9.5, 12.5, 10.5, 5, 2.5, 1.4, 1],
      [10.5, 5.5, 11.6, 2, 1.4, 1, 1],
      [8.9, 16.6, 4, 11, 2, 1, 2],
      [5.5, 12.5, 3, 9.5, 1, 0.9, 2],
      [11.8, 20, 13.8, 18.4, 1.9, 1.8, 2],
      [9.2, 25.5, 5.2, 27.2, 2.2, 1, 2],
      [11, 25.6, 15, 27, 2, 1, 2],
    ],
    shadow: [10.3, 26.9, 7.5, 1.5],
    holes: [[10.2, 22.6, 0.9, 1.3]],
    stubs: [[13, 17]],
    mossAbove: 19,
    seed: 0xb06,
  })
  return sprite(g.rows())
}

/** Boulder with a moss cap: moss on the lit top (dark-moss outline there), bare faceted stone below. */
const ROCK_MOSS = [
  '................',
  '.....ZZZZZ......',
  '...ZZhhlhhZZa...',
  '..ZhlhhhhhhhZa..',
  '.aZhhhhZZZZjja..',
  '.asZZZsjjjjjJa..',
  'asssjjjjjjjJJJa.',
  'asjjjjjjjjJJJIa.',
  'awwwwwwwwwwwwwa.',
  'aJJJJIIIIIIIIa..',
  '.KKKKKKKKKKKKK..',
  '..KKKKKKKKKKK...',
]

/** Rotting log on its side: moss along the top, pale rotten heartwood at the broken end. */
function logRot(): Sprite {
  const g = new Grid(24, 10)
  const tone = ['o', 'n', 'n', 'q', 'q', 'L'] as const
  // the round body: lit top, shaded underside, a few bark grain dashes
  for (let y = 2; y <= 7; y++) for (let x = 1; x <= 20; x++) g.set(x, y, tone[y - 2] ?? 'L')
  for (const [x, y] of [[4, 4], [5, 4], [10, 3], [11, 3], [15, 5], [16, 5], [7, 6], [8, 6]] as const) g.set(x, y, y >= 5 ? 'L' : 'q')
  // the broken left end, jagged
  for (const [x, y] of [[1, 2], [1, 7], [2, 2]] as const) g.set(x, y, '.')
  // the cut end on the right: pale rings round a dark rotten core
  for (let y = 1; y <= 8; y++) {
    for (let x = 18; x <= 23; x++) {
      const d = Math.hypot((x + 0.5 - 21) / 2.6, (y + 0.5 - 5) / 3.4)
      if (d < 1) g.set(x, y, d < 0.3 ? 'L' : d < 0.55 ? 'n' : d < 0.8 ? 'o' : 'D')
    }
  }
  // moss along the top, two small pale mushrooms on it
  for (const [x, y, ch] of [[3, 2, 'Z'], [4, 2, 'h'], [5, 2, 'h'], [6, 2, 'Z'], [7, 1, 'Z'], [12, 2, 'Z'], [13, 2, 'h'], [14, 2, 'Z']] as const) g.set(x, y, ch)
  for (const [x, y, ch] of [[9, 0, 'D'], [10, 0, 'D'], [9, 1, 'D'], [10, 1, 'o'], [10, 2, 'n'], [16, 1, 'D'], [17, 1, 'o'], [16, 2, 'n']] as const) g.set(x, y, ch)
  // ink outline except along the bottom, which sits wet on the ground
  const filled = (x: number, y: number): boolean => g.get(x, y) !== '.'
  const add: [number, number][] = []
  for (let y = 0; y < 8; y++) for (let x = 0; x < 24; x++) if (!filled(x, y) && (filled(x - 1, y) || filled(x + 1, y) || filled(x, y - 1) || filled(x, y + 1))) add.push([x, y])
  for (const [x, y] of add) g.set(x, y, 'a')
  for (let x = 1; x <= 22; x++) g.set(x, 8, 'I')
  for (let x = 2; x <= 21; x++) g.set(x, 9, x % 5 === 0 ? 'I' : 'K')
  return sprite(g.rows())
}

/** Old stump gone soft: moss rim around a pale cut face, moss dripping down the bark, roots in the wet. */
const STUMP_OLD = [
  '....ZZZZZZ....',
  '..ZZhhhlhhZZ..',
  '.ZhhoDDDDohhZ.',
  '.ZhoDooooDohZ.',
  '.aZhoDDDDohqa.',
  '.aonZZhnnnqqa.',
  '.aonnZnnqnnqa.',
  'aoonnnnqnnnqqa',
  'ahZnnhZqnZhqqa',
  'ZhZZhZZZZhZZZZ',
  'KIIIIIIIIIIIIK',
]

/**
 * Pools are obstacles too: the collider is the water body, an ellipse whose edge sits on the dark bank line
 * (measured from the sprites), relative to the pool box's centre; mirror `dx` when the patch is flipped.
 */
export const BOG_POOLS = {
  pool_s: { size: [32, 18], collider: { dx: 0, dy: 0, rx: 10, ry: 4 } },
  pool_m: { size: [48, 26], collider: { dx: 1, dy: 0.5, rx: 18, ry: 7.5 } },
  pool_l: { size: [72, 38], collider: { dx: 2.5, dy: 0.5, rx: 25.5, ry: 13.5 } },
} as const

/** Obstacle kinds: sprite size and footprint collider (relative to the pivot, the sprite's bottom centre). */
export const BOG_PROPS = {
  deadtree: { size: [28, 38], collider: { dx: 0, dy: -4, r: 5 } },
  deadtree_s: { size: [20, 28], collider: { dx: 0, dy: -3, r: 4 } },
  rock_moss: { size: [16, 12], collider: { dx: 0, dy: -6, r: 7 } },
  /** A log lying across: a box, so its ends block like its middle. */
  log_rot: { size: [24, 10], collider: { kind: 'rect', dx: 0, dy: -4, hw: 12, hh: 3 } },
  stump_old: { size: [14, 11], collider: { dx: 0, dy: -5, r: 6 } },
} as const

// ---------------------------------------------------------------- set

const PATCH_ART: Record<PatchKind, (kind: PatchKind, seed: number) => Sprite> = {
  moss_m: mossPatch, moss_l: mossPatch, muck_m: muckPatch, muck_l: muckPatch, pool_s: poolPatch, pool_m: poolPatch, pool_l: poolPatch, soil_m: soilPatch, soil_l: soilPatch,
}

/** Texture keys: `bog_base_{0..3}`, `bog_patch_{kind}`, `bog_decal_{kind}`, `bog_prop_{kind}`. */
export const SPRITES_BOG: Readonly<Record<string, Sprite>> = {
  ...Object.fromEntries([0, 1, 2, 3, 4, 5, 6, 7, 8, 9].map((n) => [`bog_base_${n}`, baseTile(n)])),
  ...Object.fromEntries((Object.keys(BOG_PATCH_SIZES) as PatchKind[]).map((k, i) => [`bog_patch_${k}`, PATCH_ART[k](k, 0xb09 + i * 7177)])),
  ...Object.fromEntries(Object.entries(DECALS).map(([k, rows]) => [`bog_decal_${k}`, sprite(rows)])),
  bog_prop_deadtree: deadTreeBig(),
  bog_prop_deadtree_s: deadTreeSmall(),
  bog_prop_rock_moss: sprite(ROCK_MOSS),
  bog_prop_log_rot: logRot(),
  bog_prop_stump_old: sprite(STUMP_OLD),
}
