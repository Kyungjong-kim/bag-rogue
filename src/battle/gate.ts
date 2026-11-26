import type { StageId } from '../core/types'
import { STAGE_ORDER } from '../core/data/stages'
import type { Point } from './geometry'

/** Stage gate after the boss falls (stage-gate spec §1, §3): timings, placement and entry. Engine-free; `BattleScene` plays it. */

/** Seconds from the boss's death to the gate breaking through the floor. */
export const GATE_DELAY = 1.2
/**
 * The rise (spec §1.3, 2026-11-26 「더 손보기」), seconds from its start: cracks grow out in 3 steps until `crack`, it
 * bursts up (ease-out) until `up`, overshoots 2 px until `peak`, thumps down at `land` and is idle from `settle`.
 */
export const GATE_RISE = { crack: 0.3, up: 1.1, peak: 1.2, land: 1.3, settle: 1.4 } as const
/** Shake while it rises: ±`from` px at the start dying to ±`to` px at the top, at this rate (rad/s). */
export const GATE_SHAKE = { from: 3, to: 1, rate: 60 } as const
/** How far it overshoots above its rest height before the thump (px). */
export const GATE_OVERSHOOT = 2
/** Debris thrown up while it rises: count, launch speed (px/s), gravity (px/s²). */
export const GATE_DEBRIS = { count: 7, speed: 70, gravity: 260 } as const
/** Floor tones of each theme (dark, light) for the debris chips and the thump ring (0x72 palette), by the stage cleared. */
export const GATE_FLOOR_TONES: Readonly<Record<StageId, readonly [number, number]>> = {
  forest: [0x3d734f, 0x5c7a56],
  swamp: [0x3e5442, 0x5c7a56],
  camp: [0x775c55, 0xaa8d7a],
  fortress: [0x4d4d4d, 0x7b8994],
  dungeon: [0x302c2b, 0x494949],
  hell: [0x38262d, 0x8a503e],
  abyss: [0x1f1833, 0x5956bd],
}
/** The thump at the landing: a thin ring on the floor growing from `from` to `to` px over `time` s. */
export const GATE_THUMP_RING = { from: 16, to: 34, time: 0.25 } as const

/** The gate stays this far inside the camera's view: below the HUD plus its own height on top, `side` and `bottom` px elsewhere. */
/** Tallest gate art (frame height, world px) and the HUD's height over the view (its 28-px bar at zoom 2, rounded up). */
export const GATE_ART_MAX_HEIGHT = 48
export const GATE_HUD_HEIGHT = 16
/** Top: the tallest gate stands fully below the HUD with 4 px to spare (QA result 17: 44 fit the old 26-px posts, not the art). */
export const GATE_VIEW_MARGIN = { top: GATE_ART_MAX_HEIGHT + GATE_HUD_HEIGHT + 4, side: 24, bottom: 24 } as const
/** The gate never opens closer than this to the player (world px). */
export const GATE_MIN_PLAYER_DIST = 80
/** The player's feet within this distance of the gate's centre enter it. */
export const GATE_ENTER_RANGE = 20
/** Entering: the player is pulled in and shrinks over GATE_PULL s, then the screen turns to the next theme's colour over GATE_FADE s. */
export const GATE_PULL = 0.5
export const GATE_FADE = 0.8
/** Gate size (world px) while its own art is missing: a round hole of this radius. */
export const GATE_RADIUS = 14

/** Gate kinds (spec §2): the next theme's look; `default` until that art exists. */
export type GateKind = 'vines' | 'palisade' | 'portcullis' | 'stairs' | 'hole' | 'rift' | 'light' | 'default'

const GATE_OF: Readonly<Partial<Record<StageId, GateKind>>> = {
  forest: 'vines',
  swamp: 'palisade',
  camp: 'portcullis',
  fortress: 'stairs',
  dungeon: 'hole',
  hell: 'rift',
  abyss: 'light',
}

/** The next theme's colour (temporary gate and the screen turn), by the stage just cleared. */
const NEXT_COLOR: Readonly<Record<StageId, number>> = {
  forest: 0x38b764,
  swamp: 0xa0682f,
  camp: 0x545454,
  fortress: 0x3b4a80,
  dungeon: 0xe43b44,
  hell: 0x8b4bd8,
  abyss: 0xfdf7ed,
}

/** The gate the cleared `stageId` opens: its kind (art) and the next theme's colour. */
export function gateFor(stageId: StageId): { kind: GateKind; color: number; next: StageId | null } {
  const i = STAGE_ORDER.indexOf(stageId)
  const next = i >= 0 ? (STAGE_ORDER[i + 1] ?? null) : null
  return { kind: GATE_OF[stageId] ?? 'default', color: NEXT_COLOR[stageId], next }
}

/** Where the gate is in its life `t` s after the boss died. */
export type GatePhase = 'waiting' | 'rising' | 'open'
export function gatePhase(t: number): GatePhase {
  if (t < GATE_DELAY) return 'waiting'
  return t < GATE_DELAY + GATE_RISE.settle ? 'rising' : 'open'
}

/**
 * The rise `r` s after it started: `stage` (crack, up, settle, idle), how much of the gate is above the floor line (0..1,
 * eased), its shake x offset (half-px steps, fading out) and the settle hop (y offset, −1 px for the first half).
 */
export type GateRiseStage = 'crack' | 'up' | 'overshoot' | 'land' | 'idle'

/**
 * The rise `r` s after it started: `stage`; `crack` 0..3 (how far the floor cracks have grown); `risen` 0..1 above the
 * floor line; `shakeX` (half-px steps); `hopY` (the overshoot, ≤ 0 = up); `quake` 0..1 (camera shake, strong → weak).
 */
export function gateRise(r: number): { stage: GateRiseStage; crack: number; risen: number; shakeX: number; hopY: number; quake: number } {
  const half = (v: number) => Math.round(v * 2) / 2
  if (r < GATE_RISE.crack) {
    const crack = Math.min(3, Math.floor((Math.max(0, r) / GATE_RISE.crack) * 3) + 1)
    return { stage: 'crack', crack, risen: 0, shakeX: half(Math.sin(r * GATE_SHAKE.rate) * 0.5), hopY: 0, quake: 0.3 }
  }
  if (r < GATE_RISE.up) {
    const k = (r - GATE_RISE.crack) / (GATE_RISE.up - GATE_RISE.crack)
    const risen = 1 - (1 - k) ** 3
    const amp = GATE_SHAKE.from + (GATE_SHAKE.to - GATE_SHAKE.from) * k
    return { stage: 'up', crack: 3, risen, shakeX: half(Math.sin(r * GATE_SHAKE.rate) * amp), hopY: 0, quake: 1 - k }
  }
  if (r < GATE_RISE.peak) {
    const k = (r - GATE_RISE.up) / (GATE_RISE.peak - GATE_RISE.up)
    return { stage: 'overshoot', crack: 3, risen: 1, shakeX: 0, hopY: -Math.round(GATE_OVERSHOOT * (1 - (1 - k) ** 2)), quake: 0 }
  }
  if (r < GATE_RISE.land) {
    const k = (r - GATE_RISE.peak) / (GATE_RISE.land - GATE_RISE.peak)
    return { stage: 'overshoot', crack: 3, risen: 1, shakeX: 0, hopY: -Math.round(GATE_OVERSHOOT * (1 - k * k)), quake: 0 }
  }
  if (r < GATE_RISE.settle) return { stage: 'land', crack: 3, risen: 1, shakeX: 0, hopY: 0, quake: 0 }
  return { stage: 'idle', crack: 3, risen: 1, shakeX: 0, hopY: 0, quake: 0 }
}

/** Debris bit `i` (0..GATE_DEBRIS.count − 1) `t` s after the rise starts pushing up: thrown out and up from the gate's foot, then falling (null once back below the floor line). */
export function gateDebris(i: number, t: number, foot: Point): Point | null {
  if (t < 0) return null
  // fanned upward, 20° clear of the floor on either side
  const a = Math.PI + 0.35 + (i / (GATE_DEBRIS.count - 1)) * (Math.PI - 0.7)
  const v = GATE_DEBRIS.speed * (0.7 + 0.3 * ((i * 7) % 3) / 2)
  const vx = Math.cos(a) * v
  const vy = Math.sin(a) * v
  const y = vy * t + 0.5 * GATE_DEBRIS.gravity * t * t
  if (t > 0.05 && y > 0) return null
  return { x: foot.x + vx * t, y: foot.y + y }
}

/** How far from its start `pickGateSpot` looks for a clear spot (8 px rings). */
export const GATE_SEARCH_RADIUS = 240

/**
 * Gate spot: the boss's spot pushed out to GATE_MIN_PLAYER_DIST, kept inside `view` by GATE_VIEW_MARGIN (pulled toward
 * the player, so its top never reaches the HUD), else the nearest free far-enough ring spot inside the view; failing
 * that inside the bare view, then anywhere. Only when nothing is clear within GATE_SEARCH_RADIUS does it stay put.
 */
export function pickGateSpot(bossAt: Point, player: Point, blocked: (p: Point) => boolean, view?: { x: number; y: number; width: number; height: number }): Point {
  const far = (p: Point) => Math.hypot(p.x - player.x, p.y - player.y) >= GATE_MIN_PLAYER_DIST
  const m = GATE_VIEW_MARGIN
  // the view rule loosens step by step when no clear spot fits (QA 23): full margins, a bare view, then anywhere
  const rules = view ? [m, { top: 0, side: 0, bottom: 0 }, null] : [null]
  const insideOf = (margin: { top: number; side: number; bottom: number } | null) => (p: Point) =>
    !view || !margin || (p.x >= view.x + margin.side && p.x <= view.x + view.width - margin.side && p.y >= view.y + margin.top && p.y <= view.y + view.height - margin.bottom)
  const clamp = (p: Point): Point => (view ? { x: Math.min(view.x + view.width - m.side, Math.max(view.x + m.side, p.x)), y: Math.min(view.y + view.height - m.bottom, Math.max(view.y + m.top, p.y)) } : p)
  let start = bossAt
  if (!far(start)) {
    const d = Math.hypot(bossAt.x - player.x, bossAt.y - player.y)
    const ux = d > 0 ? (bossAt.x - player.x) / d : 0
    const uy = d > 0 ? (bossAt.y - player.y) / d : -1
    start = { x: player.x + ux * GATE_MIN_PLAYER_DIST, y: player.y + uy * GATE_MIN_PLAYER_DIST }
  }
  start = clamp(start)
  if (far(start) && !blocked(start)) return start
  for (const rule of rules) {
    const inside = insideOf(rule)
    for (let r = 8; r <= GATE_SEARCH_RADIUS; r += 8) {
      const steps = Math.max(8, Math.round((2 * Math.PI * r) / 8))
      let best: Point | null = null
      let bestD = Infinity
      for (let i = 0; i < steps; i++) {
        const a = (i / steps) * Math.PI * 2
        const p = { x: start.x + Math.cos(a) * r, y: start.y + Math.sin(a) * r }
        if (!far(p) || !inside(p) || blocked(p)) continue
        // on one ring, prefer the spot farthest from the player (away from where it came from)
        const dp = -Math.hypot(p.x - player.x, p.y - player.y)
        if (dp < bestD) {
          bestD = dp
          best = p
        }
      }
      if (best) return best
    }
  }
  return start
}

/**
 * Room a gate keeps from floor hazards (QA 22: it rose on a hell crack): a circle of `r` round its foot and one round
 * its body `up` px above (the gate art is up to 44 wide and 48 tall, its pivot at the bottom).
 */
export const GATE_HAZARD_CLEAR = { r: 22, up: 24 } as const

/** Would a gate at `p` stand on a hazard? `near(q, r)`: is there a hazard within `r` of `q`. */
export function gateOnHazard(p: Point, near: (q: Point, r: number) => boolean): boolean {
  return near(p, GATE_HAZARD_CLEAR.r) || near({ x: p.x, y: p.y - GATE_HAZARD_CLEAR.up }, GATE_HAZARD_CLEAR.r)
}

/** Do the player's feet stand in the gate? */
export function gateEntered(feet: Point, gate: Point): boolean {
  return Math.hypot(feet.x - gate.x, feet.y - gate.y) <= GATE_ENTER_RANGE
}

/** The player while being pulled in, `t` s after entering: position from `from` to the gate (eased) and scale 1 → 0. */
export function gatePull(from: Point, gate: Point, t: number): { x: number; y: number; scale: number } {
  const k = Math.max(0, Math.min(1, t / GATE_PULL))
  const e = 1 - (1 - k) * (1 - k)
  return { x: from.x + (gate.x - from.x) * e, y: from.y + (gate.y - from.y) * e, scale: 1 - k }
}

/** Gates whose way leads down: the standing frame rises alone and the stairs / hole / ladder inside open at the end of the rise. */
const FRAME_FIRST: ReadonlySet<GateKind> = new Set(['stairs', 'hole', 'default'])

/**
 * The gate's art keys (baked pixelfx, user-approved 2026-11-26): `idle` loops once it stands; `rising` is the still
 * shown while it rises (the frame alone for gates that lead down, else the idle loop's first frame). `default` = ladder.
 */
export function gateArt(kind: GateKind): { idle: string; rising: string } {
  const name = kind === 'default' ? 'ladder' : kind
  const idle = `fx_gate_${name}`
  return { idle, rising: FRAME_FIRST.has(kind) ? `fx_gate_${name}_frame_0` : `${idle}_0` }
}

/** The floor crack art of the theme the gate stands on: frames 0-2 grow with `crack` 1-3, frame 3 is the torn scar left after the landing. */
export const gateCrackFrame = (stageId: StageId, crack: number, landed: boolean): string => `fx_gate_crack_${stageId}_${landed ? 3 : Math.max(0, Math.min(2, crack - 1))}`

/** A debris chip's frame: 3 shapes per floor theme, themes in STAGE_ORDER (the gate-debris sheet's order). */
export const gateDebrisFrame = (stageId: StageId, i: number): string => `fx_gate_debris_${Math.max(0, STAGE_ORDER.indexOf(stageId)) * 3 + (i % 3)}`
