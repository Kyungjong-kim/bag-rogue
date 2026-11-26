// Fortress arrow tower damage (user-approved 2026-11-26): two damaged frames, the hit chips and the collapse, in place of
// the code-drawn crack lines for towers. Built on the approved tower and broken-tower sprites (same size, pivot, collider).
import type { Sprite } from '../grid'
import { Grid } from './draw'
import { FORTRESS_TOWER, SPRITES_FORTRESS } from './fortress'

const INTACT = SPRITES_FORTRESS[FORTRESS_TOWER.intact.key]
const BROKEN = SPRITES_FORTRESS[FORTRESS_TOWER.broken.key]
if (!INTACT || !BROKEN) throw new Error('tower art missing')
const PALETTE = INTACT.palette
const [TW, TH] = FORTRESS_TOWER.intact.size
/** Rows above the tower body (the pennant) and the drum's geometry, as in `fortress.ts` (`tower`, `towerDrum`). */
const HEAD = 8
const DRUM = { cx: 15, top: 17, base: 43, rx: 10, ry: 4 } as const

const gridOf = (s: Sprite): Grid => {
  const g = new Grid(s.rows[0]?.length ?? 0, s.rows.length)
  s.rows.forEach((row, y) => [...row].forEach((ch, x) => ch !== '.' && g.set(x, y, ch)))
  return g
}
const toSprite = (g: Grid): Sprite => ({ palette: PALETTE, rows: g.rows() })

/** Is sprite pixel (x, y) a mortar joint of the drum (the same courses and staggered joints as `towerDrum`)? */
function drumJoint(x: number, y: number): 'h' | 'v' | null {
  const { cx, top, base, rx, ry } = DRUM
  const yy0 = y - HEAD
  const dx = x + 0.5 - cx
  if (Math.abs(dx) >= rx) return null
  const u = dx / rx
  const arc = Math.sqrt(Math.max(0, 1 - u * u)) * ry
  if (yy0 + 0.5 > base + arc || yy0 < top + 3) return null
  const yy = yy0 - arc - top
  const course = Math.floor(yy / 5)
  const s = (Math.asin(u) / (Math.PI / 2)) * 2.4 + course * 0.5
  if (yy - course * 5 < 1) return 'h'
  return Math.abs(s - Math.round(s)) < 0.09 ? 'v' : null
}

/**
 * A crack that follows the mortar: down a vertical joint, along the course joint to the next staggered vertical joint,
 * down again (a stair of dark joint pixels, each lit on its lower or right side like a sunken line).
 */
function jointCrack(g: Grid, x0: number, y0: number, steps: number, dir: 1 | -1): void {
  let x = x0
  let y = y0
  let side = dir
  // the crack is the darkest ink so it reads over the mortar it follows (the joints are already a step dark)
  const mark = (px: number, py: number, below: boolean): void => {
    g.set(px, py, 'a')
    const [lx, ly] = below ? [px, py + 1] : [px + 1, py]
    if (g.get(lx, ly) !== '.' && g.get(lx, ly) !== 'a') g.set(lx, ly, 'S')
  }
  for (let n = 0; n < steps; n++) {
    // down the vertical joint until the course joint
    let k = 0
    while (k < 6 && drumJoint(x, y + 1) !== 'h' && g.get(x, y + 1) !== '.') {
      mark(x, y, false)
      y++
      k++
    }
    mark(x, y, false)
    // along the course joint to the next vertical joint in the course below
    y++
    let j = 0
    while (j < 7 && !(drumJoint(x, y + 1) === 'v') && g.get(x + side, y) !== '.') {
      mark(x, y, true)
      x += side
      j++
    }
    mark(x, y, true)
    y++
    side = side === 1 ? -1 : 1
  }
}

/** A few dressed blocks gone from the drum: a hollow (far top and left wall dark, the inside deep, the near lip lit). */
function missingBlocks(g: Grid, x0: number, y0: number, w: number, h: number): void {
  for (let y = y0; y < y0 + h; y++) {
    for (let x = x0; x < x0 + w; x++) {
      if (g.get(x, y) === '.' || g.get(x, y) === 'a') continue
      // a stepped, broken outline: the corners stay
      if ((x === x0 || x === x0 + w - 1) && (y === y0 || y === y0 + h - 1)) continue
      const far = y === y0 || x === x0
      g.set(x, y, y === y0 + h - 1 ? 'r' : far ? 'V' : 'p')
    }
  }
  for (let x = x0 + 1; x < x0 + w - 1; x++) if (g.get(x, y0 + h) !== '.' && g.get(x, y0 + h) !== 'a') g.set(x, y0 + h, 'P')
}

/** Clears the sprite pixels of a front merlon and leaves its stub (the rim showing where it broke off). */
function breakMerlon(g: Grid, x0: number, x1: number, yTop: number, yStub: number): void {
  for (let y = yTop; y < yStub; y++) for (let x = x0; x <= x1; x++) g.set(x, y, '.')
  for (let x = x0; x <= x1; x++) if (g.get(x, yStub) !== '.') g.set(x, yStub, 'S')
}

/** Re-outline the art's empty edges (after cutting pieces away). */
function reoutline(g: Grid): void {
  const add: [number, number][] = []
  for (let y = 0; y < g.h; y++) {
    for (let x = 0; x < g.w; x++) {
      if (g.get(x, y) !== '.') continue
      const n = [g.get(x - 1, y), g.get(x + 1, y), g.get(x, y - 1), g.get(x, y + 1)]
      if (n.some((c) => c !== '.' && c !== 'a' && c !== 'u' && c !== 'r')) add.push([x, y])
    }
  }
  for (const [x, y] of add) if (y < g.h - 5) g.set(x, y, 'a')
}

/** 60 % HP: one crack stepping down the mortar of the drum's lit side, a chipped merlon corner. */
function damaged60(): Sprite {
  const g = gridOf(INTACT)
  jointCrack(g, 19, HEAD + 22, 3, -1)
  g.set(9, HEAD + 6, '.')
  g.set(9, HEAD + 7, 'S')
  reoutline(g)
  return toSprite(g)
}

/**
 * 30 % HP: two mortar cracks, a front merlon knocked off, a few blocks gone from the drum (a hollow), the hanging
 * banner torn short and hanging askew, the pennant torn.
 */
function damaged30(): Sprite {
  const g = gridOf(INTACT)
  jointCrack(g, 19, HEAD + 22, 4, -1)
  jointCrack(g, 9, HEAD + 27, 2, 1)
  missingBlocks(g, 15, HEAD + 31, 6, 4)
  breakMerlon(g, 20, 23, HEAD + 4, HEAD + 8)
  // the banner (x 5-7, rows 14-23 of the body) torn short, its tail pulled one px right
  for (let y = HEAD + 20; y <= HEAD + 23; y++) for (let x = 5; x <= 7; x++) g.set(x, y, '.')
  for (const [x, y, ch] of [[6, HEAD + 20, 'k'], [7, HEAD + 20, 'y'], [7, HEAD + 21, 'k']] as const) g.set(x, y, ch)
  // the pennant torn: its tip gone, a hole in it
  for (let y = 1; y <= 7; y++) for (let x = 10; x <= 14; x++) g.set(x, y, '.')
  g.set(8, 3, '.')
  reoutline(g)
  // a few fallen chips at the foot
  for (const [x, y, ch] of [[24, TH - 4, 's'], [25, TH - 4, 'P'], [4, TH - 3, 's']] as const) if (g.get(x, y) === '.' || g.get(x, y) === 'u') g.set(x, y, ch)
  return toSprite(g)
}

/**
 * The hit: a puff where the shot landed (pivot = the hit point, 16 × 14) — two to four 1-2 px stone chips knocked out,
 * arcing up and falling, and a small grey dust puff that fades; 6 frames at 24 fps (0.25 s), quiet enough to repeat.
 */
export const TOWER_HIT = { size: [16, 14], pivot: [8, 8], frames: 6, fps: 24 } as const
function hitFrame(f: number): Sprite {
  const [W, H] = TOWER_HIT.size
  const [px, py] = TOWER_HIT.pivot
  const g = new Grid(W, H)
  const t = f / (TOWER_HIT.frames - 1)
  // dust: a few pale clusters, spreading and thinning out
  const dust: readonly (readonly [number, number])[] = [[-2, -1], [1, -2], [2, 0], [-1, 1], [0, -1]]
  dust.forEach(([dx, dy], i) => {
    if (i >= dust.length - Math.floor(t * dust.length)) return
    const s = 1 + t * 2
    // QA 24: a touch denser dust, in pairs, so it reads on the grey tower
    const x = Math.round(px + dx * s)
    const y = Math.round(py + dy * s)
    g.set(x, y, t < 0.4 ? 'S' : 'P')
    if (t < 0.6) g.set(x + 1, y, 'P')
  })
  // chips: four 2 px stones, lit and dark mixed so they read against the grey drum, flung up and out, falling back
  // (the last frame lets them drop out of the box); each chip a lit top pixel over a dark one
  const chips: readonly (readonly [number, number, string, string])[] = [[-6, -9, 'S', 'r'], [5, -11, 'P', 'p'], [7, -6, 'S', 'r'], [-4, -5, 'p', 'a']]
  for (const [vx, vy, top, under] of chips) {
    const x = Math.round(px + vx * t)
    const y = Math.round(py + vy * t + 22 * t * t)
    g.set(x, y, top)
    g.set(x + 1, y, top)
    g.set(x, y + 1, under)
    g.set(x + 1, y + 1, under)
  }
  return toSprite(g)
}

/**
 * The collapse (0.5 s, 9 frames at 18 fps, pivot = bottom centre of a 44 × 64 box, the tower's own pivot): the top
 * crumbles first and the break line runs down the drum to the broken stump's height, blocks tumbling down and out,
 * a dust cloud swelling round the foot; the last frame is the approved broken tower with the dust settling.
 */
export const TOWER_COLLAPSE = { size: [44, 64], pivot: [22, 64], frames: 9, fps: 18 } as const
function collapseFrame(f: number): Sprite {
  const [W, H] = TOWER_COLLAPSE.size
  const g = new Grid(W, H)
  const t = f / (TOWER_COLLAPSE.frames - 1)
  const ox = Math.round(W / 2 - TW / 2)
  const oy = H - TH
  if (f < TOWER_COLLAPSE.frames - 1) {
    // the standing part: everything below a break line that sinks from the top and, by the frame before the last,
    // lies exactly on the broken tower's own jagged outline (so the last frame takes over without a jump)
    const [bw, bh] = FORTRESS_TOWER.broken.size
    const bx = Math.round(W / 2 - bw / 2)
    const brokenTop = (X: number): number => {
      const c = X - bx
      const y = BROKEN.rows.findIndex((row) => (row[c] ?? '.') !== '.')
      return c < 0 || c >= bw || y < 0 ? H : H - bh + y
    }
    const p = Math.min(1, f / (TOWER_COLLAPSE.frames - 2))
    const ease = p * p * (3 - 2 * p)
    const cut = (x: number): number => Math.round((brokenTop(ox + x) - oy) * ease + Math.sin(x * 1.3) * 2 * (1 - ease))
    INTACT.rows.forEach((row, y) => [...row].forEach((ch, x) => {
      if (ch === '.' || y < cut(x)) return
      g.set(ox + x, oy + y, y === cut(x) && ch !== 'a' ? 'S' : ch)
    }))
  } else {
    const [bw, bh] = FORTRESS_TOWER.broken.size
    const bx = Math.round(W / 2 - bw / 2)
    BROKEN.rows.forEach((row, y) => [...row].forEach((ch, x) => ch !== '.' && g.set(bx + x, H - bh + y, ch)))
  }
  // blocks tumbling down and out from where the top was
  const blocks: readonly (readonly [number, number, number])[] = [[-9, 4, -14], [6, 2, 12], [-3, 10, -6], [10, 14, 16], [0, 6, 4]]
  if (f > 0 && f < TOWER_COLLAPSE.frames - 1) {
    for (const [sx, sy, vx] of blocks) {
      const x = Math.round(W / 2 + sx + vx * t)
      const y = Math.round(oy + sy + 70 * t * t)
      if (y > H - 4) continue
      for (const [dx, dy, ch] of [[0, 0, 'S'], [1, 0, 'P'], [2, 0, 't'], [0, 1, 't'], [1, 1, 's'], [2, 1, 'r']] as const) g.set(x + dx, y + dy, ch)
      for (const [dx, dy] of [[-1, 0], [-1, 1], [3, 0], [3, 1], [0, -1], [1, -1], [2, -1], [0, 2], [1, 2], [2, 2]] as const) if (g.get(x + dx, y + dy) === '.') g.set(x + dx, y + dy, 'a')
    }
  }
  // dust: pale clusters in a widening ring round the foot, thinning in the last frames
  const n = 14
  for (let i = 0; i < n; i++) {
    if (f === 0 || (t > 0.7 && i % 2 === 1)) continue
    const a = (i / n) * Math.PI * 2
    const rx = 8 + t * 12
    const x = Math.round(W / 2 + Math.cos(a) * rx)
    const y = Math.round(H - 5 + Math.sin(a) * rx * 0.3)
    for (const [dx, dy] of [[0, 0], [1, 0], [0, -1]] as const) if (g.get(x + dx, y + dy) === '.') g.set(x + dx, y + dy, t < 0.5 ? 'P' : 'u')
  }
  return toSprite(g)
}

/** Texture keys: `fortress_tower_d60` / `_d30`, `fortress_tower_hit_{0..5}`, `fortress_tower_collapse_{0..8}`. */
export const SPRITES_TOWER_DAMAGE: Readonly<Record<string, Sprite>> = {
  fortress_tower_d60: damaged60(),
  fortress_tower_d30: damaged30(),
  ...Object.fromEntries(Array.from({ length: TOWER_HIT.frames }, (_, f) => [`fortress_tower_hit_${f}`, hitFrame(f)])),
  ...Object.fromEntries(Array.from({ length: TOWER_COLLAPSE.frames }, (_, f) => [`fortress_tower_collapse_${f}`, collapseFrame(f)])),
}
