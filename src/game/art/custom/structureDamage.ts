// Structure damage (user-approved 2026-11-26): damage frames (60 % / 30 %), a hit puff and a collapse for the camp tent
// and war drum, the dungeon living tombstone and coffin, the cursed candelabrum and the hell altar, in the approved
// tower's way (the fortress tower has its own, `towerDamage.ts`). `BattleWorld` plays them.
import type { Sprite } from '../grid'
import { Grid } from './draw'
import { SPRITES_CAMP } from './camp'
import { SPRITES_DUNGEON } from './dungeon'
import { SPRITES_HELL } from './hell'

type Edit = readonly [x: number, y: number, ch: string]

const gridOf = (s: Sprite): Grid => {
  const g = new Grid(s.rows[0]?.length ?? 0, s.rows.length)
  s.rows.forEach((row, y) => [...row].forEach((ch, x) => ch !== '.' && g.set(x, y, ch)))
  return g
}

/**
 * A structure's damage: `frames` are its intact keys (animated ones change every frame alike), `broken` its approved
 * wreck; `d60` / `d30` the pixel edits (a dot clears a pixel; the outline is redrawn round cuts), `chips` the material
 * colours knocked off on a hit (2 lit, 1 dark), `dust` two pale tones.
 */
interface StructureDamage {
  name: string
  frames: readonly string[]
  broken: string
  d60: readonly Edit[]
  d30: readonly Edit[]
  chips: readonly [string, string, string]
  dust: readonly [string, string]
}

/** A crack as edits: the dark line (`dark`), each pixel lit on the side away from the light (`lip`) where that is art. */
const crack = (pts: readonly (readonly [number, number])[], dark: string, lip: string): Edit[] =>
  pts.flatMap(([x, y], i) => {
    const next = pts[i + 1]
    const down = next ? next[1] > y && next[0] === x : false
    return [[x, y, dark] as const, (down ? [x + 1, y, lip] : [x, y + 1, lip]) as Edit]
  })
const cut = (x0: number, y0: number, x1: number, y1: number): Edit[] => {
  const out: Edit[] = []
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) out.push([x, y, '.'])
  return out
}

const tent: StructureDamage = {
  name: '천막',
  frames: ['camp_tent'],
  broken: 'camp_tent_broken',
  // 60 %: a tear in the hide on the lit side (dark slit, pale torn edge) and a seam bursting open down the front
  d60: [
    ...crack([[8, 22], [9, 23], [9, 24], [10, 25], [10, 26], [11, 27], [11, 28], [12, 29]], 'X', 'h'),
    ...[[9, 22], [10, 24], [11, 26]].map(([x, y]) => [x ?? 0, y ?? 0, 'X'] as const),
    ...crack([[15, 14], [15, 15], [15, 16], [16, 17], [16, 18], [16, 19]], 'L', 'h'),
  ],
  // 30 %: a big tear (the dark inside showing, a flap hanging), the seam split further, the left pole knocked askew
  // with its bone tip fallen to the ground
  d30: [
    // a gash torn open down the lit side: the dark inside, a pale torn edge on its left, the flap folded out below
    ...(() => {
      const out: Edit[] = []
      for (let y = 21; y <= 31; y++) {
        const x0 = Math.round(9 + (y - 21) * 0.35)
        const w = Math.min(4, 1 + Math.floor((y - 21) / 2))
        for (let x = x0; x < x0 + w; x++) out.push([x, y, y > 28 ? 'L' : 'X'])
        out.push([x0 - 1, y, 'h'])
      }
      return out
    })(),
    [7, 32, 'n'], [8, 32, 'N'], [9, 32, 'n'],
    ...crack([[15, 13], [15, 14], [15, 15], [15, 16], [16, 17], [16, 18], [16, 19], [17, 20]], 'L', 'h'),
    ...cut(14, 0, 16, 2), [15, 1, '.'], [14, 3, 'a'], [15, 2, 'a'],
    [2, 34, 'o'], [3, 34, 'a'], [2, 33, 'a'],
  ],
  chips: ['M', 'h', 'k'],
  dust: ['o', 'n'],
}

const drum: StructureDamage = {
  name: '북',
  frames: ['camp_drum'],
  broken: 'camp_drum_broken',
  // 60 %: a split in the drumhead
  d60: crack([[9, 7], [10, 7], [11, 8], [12, 8], [13, 8]], 'X', 'h'),
  // 30 %: the head burst open (the dark inside, ragged hide), a crack down the shell's hoop
  d30: [
    ...[[8, 6], [9, 6], [10, 6], [11, 7], [12, 7], [9, 7], [10, 7], [11, 6], [13, 7], [10, 8], [11, 8], [12, 8]].map(([x, y]) => [x ?? 0, y ?? 0, 'X'] as const),
    [8, 7, 'v'], [13, 8, 'v'], [12, 6, 'v'],
    ...crack([[17, 10], [17, 11], [16, 12], [16, 13], [17, 14], [17, 15]], 'a', 'h'),
  ],
  chips: ['v', 'M', 'q'],
  dust: ['o', 'n'],
}

const tombstone: StructureDamage = {
  name: '살아있는 비석',
  frames: ['dungeon_tomb_tombstone_0', 'dungeon_tomb_tombstone_1'],
  broken: 'dungeon_tomb_tombstone_broken',
  // 60 %: a chipped top rim and a stone crack on the shaded side, off the green-lit split
  d60: [[10, 2, 'a'], [10, 3, 'r'], ...crack([[3, 9], [4, 10], [4, 11], [3, 12]], 'p', 'P')],
  // 30 %: the top corner broken away, a second crack, a chip off the base
  d30: [...cut(3, 1, 5, 2), [3, 3, 'a'], [4, 3, 'a'], [2, 3, 'a'], [5, 2, 'a'], ...crack([[3, 8], [4, 9], [4, 10], [3, 11], [3, 12], [4, 13]], 'p', 'P'), ...crack([[11, 13], [11, 14], [12, 15]], 'a', 's'), [13, 16, '.'], [13, 17, 'a']],
  chips: ['P', 't', 'r'],
  dust: ['t', 'P'],
}

const coffin: StructureDamage = {
  name: '살아있는 관',
  frames: ['dungeon_tomb_coffin_0', 'dungeon_tomb_coffin_1'],
  broken: 'dungeon_tomb_coffin_broken',
  // 60 %: a lid plank split (wood, so the chips are wood too)
  d60: crack([[3, 4], [4, 4], [5, 4], [6, 5], [7, 5]], 'L', 'T'),
  // 30 %: the split run on, the lid's foot corner broken off, a board end splintered
  d30: [...crack([[3, 4], [4, 4], [5, 4], [6, 5], [7, 5], [8, 5], [9, 6]], 'L', 'T'), ...cut(1, 2, 2, 3), [1, 4, 'a'], [2, 4, 'a'], [0, 3, 'a'], ...crack([[21, 10], [22, 9], [23, 10]], 'L', 'd')],
  chips: ['d', 'T', 'L'],
  dust: ['t', 'o'],
}

const candelabrum: StructureDamage = {
  name: '저주 촛대',
  frames: ['dungeon_candelabrum_0', 'dungeon_candelabrum_1', 'dungeon_candelabrum_2'],
  broken: 'dungeon_candelabrum_out',
  // 60 % (QA 24: it read as intact): a wider crack splitting the foot, notching its outline, a lit lip under it, and
  // the left branch knocked 1 px askew (`tilt`)
  d60: [...crack([[4, 24], [5, 24], [5, 25], [6, 25], [7, 26]], 'a', 'P'), [3, 25, 'a'], [8, 26, 'P'], [4, 25, 'P']],
  // 30 %: the foot crack and the right branch snapped off the bar (it droops 3 px, a gap at the break; its candle burns on)
  d30: [...crack([[5, 24], [6, 25], [7, 25]], 'a', 'P'), [11, 11, '.'], [11, 10, '.'], [10, 11, 'a']],
  chips: ['P', 's', 'p'],
  dust: ['s', 'P'],
}

const altar: StructureDamage = {
  name: '악마 제단',
  frames: ['hell_altar_0', 'hell_altar_1'],
  broken: 'hell_altar_broken',
  // 60 %: a crack across the slab (black split, lit lip on the basalt below it)
  d60: crack([[18, 18], [19, 19], [20, 20], [21, 20], [22, 21], [23, 22], [24, 22]], 'D', 'H'),
  // 30 %: the crack opened into a split, a chip off the slab's front rim, a second crack in the plinth
  d30: [
    ...crack([[18, 18], [19, 19], [20, 20], [21, 20], [22, 21], [23, 22], [24, 22], [24, 23], [25, 24], [25, 25], [26, 26], [26, 27], [27, 28]], 'D', 'H'),
    ...[[19, 18], [20, 19], [21, 19], [22, 20], [23, 21]].map(([x, y]) => [x ?? 0, y ?? 0, 'K'] as const),
    [30, 16, '.'], [31, 16, '.'], [30, 17, 'a'], [31, 17, 'a'],
    ...crack([[13, 29], [14, 30], [14, 31]], 'D', 'G'),
  ],
  chips: ['H', 'G', 'K'],
  dust: ['t', 's'],
}

export const STRUCTURES: readonly StructureDamage[] = [tent, drum, tombstone, coffin, candelabrum, altar]

const SPRITES: Readonly<Record<string, Sprite>> = { ...SPRITES_CAMP, ...SPRITES_DUNGEON, ...SPRITES_HELL }
const art = (key: string): Sprite => {
  const s = SPRITES[key]
  if (!s) throw new Error(`${key} missing`)
  return s
}

/** The candelabrum's snapped branch: the right arm's group (x 12-16, rows 0-11) drops 3 px. */
function droop(g: Grid): void {
  const moved: Edit[] = []
  for (let y = 11; y >= 0; y--) for (let x = 12; x <= 16; x++) if (g.get(x, y) !== '.') moved.push([x, y, g.get(x, y)])
  for (const [x, y] of moved) g.set(x, y, '.')
  for (const [x, y, ch] of moved) g.set(x, y + 3, ch)
}

/** The candelabrum's knocked branch at 60 %: the left arm's group (x 0-4, rows 0-9) sags 1 px. */
function tilt(g: Grid): void {
  const moved: Edit[] = []
  for (let y = 9; y >= 0; y--) for (let x = 0; x <= 4; x++) if (g.get(x, y) !== '.') moved.push([x, y, g.get(x, y)])
  for (const [x, y] of moved) g.set(x, y, '.')
  for (const [x, y, ch] of moved) g.set(x, y + 1, ch)
}

function applyEdits(s: Sprite, edits: readonly Edit[], extra?: (g: Grid) => void): Sprite {
  const g = gridOf(s)
  extra?.(g)
  for (const [x, y, ch] of edits) {
    if (ch === '.') g.set(x, y, '.')
    // never paint onto empty floor, except a fallen piece or an outline pixel the edit asks for
    else if (g.get(x, y) !== '.' || ch === 'a' || ch === 'o') g.set(x, y, ch)
  }
  return { palette: s.palette, rows: g.rows() }
}

/**
 * The shared hit puff (16 × 14, pivot = the hit point, 6 frames at 24 fps = 0.25 s), in a structure's own colours:
 * three or four chips (two lit, one dark) knocked up and out, falling back; a small dust puff thinning out.
 */
export const STRUCTURE_HIT = { size: [16, 14], pivot: [8, 8], frames: 6, fps: 24 } as const
function hitFrame(d: StructureDamage, palette: Sprite['palette'], f: number): Sprite {
  const [W, H] = STRUCTURE_HIT.size
  const [px, py] = STRUCTURE_HIT.pivot
  const g = new Grid(W, H)
  const t = f / (STRUCTURE_HIT.frames - 1)
  const puff: readonly (readonly [number, number])[] = [[-2, -1], [1, -2], [2, 0], [-1, 1], [0, -1]]
  puff.forEach(([dx, dy], i) => {
    if (i >= puff.length - Math.floor(t * puff.length)) return
    const s = 1 + t * 2
    g.set(Math.round(px + dx * s), Math.round(py + dy * s), t < 0.4 ? d.dust[1] : d.dust[0])
  })
  const [lit, mid, dark] = d.chips
  for (const [vx, vy, ch, n] of [[-6, -9, lit, 2], [5, -11, mid, 1], [7, -6, lit, 1], [-4, -5, dark, 1]] as const) {
    const x = Math.round(px + vx * t)
    const y = Math.round(py + vy * t + 22 * t * t)
    for (let k = 0; k < n; k++) g.set(x + k, y, ch)
  }
  return { palette, rows: g.rows() }
}

/**
 * The collapse (8 frames at 18 fps ≈ 0.45 s) in a box as wide as the wider of the two arts and as tall as the taller,
 * pivot = bottom centre (the structure's own): the top crumbles away down to the height the wreck stands, chunks in
 * the material's colours tumbling down and out, a dust ring at the foot; the last frame is the approved wreck on the
 * same pivot, so the height does not jump.
 */
export const STRUCTURE_COLLAPSE = { frames: 8, fps: 18 } as const
function collapseFrame(d: StructureDamage, f: number): Sprite {
  const intact = applyEdits(art(d.frames[0] ?? ''), d.d30, d === candelabrum ? droop : undefined)
  const wreck = art(d.broken)
  const iw = intact.rows[0]?.length ?? 0
  const ih = intact.rows.length
  const bw = wreck.rows[0]?.length ?? 0
  const bh = wreck.rows.length
  const W = Math.max(iw, bw) + 8
  const H = Math.max(ih, bh)
  const g = new Grid(W, H)
  const t = f / (STRUCTURE_COLLAPSE.frames - 1)
  // the wreck's own outline in the shared box, column by column: by the frame before the last the break line lies
  // exactly on it, so the last frame (the wreck) takes over without a jump
  const bx = Math.round((W - bw) / 2)
  const wreckTop = (X: number): number => {
    const c = X - bx
    const y = wreck.rows.findIndex((row) => (row[c] ?? '.') !== '.')
    return c < 0 || c >= bw || y < 0 ? H : H - bh + y
  }
  const intactTop = H - ih + intact.rows.findIndex((r) => /[^.]/.test(r))
  const last = f === STRUCTURE_COLLAPSE.frames - 1
  const ox = Math.round((W - iw) / 2)
  if (!last) {
    const p = Math.min(1, f / (STRUCTURE_COLLAPSE.frames - 2))
    const ease = p * p * (3 - 2 * p)
    const line = (X: number): number => Math.round(intactTop + ease * Math.max(0, wreckTop(X) - intactTop) + Math.sin(X * 1.3) * 1.5 * (1 - ease))
    intact.rows.forEach((row, y) => [...row].forEach((ch, x) => {
      const yy = H - ih + y
      if (ch === '.' || yy < line(x + ox)) return
      g.set(ox + x, yy, ch)
    }))
    // chunks tumbling down and out from the top
    const [lit, mid, dark] = d.chips
    for (const [sx, vx] of [[-0.25, -10], [0.2, 9], [-0.05, -4], [0.3, 13]] as const) {
      if (f === 0) break
      const x = Math.round(W / 2 + sx * iw + vx * t)
      const y = Math.round(intactTop + 60 * t * t)
      if (y > H - 3) continue
      for (const [dx, dy, ch] of [[0, 0, lit], [1, 0, mid], [0, 1, mid], [1, 1, dark]] as const) g.set(x + dx, y + dy, ch)
      for (const [dx, dy] of [[-1, 0], [-1, 1], [2, 0], [2, 1], [0, -1], [1, -1], [0, 2], [1, 2]] as const) if (g.get(x + dx, y + dy) === '.') g.set(x + dx, y + dy, 'a')
    }
  } else {
    wreck.rows.forEach((row, y) => [...row].forEach((ch, x) => ch !== '.' && g.set(bx + x, H - bh + y, ch)))
  }
  // dust: pale clusters in a widening ring round the foot, thinning at the end
  for (let i = 0; i < 12; i++) {
    if (f === 0 || (t > 0.7 && i % 2 === 1)) continue
    const a = (i / 12) * Math.PI * 2
    const rx = Math.min(W / 2 - 2, iw * 0.3 + t * iw * 0.35)
    const x = Math.round(W / 2 + Math.cos(a) * rx)
    const y = Math.round(H - 3 + Math.sin(a) * rx * 0.25)
    for (const [dx, dy] of [[0, 0], [1, 0]] as const) if (g.get(x + dx, y + dy) === '.') g.set(x + dx, y + dy, t < 0.5 ? d.dust[1] : d.dust[0])
  }
  return { palette: intact.palette, rows: g.rows() }
}

/**
 * Each structure by its first intact frame key (the `base` of its damage keys): all its intact frames and its wreck.
 * `BattleWorld` finds a structure's damage art from the frame its sprite starts on.
 */
export const STRUCTURE_DAMAGE_ART: Readonly<Record<string, { frames: readonly string[]; broken: string }>> = Object.fromEntries(
  STRUCTURES.map((d) => [d.frames[0] ?? '', { frames: d.frames, broken: d.broken }]),
)

/**
 * Texture keys: `{frame key}_d60` / `_d30` for every intact frame, `{name}_hit_{0..5}` and
 * `{name}_collapse_{0..7}` with `name` = the first frame's key.
 */
export const SPRITES_STRUCTURE_DAMAGE: Readonly<Record<string, Sprite>> = Object.fromEntries(
  STRUCTURES.flatMap((d) => {
    const base = d.frames[0] ?? ''
    const extra = d === candelabrum ? droop : undefined
    return [
      ...d.frames.flatMap((k) => [[`${k}_d60`, applyEdits(art(k), d.d60, d === candelabrum ? tilt : undefined)], [`${k}_d30`, applyEdits(art(k), d.d30, extra)]] as const),
      ...Array.from({ length: STRUCTURE_HIT.frames }, (_, f) => [`${base}_hit_${f}`, hitFrame(d, art(base).palette, f)] as const),
      ...Array.from({ length: STRUCTURE_COLLAPSE.frames }, (_, f) => [`${base}_collapse_${f}`, collapseFrame(d, f)] as const),
    ]
  }),
)
