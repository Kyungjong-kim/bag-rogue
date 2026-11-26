// REVIEW DRAFT (camp v3, 2026-11-26): not imported by the game. It replaces `custom/camp.ts` once the user approves;
// until then `camp.ts` stays what the game draws. Changes from camp.ts: worn ground variants 4-7 for rare clumps,
// ruts and boot prints shaded as hollows (dark far edge, lit near lip), pale ash beds instead of dark soot, fainter
// damp earth, a warm earth-stone boulder; v2: trodden earth round the tents, fire and racks (`trodden_*`), a scorched
// ring under each campfire (`scorch`), small ash beds with burnt sticks, bone chips (`bone_s`, `rib_s`, `jaw_s`), fewer
// ground specks; v3: trodden earth warm and frayed with prints in it, dust and dark-earth ground variants 8-9,
// bigger bone chips and a small bone heap (`bone_heap`). Wiring notes: FLOOR_SETS.camp base weights + wear (4-9);
// trodden patches placed first within ~40 px of tents and racks but never within 30 px of a campfire (no double ring
// with the scorch), the scorch centred under every campfire; new patch and
// decal sizes in FLOOR_SETS.camp; camp tests (base count, patch kinds).
import { createRandom } from '../../../../core/rng'
import type { Palette, Sprite } from '../../grid'
import { PALETTE_0X72 as C } from '../../gen/0x72'
import { Grid, at, blobMask, int, n4, valueNoise } from '../draw'

/**
 * 캠프 (camp) floor and gimmick assets, by layer (camp spec §5), 0x72 palette plus two ground colours (CAMP_GROUND,
 * CAMP_DAMP). Assets for review: nothing places them yet. The ground is packed warm-brown earth, away from the forest
 * greens and the bog's green-grey; props are wood, hide, bone and cool stone; the campfire owns the hot colours.
 *
 * a outline · B ground · K damp earth · q/W/X/L earth and wood darks · n/v/o light earths · t/M/N/h straw, wood, hide ·
 * D/c bone · y/k/x dull crimson cloth and paint · P/j/S/J cool stone and iron · s/r/u/T/p ash greys ·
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
  t: C['%'], M: C.M, N: C.N, h: C.h,
  y: C.y, k: C.k, x: C.x,
  P: C.P, j: C['#'], S: C.S, J: C.J, s: C.s, r: C.r, u: C.u, T: C.t, p: C.p,
  Y: C.Y, Z: C.Z,
  // packed earth (trodden patches, dust tiles): the warm #8a503e, mixed in clumps with the greyer #775c55 ('n')
  Q: C['$'],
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

function stampIn(g: Grid, x0: number, y0: number, rows: readonly string[]): void {
  rows.forEach((row, y) => [...row].forEach((ch, x) => ch !== '.' && x0 + x >= 1 && x0 + x <= 14 && y0 + y >= 1 && y0 + y <= 14 && g.set(x0 + x, y0 + y, ch)))
}

function baseTile(n: number): Sprite {
  const r = createRandom(0xca9 + n * 7919)
  const g = new Grid(16, 16, 'B')
  if (n >= 8) {
    // a broad soft stretch of dust (lighter, warm) or dark earth across most of the tile; only 2 px crumbs reach the
    // edge, so two such tiles side by side join into one wider stretch and a plain neighbour shows no straight seam
    const noise = valueNoise(r, 16, 16, 4)
    const mix = valueNoise(r, 16, 16, 3)
    const [ox, oy] = n === 8 ? [7.5, 8] : [8.5, 7.5]
    for (let y = 0; y < 16; y++) {
      for (let x = 0; x < 15; x += 2) {
        const d = Math.hypot((x + 1 - ox) / 6.4, (y + 0.5 - oy) / 5.6) + noise(x, y) * 0.3
        if (d < 0.55 || (d < 1.15 && r() < (1.15 - d) / 0.6 * 0.4)) {
          const ch = n === 9 ? 'K' : mix(x, y) > 0.1 ? 'Q' : 'n'
          g.set(x, y, ch)
          g.set(x + 1, y, ch)
        }
      }
    }
    return sprite(g.rows())
  }
  if (n >= 4) {
    // worn variants, laid only in rare clumps: a scatter of pebbles, trodden straw, a stone set in the earth, a hoof dent
    if (n === 4) for (const [x, y] of [[3, 4], [9, 9]] as const) stampIn(g, x, y, ['.on.', 'onnq', 'qqqW', '.KK.'])
    else if (n === 5) for (const [x, y] of [[2, 5], [6, 4], [4, 9], [9, 8], [11, 3]] as const) stampIn(g, x, y, ['tt.', '.oN'])
    else if (n === 6) stampIn(g, 4, 5, ['..WWWW..', '.Wonnqq.', 'Wonnnqqq', 'WqqqqWWX', '.KXXXXK.', '..KKKK..'])
    else for (const [x, y] of [[4, 5], [9, 9]] as const) stampIn(g, x, y, ['qqq', 'KKK', '.n.'])
    return sprite(g.rows())
  }
  const marks = [1, 1, 0, 0][n] ?? 0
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
  prints: [52, 15],
  straw_m: [36, 20], straw_l: [56, 28],
  ash_m: [20, 12], ash_l: [30, 16],
  damp_m: [36, 20], damp_l: [56, 28],
  // v2, after the reviewed kinds so their seeds stay the same
  trodden_m: [56, 30], trodden_l: [80, 40], trodden_xl: [104, 52],
  scorch: [40, 22],
} as const
type PatchKind = keyof typeof CAMP_PATCH_SIZES

/** How likely a pixel survives toward the ends of a long mark, so ruts and trails fade into the ground. */
const fade = (x: number, w: number): number => Math.min(1, Math.min(x + 1, w - x) / (w * 0.22))

/** Cart ruts: two shallow grooves shaded as hollows (dark far wall, damp bottom, lit near lip), fading at the ends. */
function rutsPatch(kind: PatchKind, seed: number): Sprite {
  const [w, h] = CAMP_PATCH_SIZES[kind]
  const r = createRandom(seed)
  const g = new Grid(w, h)
  const phase = r() * 6
  for (const base of [3, h - 5]) {
    for (let x = 0; x < w; x++) {
      if (r() > fade(x, w) + 0.15) continue
      const y = Math.round(base + Math.sin(x / 13 + phase) * 1.2)
      // a hollow (manual 04 §3): the far (upper) wall dark, the groove's damp bottom, the near lip catching the light
      g.set(x, y, r() < fade(x, w) ? 'q' : 'K')
      g.set(x, y + 1, 'K')
      if (r() < 0.45 * fade(x, w)) g.set(x, y + 2, 'n')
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

/** One orc boot print pointing right: heel, gap, broad toe, pressed into the earth (dark far edge, damp floor, lit near lip). */
const BOOT = ['qq.qqqq', 'KK.KKKK', 'nn..nnn'] as const

/** A trail of boot prints walking left to right, left and right feet staggered, fading at the ends. */
function printsPatch(kind: PatchKind, seed: number): Sprite {
  const [w, h] = CAMP_PATCH_SIZES[kind]
  const r = createRandom(seed)
  const g = new Grid(w, h)
  for (let i = 0, x = 1; x < w - 8; i++, x += int(r, 9, 11)) {
    const y = (i % 2 === 0 ? 3 : 10) + int(r, 0, 1)
    if (r() > fade(x, w) + 0.45) continue
    BOOT.forEach((row, dy) => [...row].forEach((ch, dx) => ch !== '.' && g.set(x + dx, y + dy, ch)))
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

/**
 * An old burnt spot, the scorch ring's small cousin: a soft bed of ash a touch lighter in the middle, sparse sooty dots
 * at the edge, two or three burnt sticks lying in it. Small, not a spilled flat grey.
 */
function ashPatch(kind: PatchKind, seed: number): Sprite {
  const [w, h] = CAMP_PATCH_SIZES[kind]
  const r = createRandom(seed)
  const g = new Grid(w, h)
  const cx = w / 2
  const cy = h / 2
  for (let y = 1; y < h - 1; y++) {
    for (let x = 1; x < w - 1; x++) {
      const d = Math.hypot((x + 0.5 - cx) / (w / 2 - 1), (y + 0.5 - cy) / (h / 2 - 1)) + (r() - 0.5) * 0.2
      if (d < 0.45) g.set(x, y, 'T')
      else if (d < 0.75) g.set(x, y, 'u')
      else if (d < 1 && (x * 7 + y * 3) % 4 === 0) g.set(x, y, 'q')
    }
  }
  // burnt sticks: a dark core with a lit ash-grey top
  const sticks = kind === 'ash_l' ? 3 : 2
  for (let i = 0; i < sticks; i++) {
    const x = int(r, Math.round(cx - w / 4), Math.round(cx + w / 4) - 3)
    const y = int(r, Math.round(cy - h / 5), Math.round(cy + h / 5))
    for (let k = 0; k < 3; k++) {
      g.set(x + k, y, 'X')
      if (g.get(x + k, y - 1) !== '.') g.set(x + k, y - 1, k === 0 ? 'P' : 's')
    }
  }
  // sooty edge dots never stand alone: each gets a neighbour
  for (let y = 1; y < h - 1; y++) {
    for (let x = 1; x < w - 1; x++) {
      if (g.get(x, y) !== 'q') continue
      if ([g.get(x - 1, y), g.get(x + 1, y), g.get(x, y - 1), g.get(x, y + 1)].every((c) => c === '.')) g.set(x + 1, y, 'q')
    }
  }
  return sprite(g.rows())
}

/**
 * Trodden earth: where orcs walk round the tents and racks the ground is packed, one value step up. 0x72 has no
 * warm earth just above the ground: #8a503e alone reads as rust, #775c55 alone as grey-pink, so the two lie in clumps
 * (3 px noise, never a checker) and read together as packed warm dust. It melts into the ground through a band of sparse
 * 2 px crumbs, not a stepped outline; inside, a few damp specks and two or three boot prints stay.
 */
function troddenPatch(kind: PatchKind, seed: number): Sprite {
  const [w, h] = CAMP_PATCH_SIZES[kind]
  const r = createRandom(seed)
  const g = new Grid(w, h)
  const cx = w / 2
  const cy = h / 2
  const noise = valueNoise(r, w, h, 5)
  const mix = valueNoise(r, w, h, 3)
  const d = (x: number, y: number): number => Math.hypot((x + 0.5 - cx) / (w / 2 - 1), (y + 0.5 - cy) / (h / 2 - 1)) + noise(x, y) * 0.22
  for (let y = 1; y < h - 1; y++) {
    for (let x = 1; x < w - 2; x += 2) {
      const dd = d(x, y)
      // solid inside, then crumbs thinning out: pairs of pixels so no lone dot
      const keep = dd < 0.7 || (dd < 1 && r() < (1 - dd) / 0.3 * 0.55)
      if (!keep) continue
      const ch = mix(x, y) > 0.1 ? 'Q' : 'n'
      g.set(x, y, ch)
      g.set(x + 1, y, ch)
    }
  }
  // old ground specks left in it, and a few boot prints pressed into the packed earth
  for (let i = 0; i < (w * h) / 220; i++) {
    const x = int(r, 3, w - 5)
    const y = int(r, 3, h - 4)
    if (d(x, y) < 0.6) g.set(x, y, 'K')
  }
  for (let i = 0, made = 0; i < 40 && made < (w > 70 ? 3 : 2); i++) {
    const x = int(r, Math.round(cx - w / 4), Math.round(cx + w / 4) - 7)
    const y = int(r, Math.round(cy - h / 5), Math.round(cy + h / 5) - 3)
    if (d(x, y) > 0.55 || d(x + 7, y + 3) > 0.55) continue
    BOOT.forEach((row, dy) => [...row].forEach((ch, dx) => ch !== '.' && g.set(x + dx, y + dy, ch)))
    made++
  }
  return sprite(g.rows())
}

/**
 * Scorched ground under a campfire (a floor mark, no light direction): soot darkest at the middle, fading out through
 * dark earth to damp earth, a few charcoal bits; the lit fire on top stays the strongest thing on the stage.
 */
function scorchPatch(kind: PatchKind, seed: number): Sprite {
  const [w, h] = CAMP_PATCH_SIZES[kind]
  const r = createRandom(seed)
  const g = new Grid(w, h)
  const cx = w / 2
  const cy = h / 2
  for (let y = 1; y < h - 1; y++) {
    for (let x = 1; x < w - 1; x++) {
      const d = Math.hypot((x + 0.5 - cx) / (w / 2 - 1), (y + 0.5 - cy) / (h / 2 - 1)) + (r() - 0.5) * 0.18
      if (d < 0.4) g.set(x, y, 'X')
      else if (d < 0.62) g.set(x, y, 'W')
      else if (d < 0.82) g.set(x, y, 'q')
      else if (d < 1) g.set(x, y, 'K')
    }
  }
  for (const [x, y] of [[Math.round(cx - 12), Math.round(cy + 2)], [Math.round(cx + 10), Math.round(cy - 3)], [Math.round(cx + 6), Math.round(cy + 5)]] as const) {
    g.set(x, y, 'X')
    g.set(x + 1, y, 'X')
  }
  return sprite(g.rows())
}

/** Damp earth: one faint tone a step below the ground (the faintest dark mark), crumbs of dry earth on the rim. */
function dampPatch(kind: PatchKind, seed: number): Sprite {
  const [w, h] = CAMP_PATCH_SIZES[kind]
  const r = createRandom(seed)
  const m = blobMask(r, w, h, 2)
  // the old wetter-cluster mask, still drawn so the random sequence (and the reviewed outline) stays the same
  blobMask(r, w, h, Math.round(h / 3))
  const g = new Grid(w, h)
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if (!at(m, x, y)) continue
      if (n4(m, x, y) < 4 && r() < 0.4) continue
      g.set(x, y, 'K')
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
  // bone litter (v3: half as big again, and a small heap): rare, on the open floor
  bone_s: [
    '..cD.....',
    '.cDDDDDo.',
    'cDooooDDo',
    '.o.....o.',
    '.qqqqqqq.',
  ],
  rib_s: [
    '.c..c..c..',
    'cDDcDDcDo.',
    'D..D..D.Do',
    'D..D..D..o',
    '.q.qq.qq.q',
  ],
  jaw_s: [
    '.cDDDDo..',
    'cDccccDo.',
    'D.......o',
    'Do.....oo',
    '.qq...qq.',
  ],
  bone_heap: [
    '.....cDD......',
    '..cDDDDDo.cD..',
    '.cDooDXDDcDDo.',
    'cDDDDXLoDDooDo',
    '.oDoDDDDoDDoo.',
    '..ooqoooqoo...',
    '.qqqqqqqqqqqq.',
  ],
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
    'c.c......',
    'DcDo.....',
    '.DDo.....',
    '..oNt....',
    '...Nt....',
    '....Nt...',
    '....Nt...',
    '.....Nt..',
    '.....Nt..',
    '....qWtqq',
    '.....qqq.',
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
function fenceH(tops: readonly number[]): Sprite {
  const W = Math.round(tops.length * 5.4 + 1.6)
  const g = new Grid(W, 22)
  tops.forEach((t, i) => stake(g, 3.5 + i * 5.4, t, 18, 5, 3, i % 2 === 0 ? 0.6 : -0.4))
  for (let x = 1; x < W - 1; x++) {
    if (g.get(x, 11) === '.' || g.get(x, 11) === 'K') continue
    g.set(x, 11, x % 5 === 0 ? 't' : 'N')
    g.set(x, 12, 'q')
  }
  outline(g)
  groundShadow(g, W / 2, 19.5, W / 2, 2.2)
  return sprite(g.rows())
}

/** Stakes in the run of the fence going away from the camera, and the rows between their tips (foreshortened). */
const FENCE_V_STAKES = 7
const FENCE_V_STEP = 5

/**
 * The same palisade turned to run away from the camera: a narrow strip of sharpened tips seen from above, each nearer
 * stake hiding the one behind; the stakes' shaded east faces form a dark band down the right side with a lit cut at
 * each tip, the nearest stake shows its full front face and lashing, and a ground shadow runs along the right.
 */
function fenceV(): Sprite {
  const g = new Grid(14, 1 + FENCE_V_STEP * (FENCE_V_STAKES - 1) + 19)
  const cx = 6
  for (let i = 0; i < FENCE_V_STAKES; i++) {
    const top = 1 + i * FENCE_V_STEP
    // the gap between this stake and the one behind shows beside its tip: a notch in the silhouette, as along the
    // top edge of the horizontal piece; the last row of the stake behind falls into shadow
    for (let x = cx - 2; x <= cx + 2; x++) {
      for (let y = top; y < top + 2; y++) g.set(x, y, '.')
      const ch = g.get(x, top - 1)
      if (ch === 'M' || ch === 't') g.set(x, top - 1, 'v')
    }
    // east face: two columns in shade, its top edge (the tip's side facet) catching a little light, the lashing
    // running along it
    for (let y = top + 2; y <= top + 16; y++) {
      const rope = y === top + 4
      g.set(cx + 3, y, rope ? 'N' : y === top + 2 ? 't' : 'v')
      g.set(cx + 4, y, rope ? 't' : y <= top + 3 ? 'v' : 'q')
    }
    stake(g, cx + 0.5, top, top + 15, 5, 3, i % 2 === 0 ? 0.6 : -0.4)
  }
  // lashing across the nearest stake, at the horizontal piece's height, running on along the east face
  const near = 1 + (FENCE_V_STAKES - 1) * FENCE_V_STEP
  for (let x = cx - 2; x <= cx + 4; x++) g.set(x, near + 9, x === cx + 1 ? 't' : 'N')
  for (let x = cx - 2; x <= cx + 2; x++) g.set(x, near + 10, 'q')
  outline(g)
  // the shadow falls down-right of the run, and pools at the nearest stake's foot
  const feet = [1 + 15, near + 15]
  groundShadow(g, cx + 6, (feet[0]! + feet[1]!) / 2, 2.6, (feet[1]! - feet[0]!) / 2 + 1)
  groundShadow(g, cx + 1.5, near + 16.5, 5.5, 1.6)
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
        g.set(x, y, ['t', 'v', 'q', 'W'][cyl(u)] ?? 'q')
      }
    }
  }
  for (const [cx, cy] of ends) logEnd(g, cx, cy, 3.6)
  outline(g)
  groundShadow(g, 13, 19.5, 13, 2.4)
  return sprite(g.rows())
}

/** A warm earth-stone boulder, faceted, lit top-left, its foot sunk in trodden earth with crumbs round it. */
const BOULDER = [
  '.....aaaaa......',
  '...aaooooDaa....',
  '..aoooooonnqa...',
  '.aooooonnnqqqa..',
  '.aoonnnnnqqqqqa.',
  'aoonnnnnqqqqqWa.',
  'annnnnqqqqqqWWWa',
  'annnqqqqnqqWWWWa',
  'aqnnqqqqqqqWWWWa',
  '.aqqqqqqqWWWWWa.',
  '.KaaaaaaaaaaaaK.',
  'nKKXXXXXXXXXXKKn',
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

/**
 * Weapon rack: a dark trestle (two crossed legs and a bar) with a spear, an axe and a spear leaning on it, evenly
 * spaced, iron heads above the bar; a painted round shield leans against the right leg, beside the rack, not over it.
 */
function weaponRack(): Sprite {
  const g = new Grid(36, 28)
  // trestle legs and bar in dark wood
  for (const x of [1, 21]) {
    shaft(g, x, 26, x + 3, 9, 'v', 'q')
    shaft(g, x + 3, 26, x, 9, 'v', 'q')
  }
  for (let x = 0; x < 26; x++) {
    g.set(x, 9, 'v')
    g.set(x, 10, 'q')
  }
  // spear, axe, spear in pale wood, well apart
  const head = [[0, 0, 'S'], [0, 1, 'S'], [1, 1, 'P'], [-1, 2, 'S'], [0, 2, 'P'], [1, 2, 'j'], [0, 3, 'P'], [1, 3, 'j']] as const
  for (const [x0, y0] of [[8, 1], [20, 0]] as const) {
    shaft(g, x0, y0 + 4, x0 - 1, 26, 'N', 't')
    for (const [dx, dy, ch] of head) g.set(x0 + dx, y0 + dy, ch)
  }
  shaft(g, 13, 4, 12, 26, 'N', 't')
  for (const [x, y, ch] of [[15, 3, 'S'], [16, 3, 'P'], [15, 4, 'P'], [16, 4, 'P'], [17, 4, 'j'], [15, 5, 'P'], [16, 5, 'j'], [17, 5, 'j'], [15, 6, 'j'], [17, 6, 'j']] as const) g.set(x, y, ch)
  // round shield beside the rack: pale wood face lit left, dark rim, a crimson band and an iron boss
  const [sx, sy] = [30.5, 20.5]
  for (let y = 14; y < 27; y++) {
    for (let x = 25; x < 36; x++) {
      const dx = x + 0.5 - sx
      const dy = y + 0.5 - sy
      const d = Math.hypot(dx / 4.8, dy / 5.6)
      if (d >= 1) continue
      const band = Math.abs(dx + dy * 0.6) < 1.1
      g.set(x, y, d > 0.78 ? (dx + dy < -2 ? 'v' : 'q') : band ? (dx < 0 ? 'k' : 'y') : dx + dy < -1.5 ? 'M' : 't')
    }
  }
  for (const [x, y, ch] of [[30, 20, 'S'], [31, 20, 'P'], [30, 21, 'P'], [31, 21, 'j']] as const) g.set(x, y, ch)
  outline(g)
  groundShadow(g, 18, 25.8, 17.5, 2)
  return sprite(g.rows())
}

/**
 * Skull totem: a tall pole crowned with one big horned skull, a crimson banner with a bone-white tusk mark hung from
 * the crossbar, a feather strand at each bar end, bones at its foot.
 */
function skullTotem(): Sprite {
  const g = new Grid(20, 40)
  stake(g, 10, 10, 37, 4, 1, 0.5)
  for (let x = 2; x < 18; x++) {
    g.set(x, 15, 't')
    g.set(x, 16, 'v')
  }
  const art: [number, number, readonly string[]][] = [
    // big horned skull on top: horns darker bone, curling up and out
    [2, 0, [
      'n..............n',
      'on............on',
      'Do............Do',
      '.Do...cDDD...Do.',
      '.oDo.cDDDDDo.Do.',
      '..oDcDDDDDDDoo..',
      '...cDDDDDDDDo...',
      '...DXXXDDXXXo...',
      '...DXXLDoXXLo...',
      '....DDDXXDDo....',
      '....oDoDoDoo....',
      '.....oooooo.....',
    ]],
    // feather strands from the bar ends: a cord, then a pale feather with a dark tip
    [2, 17, ['q.', 'q.', 'cD', 'DD', 'Do', 'Do', '.p']],
    [16, 17, ['.q', '.q', 'cD', 'DD', 'Do', 'Do', '.p']],
    // the banner: crimson cloth lit on the left, folds, a bone-white tusk mark, a torn hem
    [6, 17, [
      'kkkkyyyy',
      'kkkkkyyy',
      'kkDkkDyy',
      'kkDkkDyy',
      'kkkDDyyy',
      'kkkkkyyx',
      'kkxkkyxy',
      'k.kk.yy.',
      '..k...y.',
    ]],
    // bones at the foot
    [3, 34, ['cDo........Dc.', '.oDDo...oDDo..']],
  ]
  for (const [x0, y0, rows] of art) rows.forEach((row, dy) => [...row].forEach((ch, dx) => ch !== '.' && g.set(x0 + dx, y0 + dy, ch)))
  outline(g)
  groundShadow(g, 10, 37.5, 8, 1.8)
  return sprite(g.rows())
}

/**
 * Footprint colliders, relative to the pivot (the sprite's bottom centre), flush with the base on the ground: round
 * things circles `r`, straight and boxy things rects (`hw`/`hh` either side; the outline included, the bottom edge on
 * the bottom outline row).
 */
export const CAMP_PROPS = {
  fence_h: { size: [34, 22], collider: { kind: 'rect', dx: 0, dy: -4.5, hw: 17, hh: 2.5 } },
  /** Two horizontal pieces in one run (one collider, so the run has no gap). */
  fence_h2: { size: [67, 22], collider: { kind: 'rect', dx: 0, dy: -4.5, hw: 33, hh: 2.5 } },
  /** The stake strip running away from the camera, from the hidden far base to the nearest stake's foot. */
  fence_v: { size: [14, 50], collider: { kind: 'rect', dx: 0.5, dy: -18.5, hw: 4.5, hh: 16.5 } },
  logpile: { size: [26, 22], collider: { kind: 'rect', dx: 0, dy: -6.5, hw: 12, hh: 4.5 } },
  boulder: { size: [16, 13], collider: { dx: 0, dy: -6, r: 7 } },
  /** The trestle and the shield leaning beside it. */
  rack: { size: [36, 28], collider: { kind: 'rect', dx: 0, dy: -3, hw: 18, hh: 3 } },
  totem: { size: [20, 40], collider: { dx: 0, dy: -3, r: 4 } },
} as const

// ---------------------------------------------------------------- gimmick: tent

/** Hide ramp for the tent, lit → deep shade. */
const HIDE = ['h', 'M', 't', 'v', 'q'] as const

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
      g.set(x, y, HIDE[v < -0.6 ? 0 : v < -0.1 ? 1 : v < 0.45 ? 2 : v < 0.85 ? 3 : 4] ?? 'q')
    }
  }
  // seams radiating from the apex, with stitches
  for (const s of [-0.62, -0.2, 0.3, 0.72]) {
    for (let y = apex + 3; y <= base + 1; y++) {
      const x = Math.round(cx + s * half(Math.min(y, base)) - 0.5)
      if (g.get(x, y) === '.' || g.get(x, y) === 'K' || g.get(x, y) === 'q') continue
      g.set(x, y, (y + Math.round(s * 10)) % 3 === 0 ? 'N' : s < 0 ? 't' : 'q')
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

/** Is (px, py) inside the polygon? (even-odd rule) */
function inPoly(poly: readonly (readonly [number, number])[], px: number, py: number): boolean {
  let inside = false
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, yi] = poly[i]!
    const [xj, yj] = poly[j]!
    if (yi > py !== yj > py && px < ((xj - xi) * (py - yi)) / (yj - yi) + xi) inside = !inside
  }
  return inside
}

/** A collapsed-tent hide sheet lying on the ground: its outline, base tone and fold lines (crest lit, shade under). */
interface Sheet {
  poly: readonly (readonly [number, number])[]
  tone: string
  folds: readonly (readonly [number, number, number, number])[]
}

const BROKEN_SHEETS: readonly Sheet[] = [
  { poly: [[7, 12], [20, 8], [33, 9], [41, 14], [31, 18.5], [13, 18.5]], tone: 't', folds: [[10, 13, 24, 10], [19, 16, 36, 13]] },
  { poly: [[1.5, 15], [11, 11], [17, 17.5], [5, 19.5]], tone: 'M', folds: [[4, 16, 13, 13]] },
  { poly: [[34, 13], [44.5, 12], [46.5, 17], [37, 19.5]], tone: 'n', folds: [[36, 15, 44, 14]] },
]

/**
 * The tent after it is destroyed: torn hide sheets lying flat on a scorched patch (a few folds, a thin dark edge, no
 * height), three snapped poles sticking out at angles with lit splintered tops and shadows on the ground, pegs and
 * rope left in the earth. Lower and wider than the standing tent; pivot = bottom centre, same footprint collider.
 */
function tentBroken(): Sprite {
  const W = 48
  const H = 22
  const g = new Grid(W, H)
  const r = createRandom(0x7e47)
  const noise = valueNoise(r, W, H, 3)
  // scorched ground under it: flat, warm-dark, fraying into the earth
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const d = Math.hypot((x + 0.5 - 24) / 22, (y + 0.5 - 15.5) / 5.4) + noise(x, y) * 0.2
      if (d < 0.7) g.set(x, y, noise(x, y) > 0.35 ? 'X' : 'W')
      else if (d < 0.92 || (d < 1.02 && (x + y) % 2 === 0)) g.set(x, y, 'q')
    }
  }
  // hide sheets, back to front; ragged torn edges
  const owner = new Int8Array(W * H).fill(-1)
  BROKEN_SHEETS.forEach((s, k) => {
    for (let y = 0; y < H; y++) {
      for (let x = 0; x < W; x++) {
        if (!inPoly(s.poly, x + 0.5, y + 0.5)) continue
        const edge = !inPoly(s.poly, x - 0.5, y + 0.5) || !inPoly(s.poly, x + 1.5, y + 0.5) || !inPoly(s.poly, x + 0.5, y + 1.5)
        if (edge && noise(x, y) > 0.3) continue
        owner[y * W + x] = k
        g.set(x, y, s.tone)
      }
    }
    for (const [x0, y0, x1, y1] of s.folds) {
      const n = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0))
      for (let i = 0; i <= n; i++) {
        const x = Math.round(x0 + ((x1 - x0) * i) / n)
        const y = Math.round(y0 + ((y1 - y0) * i) / n)
        if (owner[y * W + x] !== k) continue
        g.set(x, y, s.tone === 'M' ? 'h' : 'M')
        if (owner[(y + 1) * W + x] === k) g.set(x, y + 1, 'v')
      }
    }
  })
  const sheet = (x: number, y: number): boolean => x >= 0 && y >= 0 && x < W && y < H && (owner[y * W + x] ?? -1) >= 0
  // each sheet's lower and right edge in shade (cloth thickness), a darker seam where a nearer sheet overlaps
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const k = owner[y * W + x] ?? -1
      if (k < 0) continue
      const below = owner[(y + 1) * W + x] ?? -1
      const right = x + 1 < W ? (owner[y * W + x + 1] ?? -1) : -1
      if (below !== k || right !== k) g.set(x, y, below > k || right > k ? 'q' : 'v')
    }
  }
  // a torn hole showing the scorch, the crimson tusk mark on the main sheet
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (owner[y * W + x] === 0 && Math.hypot((x + 0.5 - 17) / 2.6, (y + 0.5 - 14.5) / 1.2) < 1) g.set(x, y, 'X')
  for (const [x, y, ch] of [[25, 11, 'k'], [26, 11, 'k'], [24, 12, 'k'], [27, 12, 'k'], [25, 12, 'y'], [26, 12, 'y'], [25, 13, 'k'], [26, 13, 'k']] as const) g.set(x, y, ch)
  // a thin dark edge round the cloth where it meets the ground
  const edge: [number, number][] = []
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      if (sheet(x, y)) continue
      if (sheet(x - 1, y) || sheet(x + 1, y) || sheet(x, y - 1) || sheet(x, y + 1)) edge.push([x, y])
    }
  }
  for (const [x, y] of edge) g.set(x, y, 'q')
  // pegs left in the earth with a bit of rope trailing to the cloth
  for (const [px, py, rx, ry] of [[0, 11, 3, 13], [46, 10, 43, 12], [3, 20, 6, 19], [44, 20, 41, 19]] as const) {
    line(g, px, py, rx, ry, 'N')
    g.set(px, py, 'o')
    g.set(px, py + 1, 'n')
    g.set(px + 1, py + 1, 'q')
  }
  // snapped poles stand out of the heap: shadows thrown down-right on the ground first, then the black-outlined poles
  const poles = [[15, 14, 10, 3], [27, 12, 32, 1], [39, 16, 44.5, 8]] as const
  for (const [x0, y0, x1, y1] of poles) {
    const len = Math.hypot(x1 - x0, y1 - y0)
    line(g, x0 + 1, y0 + 1, Math.round(x0 + 1 + len * 0.55), y0 + 2, 'W')
  }
  const p = new Grid(W, H)
  for (const [x0, y0, x1, y1] of poles) {
    shaft(p, x0, y0, Math.round(x1), y1, 'n', 'q')
    p.set(Math.round(x1), y1, 'h')
    p.set(Math.round(x1) + 1, y1, 'N')
  }
  outline(p)
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (p.get(x, y) !== '.') g.set(x, y, p.get(x, y))
  return sprite(g.rows())
}

/**
 * Tent gimmick (spec §4.1): the same footprint collider for the intact and the destroyed tent (the rubble still
 * blocks), and the doorway point goblins step out of. All relative to the pivot, the sprite's bottom centre.
 */
export const CAMP_TENT = {
  intact: { key: 'camp_tent', size: [40, 36] },
  broken: { key: 'camp_tent_broken', size: [48, 22] },
  collider: { dx: 0, dy: -6, rx: 16, ry: 5 },
  entrance: { dx: 1, dy: 3 },
} as const

// ---------------------------------------------------------------- gimmick: war drum

/**
 * War drum gimmick (spec §4.2): sprite sizes, the footprint collider of its stand (same for intact and destroyed, the
 * wreck still blocks), relative to the pivot (bottom centre). The beat shake loops `camp_drum_beat_{0..2}` at `fps`
 * (fx-style keys); `camp_drum` is the drum at rest.
 */
export const CAMP_DRUM = {
  intact: { key: 'camp_drum', size: [24, 26] },
  broken: { key: 'camp_drum_broken', size: [24, 26] },
  beat: { frames: 3, fps: 12 },
  collider: { dx: 0, dy: -5, rx: 9, ry: 4 },
} as const

/** Drum shell wood, lit → deep shade. */
const SHELL = ['M', 't', 'v', 'q'] as const

/**
 * An orc war drum: a tall hide-headed drum on a short four-legged stand, lit from the left. Shell staves in dark wood
 * with a hoop and crimson cord lacing, a skull lashed to the front, a bone mallet across the top. `shift` jolts the drum
 * (not the legs) for the beat frames; `struck` dents the drumhead; `broken` tears the head open, splits the shell,
 * drops a stave and snaps a leg.
 */
function drum(shift: readonly [number, number], struck: 0 | 1 | 2, broken = false): Sprite {
  const [W, H] = CAMP_DRUM.intact.size
  const g = new Grid(W, H)
  const [sx, sy] = shift
  const cx = 12 + sx
  const top = 8 + sy
  const bottom = 18 + sy
  const rx = 7.5
  const ry = 3
  // stand: two splayed legs and a crossbar (one leg snapped short on the wreck)
  const legs: [number, number, number, number][] = broken ? [[6, 19, 4, 22], [16, 19, 19, 25]] : [[6, 19, 4, 25], [16, 19, 19, 25]]
  for (const [x0, y0, x1, y1] of legs) {
    line(g, x0, y0, x1, y1, 't')
    line(g, x0 + 1, y0, x1 + 1, y1, 'v')
  }
  if (!broken) for (let x = 6; x < 19; x++) g.set(x, 23, x < 10 ? 't' : 'v')
  // shell: a lit cylinder between the head and the bottom rim, staves marked by darker seams
  for (let y = top; y <= bottom + ry; y++) {
    for (let x = 0; x < W; x++) {
      const dx = x + 0.5 - cx
      if (Math.abs(dx) > rx) continue
      const u = dx / rx
      const rim = Math.sqrt(Math.max(0, 1 - u * u)) * ry
      if (y + 0.5 > bottom + rim) continue
      const stave = Math.round(dx + 20) % 4 === 0
      const tone = cyl(u)
      g.set(x, y, y + 0.5 > bottom + rim - 1 ? 'q' : stave ? (SHELL[Math.min(3, tone + 1)] ?? 'q') : (SHELL[tone] ?? 'q'))
    }
  }
  // a hoop round the shell under the head, a lit line on its top edge
  for (const hy of [top + 2]) {
    for (let x = 0; x < W; x++) {
      const dx = x + 0.5 - cx
      if (Math.abs(dx) > rx) continue
      const y = Math.round(hy + Math.sqrt(Math.max(0, 1 - (dx / rx) ** 2)) * ry)
      g.set(x, y, 'W')
      g.set(x, y - 1, dx < 0 ? 'n' : 'q')
    }
  }
  // crimson cord laced zigzag down the shell, from under the hoop to above the bottom rim
  const arc = (x: number): number => Math.sqrt(Math.max(0, 1 - ((x + 0.5 - cx) / rx) ** 2)) * ry
  for (let i = 0, x = Math.round(cx - rx + 1); x + 3 <= cx + rx - 1; i++, x += 3) {
    const [ya, yb] = i % 2 === 0 ? [top + 4, bottom - 2] : [bottom - 2, top + 4]
    const n = Math.max(1, Math.abs(yb - ya))
    for (let k = 0; k <= n; k++) {
      const px = Math.round(x + (3 * k) / n)
      g.set(px, Math.round(ya + ((yb - ya) * k) / n + arc(px)), px < cx ? 'k' : 'y')
    }
  }
  // the drumhead: stretched hide, lit top-left, a darker rim where it wraps over the edge
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const dx = (x + 0.5 - cx) / rx
      const dy = (y + 0.5 - top) / ry
      const d = Math.hypot(dx, dy)
      if (d >= 1) continue
      g.set(x, y, d > 0.78 ? (dx + dy < -0.3 ? 'M' : 't') : dx * 0.7 + dy * 0.7 < -0.35 ? 'h' : 'M')
    }
  }
  if (struck > 0) {
    // the dent where the mallet lands, and a ring running out from it
    for (const [x, y] of [[cx, top], [cx - 1, top]] as const) g.set(Math.round(x), y, 'v')
    if (struck === 1) for (const [x, y] of [[cx - 3, top], [cx + 2, top], [cx - 1, top - 1], [cx - 1, top + 1]] as const) g.set(Math.round(x), y, 't')
  }
  if (broken) {
    // torn head: a dark hole with hide flaps hanging into it, the near shell split open to the dark inside
    for (let y = 0; y < H; y++) {
      for (let x = 0; x < W; x++) {
        const d = Math.hypot((x + 0.5 - cx - 0.5) / (rx - 2), (y + 0.5 - top) / (ry - 0.8))
        if (d < 1) g.set(x, y, 'X')
      }
    }
    for (const [x, y, ch] of [[cx - 4, top - 1, 'h'], [cx - 3, top, 'M'], [cx - 3, top + 1, 't'], [cx + 3, top + 1, 'v'], [cx + 4, top, 't']] as const) g.set(Math.round(x), y, ch)
    for (let y = top + 5; y <= bottom + 1; y++) {
      g.set(Math.round(cx + 2), y, 'X')
      g.set(Math.round(cx + 3), y, y % 2 === 0 ? 'X' : 'L')
    }
    g.set(Math.round(cx + 2), top + 4, 'h')
  } else {
    // a skull lashed to the front
    const skull = ['.cDo.', 'cDDDo', 'DXDXo', '.DoD.', '.o.o.'] as const
    skull.forEach((row, dy) => [...row].forEach((ch, dx) => ch !== '.' && g.set(Math.round(cx) - 2 + dx, top + 6 + dy, ch)))
  }
  // the bone mallet: across the top when intact, fallen on the ground when broken
  const mallet: readonly (readonly [number, number, string])[] = broken
    ? [[1, 24, 'c'], [2, 24, 'D'], [3, 25, 'o'], [4, 25, 'D'], [5, 25, 'D'], [6, 25, 'o']]
    : [[17, 3 + sy, 'D'], [18, 3 + sy, 'D'], [19, 2 + sy, 'D'], [20, 2 + sy, 'o'], [21, 1 + sy, 'c'], [22, 1 + sy, 'D'], [21, 2 + sy, 'o']]
  for (const [x, y, ch] of mallet) g.set(x, y, ch)
  // a stave fallen off the broken shell
  if (broken) for (const [x, y, ch] of [[19, 24, 't'], [20, 24, 'v'], [21, 24, 'v'], [22, 25, 'q']] as const) g.set(x, y, ch)
  outline(g)
  groundShadow(g, 12, 24.5, 10.5, 1.8)
  return sprite(g.rows())
}

// ---------------------------------------------------------------- gimmick: campfire

/**
 * Campfire hazard sizes (spec §4.3): the hit ellipse is `rx`×`ry` round `center` (sprite pixels); the sprite's outer
 * ash ring sits on it. Flames rise above it. Pivot = the ellipse centre. Frames `camp_fire_{s,l}_{0..5}` loop at `fps`;
 * fx-style keys, not `_f0`, because the boot `_f0` rule builds exactly 4 frames at 8 fps.
 */
export const CAMP_FIRE = {
  s: { size: [14, 17], center: [7, 12], rx: 7, ry: 4, frames: 6, fps: 10 },
  l: { size: [20, 21], center: [10, 15], rx: 10, ry: 5, frames: 6, fps: 10 },
} as const

/** Flame tongues: x offset from the pit centre, length, half width, phase, cycles per loop (1 or 2, so the loop closes). */
type Tongue = readonly [ox: number, len: number, wd: number, ph: number, freq: number]
const TONGUES: Readonly<Record<keyof typeof CAMP_FIRE, readonly Tongue[]>> = {
  s: [[-2, 4.2, 1.5, 0.3, 1], [-0.2, 6.4, 2.1, 2.0, 2], [1.8, 4.8, 1.5, 4.1, 1]],
  l: [[-3.2, 5, 1.7, 0, 1], [-1.2, 8.6, 2.3, 1.7, 2], [1.2, 7.4, 2.2, 3.4, 1], [3.3, 4.6, 1.5, 5.1, 2]],
}
/** Rising embers: x offset, frame offset; each climbs over the loop, cooling from yellow to red, gone on its last frame. */
const EMBERS: Readonly<Record<keyof typeof CAMP_FIRE, readonly (readonly [number, number])[]>> = {
  s: [[-2, 0], [1, 2], [2, 4]],
  l: [[-3, 0], [2, 2], [0, 3], [4, 5]],
}

/**
 * A fire pit sunk into the ground with flames on it. Ring (the hit ellipse's edge), far side: grey ash, a 1-2 px
 * charcoal shadow band; near side: the lit earth lip outermost, a dark line inside it. Bed: charcoal with glowing
 * embers and two charred logs crossed. Flames: short tongues rooted in the bed, narrow where they pass the far rim so
 * the ring stays readable all round, swaying and stretching over the loop; embers rising above.
 */
function campfire(size: keyof typeof CAMP_FIRE, frame: number): Sprite {
  const { size: [w, h], center: [cx, cy], rx, ry, frames } = CAMP_FIRE[size]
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
  // embers in the bed, flickering frame to frame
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
    g.set(x0, y0, frame % 3 === 0 ? 'O' : 'R')
    g.set(x1, y1, frame % 3 === 1 ? 'O' : 'R')
  }
  // flames: tongues whose length and sway cycle once or twice per loop
  const t = (frame / frames) * Math.PI * 2
  const heat = new Float32Array(w * h)
  const fy = cy + 0.5
  for (const [ox, len, wd, ph, freq] of TONGUES[size]) {
    const L = len * (1 + 0.22 * Math.sin(t * freq + ph))
    const sway = 0.8 * Math.sin(t + ph * 1.3)
    for (let y = 0; y < h; y++) {
      const k = (fy - (y + 0.5)) / L
      if (k < -0.05 || k > 1) continue
      const xc = cx + ox + sway * k * k * 1.6
      const hw = wd * (1 - k) ** 1.1 * (k < 0.15 ? 0.85 + k : 1)
      for (let x = 0; x < w; x++) {
        const q = Math.abs(x + 0.5 - xc) / Math.max(0.35, hw)
        if (q > 1) continue
        const i = y * w + x
        heat[i] = Math.max(heat[i] ?? 0, (1 - q) * (1 - k * 0.75) + 0.15 * (1 - k))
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
  const flame = (x: number, y: number): boolean => 'wbfeOR'.includes(g.get(x, y)) && (heat[y * w + x] ?? 0) > 0.02
  const rim: [number, number][] = []
  for (let y = 0; y < cy - ry + 1; y++) {
    for (let x = 0; x < w; x++) {
      if (g.get(x, y) !== '.') continue
      if (flame(x - 1, y) || flame(x + 1, y) || flame(x, y + 1)) rim.push([x, y])
    }
  }
  for (const [x, y] of rim) g.set(x, y, 'F')
  // embers rising: each climbs over the loop, cooling as it goes, gone on its last frame
  for (const [ex, e0] of EMBERS[size]) {
    const age = (frame + e0) % frames
    if (age === frames - 1) continue
    const y = Math.round(cy - ry - 1 - age * 1.7)
    const x = Math.round(cx + ex + Math.sin(age * 1.3 + e0) * 0.9)
    if (y >= 0 && g.get(x, y) === '.') g.set(x, y, age < 2 ? 'b' : age < 4 ? 'e' : 'R')
  }
  return sprite(g.rows())
}

// ---------------------------------------------------------------- set

const PATCH_ART: Record<PatchKind, (kind: PatchKind, seed: number) => Sprite> = {
  ruts_m: rutsPatch, ruts_l: rutsPatch, prints: printsPatch,
  straw_m: strawPatch, straw_l: strawPatch,
  ash_m: ashPatch, ash_l: ashPatch, trodden_m: troddenPatch, trodden_l: troddenPatch, trodden_xl: troddenPatch, scorch: scorchPatch,
  damp_m: dampPatch, damp_l: dampPatch,
}

/**
 * Texture keys: `camp_base_{0..9}` (4-9: worn variants for rare clumps), `camp_patch_{kind}`, `camp_decal_{kind}`, `camp_prop_{kind}`, `camp_tent`,
 * `camp_tent_broken`, `camp_fire_{s,l}_{0..5}` (6-frame loops, see `CAMP_FIRE`).
 */
export const SPRITES_CAMP: Readonly<Record<string, Sprite>> = {
  ...Object.fromEntries([0, 1, 2, 3, 4, 5, 6, 7, 8, 9].map((n) => [`camp_base_${n}`, baseTile(n)])),
  ...Object.fromEntries((Object.keys(CAMP_PATCH_SIZES) as PatchKind[]).map((k, i) => [`camp_patch_${k}`, PATCH_ART[k](k, 0xca3 + i * 7177)])),
  ...Object.fromEntries(Object.entries(DECALS).map(([k, rows]) => [`camp_decal_${k}`, sprite(rows)])),
  camp_prop_fence_h: fenceH([2, 0, 3, 1, 0, 2]),
  camp_prop_fence_h2: fenceH([2, 0, 3, 1, 0, 2, 1, 3, 0, 2, 1, 0]),
  camp_prop_fence_v: fenceV(),
  camp_prop_logpile: logPile(),
  camp_prop_boulder: sprite(BOULDER),
  camp_prop_rack: weaponRack(),
  camp_prop_totem: skullTotem(),
  camp_tent: tent(),
  camp_tent_broken: tentBroken(),
  camp_drum: drum([0, 0], 0),
  ...Object.fromEntries(([[0, 0, 0], [1, 1, 1], [-1, 0, 2]] as const).map(([x, y, k], f) => [`camp_drum_beat_${f}`, drum([x, y], k)])),
  camp_drum_broken: drum([0, 1], 0, true),
  ...Object.fromEntries(
    (['s', 'l'] as const).flatMap((s) => Array.from({ length: CAMP_FIRE[s].frames }, (_, f) => [`camp_fire_${s}_${f}`, campfire(s, f)])),
  ),
}
