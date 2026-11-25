import { createRandom } from '../../../core/rng'
import type { Palette, Sprite } from '../grid'
import { PALETTE_0X72 as C } from '../gen/0x72'
import { Grid, at, blobMask, ellipse, int, maskOf, n4, type Mask } from './draw'

/**
 * 늪지대 (bog) floor assets, by layer (spec §8), 0x72 palette only. Assets for review: nothing places them yet.
 * The ground is a calm cool slate so the brown mud puddles, the green poison pool and the green enemies stay clear.
 *
 * a outline · J ground · w/I/R cool darks · Z/h/g/l/m moss and leaf greens · X/W/q/n/o/D muck and dead wood ·
 * L/v/z/M rotten wood and cattail browns · s/c/j stone · u/k water light · p/e lily flower
 */
const P: Palette = {
  a: C.a, J: C.J, w: C.w, I: C.I, R: C.R,
  Z: C.Z, h: C.Y, g: C.Q, l: C.l, m: C.m,
  X: C.X, W: C.W, q: C.q, n: C.n, o: C.o, D: C.D,
  L: C.L, v: C['$'], z: C.z, M: C.M,
  s: C.P, c: C.S, j: C['#'],
  u: C['7'], k: C.g, p: C.C, e: C.c,
}

const sprite = (rows: readonly string[]): Sprite => ({ palette: P, rows: [...rows] })

// ---------------------------------------------------------------- layer 1: ground

/** Faint marks: a moss speck, a moss speck over a wet dark, a lone wet dark. All 1 px inside the tile, so tiles are seamless. */
const BASE_MARKS: readonly (readonly string[])[] = [['Z'], ['Z', 'w'], ['ZZ', 'wJ'], ['w'], ['I']]

function baseTile(n: number): Sprite {
  const r = createRandom(0xb0c + n * 7919)
  const g = new Grid(16, 16, 'J')
  const marks = [5, 4, 3, 2][n] ?? 3
  const used: [number, number][] = []
  for (let i = 0, tries = 0; i < marks && tries < 60; tries++) {
    const art = BASE_MARKS[int(r, 0, BASE_MARKS.length - 1)] ?? ['w']
    const w = art[0]?.length ?? 1
    const x = int(r, 1, 15 - w)
    const y = int(r, 1, 15 - art.length)
    if (used.some(([ux, uy]) => Math.abs(ux - x) < 4 && Math.abs(uy - y) < 4)) continue
    used.push([x, y])
    art.forEach((row, dy) => [...row].forEach((ch, dx) => g.set(x + dx, y + dy, ch)))
    i++
  }
  return sprite(g.rows())
}

// ---------------------------------------------------------------- layer 2: patches

export const BOG_PATCH_SIZES = {
  moss_m: [40, 24], moss_l: [64, 36],
  muck_m: [36, 20], muck_l: [56, 30],
  pool_s: [32, 18], pool_m: [48, 26], pool_l: [72, 38],
} as const
type PatchKind = keyof typeof BOG_PATCH_SIZES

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
  return sprite(g.rows())
}

/** Wet muck: near-black mud with short wet glints, its far lip in shadow and moss crumbs on the rim. */
function muckPatch(kind: PatchKind, seed: number): Sprite {
  const [w, h] = BOG_PATCH_SIZES[kind]
  const r = createRandom(seed)
  const m = blobMask(r, w, h, 2)
  const g = new Grid(w, h)
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if (!at(m, x, y)) continue
      const edge = n4(m, x, y) < 4
      g.set(x, y, !at(m, x, y - 1) ? 'I' : edge ? (r() < 0.35 ? 'Z' : 'W') : 'X')
    }
  }
  // glints: short horizontal runs of a lighter wet brown
  for (let i = 0; i < (w * h) / 35; i++) {
    const x = int(r, 2, w - 5)
    const y = int(r, 2, h - 3)
    const len = int(r, 2, 3)
    if (![...Array(len).keys()].every((k) => n4(m, x + k, y) === 4 && n4(m, x + k, y - 1) === 4)) continue
    // most glints are dull wet mud, some catch the sky
    const sky = r() < 0.35
    for (let k = 0; k < len; k++) g.set(x + k, y, sky ? (k === 0 ? 'u' : 'w') : k === 0 ? 'q' : 'W')
  }
  // moss crumbs just outside the rim, in pairs
  for (let y = 1; y < h - 1; y++) {
    for (let x = 1; x < w - 2; x++) {
      if (at(m, x, y) || n4(m, x, y) === 0 || at(m, x + 1, y) || r() > 0.18) continue
      g.set(x, y, 'Z')
      g.set(x + 1, y, r() < 0.5 ? 'h' : 'Z')
    }
  }
  return sprite(g.rows())
}

/** Standing water: a muck bank, the far band of water in the bank's shadow, dark water with horizontal reflections. */
function poolPatch(kind: PatchKind, seed: number): Sprite {
  const [w, h] = BOG_PATCH_SIZES[kind]
  const r = createRandom(seed)
  const bank = blobMask(r, w, h, 1)
  const water: Mask = maskOf(w, h, (x, y) => at(bank, x, y) && n4(bank, x, y) === 4 && at(bank, x, y - 1) && at(bank, x, y - 2) && at(bank, x - 1, y) && at(bank, x + 1, y) && at(bank, x, y + 1) && at(bank, x - 2, y) && at(bank, x + 2, y))
  const g = new Grid(w, h)
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if (!at(bank, x, y)) continue
      if (!at(water, x, y)) g.set(x, y, !at(bank, x, y - 1) ? 'I' : r() < 0.25 ? 'Z' : 'X')
      else g.set(x, y, !at(water, x, y - 1) || !at(water, x, y - 2) ? 'R' : 'w')
    }
  }
  // reflections: a few horizontal streaks, longer in bigger pools, and a rare bright glint
  for (let i = 0; i < (w * h) / 110; i++) {
    const x = int(r, 2, w - 7)
    const y = int(r, 3, h - 3)
    const len = int(r, 2, Math.max(3, Math.round(w / 12)))
    if (![...Array(len).keys()].every((k) => g.get(x + k, y) === 'w' && g.get(x + k, y - 1) !== 'u' && g.get(x + k, y + 1) !== 'u')) continue
    for (let k = 0; k < len; k++) g.set(x + k, y, 'u')
    if (len >= 3 && r() < 0.4) g.set(x, y, 'k')
  }
  return sprite(g.rows())
}

// ---------------------------------------------------------------- layer 3: decals

/** Walkable scatter, without the #222222 outline that marks obstacles. Roots sit in a wet dark. */
const DECALS: Readonly<Record<string, readonly string[]>> = {
  reed_a: [
    '.l...',
    '.h..l',
    '.h..h',
    'lh.hZ',
    'hZ.hZ',
    'hZ.hZ',
    'hZhZ.',
    '.ZhZ.',
    '.www.',
  ],
  reed_b: [
    '...l...',
    '...h..l',
    '..lh.hZ',
    '..hh.h.',
    '..hZ.h.',
    'l.hZ.h.',
    'h.hZhZ.',
    'hZhZhZ.',
    '.hZhZ..',
    '.ZhZZ..',
    '.wwww..',
  ],
  cattail_a: [
    '..l..',
    '..h..',
    '.Mv..',
    '.vz..',
    '.vz..',
    '.zz.l',
    '..h.h',
    '..h.h',
    '.lhhZ',
    '.hZhZ',
    '.ZhZ.',
    '.www.',
  ],
  cattail_b: [
    '.l.....',
    '.h...l.',
    'Mv...h.',
    'vz..Mv.',
    'vz..vz.',
    'zz..vz.',
    '.h..zz.',
    '.h...h.',
    '.hl..h.',
    '.hhlhZ.',
    '.hZhZ..',
    '.ZhZZ..',
    '.wwww..',
  ],
  grass_swamp: [
    '.h...h.',
    '.h.h.Zh',
    'hZ.hZh.',
    'ZhZhZZ.',
    '.wwwww.',
  ],
  moss_a: [
    '.hhh...',
    'hhZhhh.',
    'ZZhZZhh',
    '.wwZZw.',
  ],
  moss_b: [
    '..hh..hh..',
    '.hhZhhhZh.',
    'hZZhZZhZZh',
    'ZZwZZZZwZZ',
    '.wwwwwwww.',
  ],
  mushroom_pale: [
    '.DDD.',
    'DcDDo',
    'oooon',
    '..D..',
    '.wDw.',
  ],
  mushrooms_brown: [
    '.MM.....',
    'MvvM.MM.',
    'zzzz.vvM',
    '.D..zzzz',
    '.D...D..',
    '.ww..ww.',
  ],
  lilypad_a: [
    '.llm.l.',
    'lllllgl',
    'gglgggg',
    '.ZZZZZ.',
  ],
  lilypad_b: [
    '...pe....',
    '.llpplll.',
    'lllglllgl',
    'gglgggggg',
    '.ZZZZZZZ.',
  ],
  twig_dead: [
    '......o.',
    'onnnqnqn',
    '.qq..q..',
  ],
  branch_dead: [
    '........o..',
    '..o....on..',
    '.onnnonnq..',
    'onqqnqqq.nq',
    '.qq.....qq.',
  ],
}

// ---------------------------------------------------------------- layer 4: obstacles

/** A straight limb from (x0, y0) to (x1, y1), its thickness tapering from t0 to t1. */
type Limb = readonly [x0: number, y0: number, x1: number, y1: number, t0: number, t1: number]

/**
 * Dead wood from limbs: lit on the left and top (pale grey-brown), dark on the right, bark streaks on thick parts,
 * selective outline (dark brown on the lit side, #222222 elsewhere), and moss hanging in strands under the branches.
 */
function deadWood(g: Grid, limbs: readonly Limb[], seed: number, mossAbove: number): void {
  const r = createRandom(seed)
  const wood = maskOf(g.w, g.h, () => false)
  for (const [x0, y0, x1, y1, t0, t1] of limbs) {
    const len = Math.hypot(x1 - x0, y1 - y0)
    for (let s = 0; s <= len; s += 0.25) {
      const t = len === 0 ? 0 : s / len
      const cx = x0 + (x1 - x0) * t
      const cy = y0 + (y1 - y0) * t
      const rad = (t0 + (t1 - t0) * t) / 2
      for (let y = Math.floor(cy - rad - 1); y <= cy + rad + 1; y++) {
        for (let x = Math.floor(cx - rad - 1); x <= cx + rad + 1; x++) {
          if (Math.hypot(x + 0.5 - cx, y + 0.5 - cy) <= rad && wood[y] && x >= 0 && x < g.w) wood[y][x] = true
        }
      }
    }
  }
  const isWood = (x: number, y: number): boolean => at(wood, x, y)
  for (let y = 0; y < g.h; y++) {
    for (let x = 0; x < g.w; x++) {
      if (!isWood(x, y)) continue
      const left = !isWood(x - 1, y)
      const right = !isWood(x + 1, y)
      const top = !isWood(x, y - 1)
      const thick = isWood(x - 2, y) && isWood(x + 2, y)
      g.set(x, y, right ? 'q' : left || (top && !right) ? 'o' : thick && (x * 3 + Math.floor(y / 2)) % 5 === 0 ? 'q' : 'n')
    }
  }
  // moss on the upper side of limbs, in small clumps
  for (let y = 1; y < mossAbove; y++) {
    for (let x = 1; x < g.w - 1; x++) {
      if (isWood(x, y) && !isWood(x, y - 1) && r() < 0.3) {
        g.set(x, y, 'h')
        if (isWood(x + 1, y) && !isWood(x + 1, y - 1)) g.set(x + 1, y, 'Z')
      }
    }
  }
  // outline, then strands of hanging moss below branch undersides
  for (let y = 0; y < g.h; y++) {
    for (let x = 0; x < g.w; x++) {
      if (isWood(x, y) || !(isWood(x - 1, y) || isWood(x + 1, y) || isWood(x, y - 1) || isWood(x, y + 1))) continue
      const litSide = (isWood(x + 1, y) || isWood(x, y + 1)) && !isWood(x - 1, y) && !isWood(x, y - 1)
      g.set(x, y, litSide ? 'L' : 'a')
    }
  }
  for (let x = 1; x < g.w - 1; x++) {
    for (let y = 2; y < mossAbove; y++) {
      if (!(isWood(x, y - 1) && !isWood(x, y) && g.get(x, y) === 'a') || r() > 0.4) continue
      const len = int(r, 2, 5)
      for (let k = 1; k <= len && !isWood(x, y + k); k++) g.set(x, y + k, k === len ? 'Z' : k === 1 ? 'h' : r() < 0.5 ? 'h' : 'Z')
      break
    }
  }
}

function deadTree(): Sprite {
  const g = new Grid(28, 38)
  ellipse(g, 14, 36.8, 9, 1.6, 'X')
  deadWood(
    g,
    [
      [14, 36, 13.5, 20, 6, 4.5],
      [13.5, 20, 12.5, 11, 4.5, 3],
      [13, 22, 5, 13, 3, 1.5],
      [7, 15, 3, 9, 1.6, 1],
      [13.5, 19, 22, 12, 3, 1.5],
      [20, 13, 24, 7, 1.5, 1],
      [21, 13, 25.5, 14.5, 1.3, 1],
      [12.5, 11, 9.5, 3, 2.5, 1],
      [12.8, 12, 16.5, 4, 2, 1],
      [15.5, 6, 18.5, 2, 1.3, 1],
      [14, 35, 8.5, 37, 2.2, 1.2],
      [15, 35, 20.5, 37, 2.2, 1.2],
    ],
    0xdead,
    26,
  )
  return sprite(g.rows())
}

function deadTreeSmall(): Sprite {
  const g = new Grid(20, 28)
  ellipse(g, 10, 26.8, 7, 1.4, 'X')
  deadWood(
    g,
    [
      [10, 26, 10, 14, 4.2, 3],
      [10, 15, 4, 8, 2.4, 1],
      [5.5, 9.5, 2.5, 6.5, 1.3, 1],
      [10, 14, 16, 6, 2.4, 1],
      [14.8, 7.5, 18, 8.5, 1.2, 1],
      [10, 14, 9, 3, 2, 1],
      [10, 25, 6, 27, 1.8, 1.1],
      [10.5, 25, 14.5, 27, 1.8, 1.1],
    ],
    0xb06,
    18,
  )
  return sprite(g.rows())
}

/** Boulder with a moss cap: moss on the lit top (dark-moss outline there), bare faceted stone below. */
const ROCK_MOSS = [
  '................',
  '......ZZZZZ.....',
  '....ZZhhhlhZa...',
  '...ZhhlhhhhcZa..',
  '..ZhhhhhZccssja.',
  '.jZhhZZccssssja.',
  '.asZZssssssjjja.',
  'asssZsssssjjjJa.',
  'asssssssjjjjJJa.',
  'aJssssjjjjjJJa..',
  '.XaaaaaaaaaaaX..',
  '..XXXXXXXXXXX...',
]

/** Rotting log on its side: moss along the top, pale rotten heartwood at the broken end. */
const LOG_ROT = [
  '........................',
  '...ZZZZZ......ZZZ.......',
  '..ZhhlhhZZZZZZhlhZZZa...',
  '.ZhhhhhhhhhhhhhhhhhhZqa.',
  'aZZhZZZZZZhZZZZZZZZZqDqa',
  'aonnnqnnnnnnqnnnnnnqDoDa',
  'anqnnnnnqnnnnnqnnnnnqDqa',
  'aqqqqnqqqqqqnqqqqqqqqqa.',
  '.aaaaaaaaaaaaaaaaaaaaaa.',
  '..XXXXXXXXXXXXXXXXXXXX..',
]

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
  'aonaaonnaanqqa',
  '.aaXXaaaaXXaa.',
  '..XXXXXXXXXX..',
]

/** Obstacle kinds: sprite size and footprint collider (relative to the pivot, the sprite's bottom centre). */
export const BOG_PROPS = {
  deadtree: { size: [28, 38], collider: { dx: 0, dy: -4, r: 5 } },
  deadtree_s: { size: [20, 28], collider: { dx: 0, dy: -3, r: 4 } },
  rock_moss: { size: [16, 12], collider: { dx: 0, dy: -6, r: 7 } },
  log_rot: { size: [24, 10], collider: { dx: 0, dy: -4, r: 6 } },
  stump_old: { size: [14, 11], collider: { dx: 0, dy: -5, r: 6 } },
} as const

// ---------------------------------------------------------------- set

const PATCH_ART: Record<PatchKind, (kind: PatchKind, seed: number) => Sprite> = {
  moss_m: mossPatch, moss_l: mossPatch, muck_m: muckPatch, muck_l: muckPatch, pool_s: poolPatch, pool_m: poolPatch, pool_l: poolPatch,
}

/** Texture keys: `bog_base_{0..3}`, `bog_patch_{kind}`, `bog_decal_{kind}`, `bog_prop_{kind}`. */
export const SPRITES_BOG: Readonly<Record<string, Sprite>> = {
  ...Object.fromEntries([0, 1, 2, 3].map((n) => [`bog_base_${n}`, baseTile(n)])),
  ...Object.fromEntries((Object.keys(BOG_PATCH_SIZES) as PatchKind[]).map((k, i) => [`bog_patch_${k}`, PATCH_ART[k](k, 0xb09 + i * 7177)])),
  ...Object.fromEntries(Object.entries(DECALS).map(([k, rows]) => [`bog_decal_${k}`, sprite(rows)])),
  bog_prop_deadtree: deadTree(),
  bog_prop_deadtree_s: deadTreeSmall(),
  bog_prop_rock_moss: sprite(ROCK_MOSS),
  bog_prop_log_rot: sprite(LOG_ROT),
  bog_prop_stump_old: sprite(STUMP_OLD),
}
