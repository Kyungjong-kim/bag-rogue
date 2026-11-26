import type { StageId } from '../core/types'
import { STAGE_ORDER } from '../core/data/stages'
import type { Point } from './geometry'

/** Stage gate after the boss falls (stage-gate spec §1, §3): timings, placement and entry. Engine-free; `BattleScene` plays it. */

/** Seconds from the boss's death to the gate showing up, and how long it takes to appear. */
export const GATE_DELAY = 1.2
export const GATE_APPEAR = 0.6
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
export type GatePhase = 'waiting' | 'appearing' | 'open'
export function gatePhase(t: number): GatePhase {
  if (t < GATE_DELAY) return 'waiting'
  return t < GATE_DELAY + GATE_APPEAR ? 'appearing' : 'open'
}

/** Appear progress 0..1 (0 before it starts). */
export const gateAppear = (t: number): number => Math.max(0, Math.min(1, (t - GATE_DELAY) / GATE_APPEAR))

/** Gate spot: the boss's spot pushed out to GATE_MIN_PLAYER_DIST, else the nearest free far-enough ring spot (8 px rings, ≤160). */
export function pickGateSpot(bossAt: Point, player: Point, blocked: (p: Point) => boolean): Point {
  const far = (p: Point) => Math.hypot(p.x - player.x, p.y - player.y) >= GATE_MIN_PLAYER_DIST
  let start = bossAt
  if (!far(start)) {
    const d = Math.hypot(bossAt.x - player.x, bossAt.y - player.y)
    const ux = d > 0 ? (bossAt.x - player.x) / d : 0
    const uy = d > 0 ? (bossAt.y - player.y) / d : -1
    start = { x: player.x + ux * GATE_MIN_PLAYER_DIST, y: player.y + uy * GATE_MIN_PLAYER_DIST }
  }
  if (!blocked(start)) return start
  for (let r = 8; r <= 160; r += 8) {
    const steps = Math.max(8, Math.round((2 * Math.PI * r) / 8))
    let best: Point | null = null
    let bestD = Infinity
    for (let i = 0; i < steps; i++) {
      const a = (i / steps) * Math.PI * 2
      const p = { x: start.x + Math.cos(a) * r, y: start.y + Math.sin(a) * r }
      if (!far(p) || blocked(p)) continue
      // on one ring, prefer the spot farthest from the player (away from where it came from)
      const dp = -Math.hypot(p.x - player.x, p.y - player.y)
      if (dp < bestD) {
        bestD = dp
        best = p
      }
    }
    if (best) return best
  }
  return start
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
