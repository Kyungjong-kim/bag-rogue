import type { Point } from './geometry'

/** Breakable-structure look (HP bar, white flash + shake, cracks below half HP): engine-free rules; `BattleWorld` draws. */

/** The bar shows while the player is this close (world px, centre to centre) or once the structure is damaged. */
export const STRUCTURE_BAR_RANGE = 200
/** Bar size (world px; the 1-px dark outline is outside it) and its gap above the art's top edge. */
export const STRUCTURE_BAR_HEIGHT = 3
export const STRUCTURE_BAR_MIN_WIDTH = 14
export const STRUCTURE_BAR_MAX_WIDTH = 24
export const STRUCTURE_BAR_GAP = 3
/** White flash on a hit (s), and the shake: this many px either side for this long (s), at this rate (rad/s). */
export const STRUCTURE_FLASH = 0.06
export const STRUCTURE_SHAKE = { px: 1, time: 0.15, rate: 70 } as const
/** A structure's damage number starts this far above its HP bar's outline (QA result 12: it used to cover the bar). */
export const STRUCTURE_NUMBER_GAP = 6

/** Is the HP bar shown? While the player is near, or once it has taken damage. */
export function structureBarShown(hp: number, maxHp: number, at: Point, player: Point): boolean {
  if (hp < maxHp) return true
  return Math.hypot(player.x - at.x, player.y - at.y) <= STRUCTURE_BAR_RANGE
}

/** Bar rectangle (outline excluded) and fill width for art `artWidth` wide whose top edge is at `top`, centred on `x`. */
export function structureBar(x: number, top: number, artWidth: number, hp: number, maxHp: number): { x: number; y: number; w: number; h: number; fill: number } {
  const w = Math.round(Math.max(STRUCTURE_BAR_MIN_WIDTH, Math.min(STRUCTURE_BAR_MAX_WIDTH, artWidth * 0.8)))
  const frac = maxHp > 0 ? Math.max(0, Math.min(1, hp / maxHp)) : 0
  return { x: Math.round(x - w / 2), y: Math.round(top - STRUCTURE_BAR_GAP - STRUCTURE_BAR_HEIGHT), w, h: STRUCTURE_BAR_HEIGHT, fill: Math.ceil(w * frac) }
}

/** Horizontal shake offset `left` s before the shake ends (0 once it has). */
export function structureShake(left: number): number {
  if (left <= 0) return 0
  const t = STRUCTURE_SHAKE.time - left
  return Math.round(Math.sin(t * STRUCTURE_SHAKE.rate) * STRUCTURE_SHAKE.px * (left / STRUCTURE_SHAKE.time) * 2) / 2
}

/** Where a damage number on a structure starts: above its HP bar (art top edge `top`). */
export const structureNumberY = (top: number): number => top - STRUCTURE_BAR_GAP - STRUCTURE_BAR_HEIGHT - 1 - STRUCTURE_NUMBER_GAP

/** Structures with damage art swap to its frames below these HP fractions (the fortress tower: 60 % and 30 %). */
export const STRUCTURE_DAMAGE_AT = [0.6, 0.3] as const

/** Damage stage at `hp` of `maxHp`: 0 intact, 1 below 60 %, 2 below 30 % (and at 0, while it falls). */
export function structureDamageStage(hp: number, maxHp: number): 0 | 1 | 2 {
  if (maxHp <= 0) return 0
  const f = hp / maxHp
  if (f < STRUCTURE_DAMAGE_AT[1]) return 2
  return f < STRUCTURE_DAMAGE_AT[0] ? 1 : 0
}

/** Heights on the art (fraction of its height from the bottom) the hit chips land at, hit after hit. */
const HIT_HEIGHTS = [0.55, 0.3, 0.45, 0.7, 0.4] as const

/**
 * Where hit `n` on a structure shows its chips: on the art (`x` its centre, `bottom` its foot, `w` × `h`), on the side
 * facing `from` (the front when the shot comes from within its middle third), at a height that steps along HIT_HEIGHTS.
 */
export function structureHitPoint(art: { x: number; bottom: number; w: number; h: number }, from: Point, n: number): Point {
  const dx = from.x - art.x
  const side = Math.abs(dx) < art.w / 6 ? 0 : Math.sign(dx)
  const up = HIT_HEIGHTS[n % HIT_HEIGHTS.length] ?? 0.5
  return { x: Math.round(art.x + side * (art.w / 2 - 3)), y: Math.round(art.bottom - art.h * up) }
}

/**
 * Origin x of a collapse sheet `w` wide that ends on a wreck `wreckW` wide drawn at column round((w − wreckW) / 2): the
 * wreck's centre, so the last frame lands exactly where the game then places the wreck (origin 0.5 on the pivot).
 */
export const collapseOriginX = (w: number, wreckW: number): number => (Math.round((w - wreckW) / 2) + wreckW / 2) / w

/** One-time hint (first of each kind seen in a run): corner brackets blink this many times over this long (s). */
export const STRUCTURE_HINT_TIME = 1.6
export const STRUCTURE_HINT_BLINKS = 4
/** Bracket arm length and gap outside the art (world px). */
export const STRUCTURE_HINT_ARM = 4
export const STRUCTURE_HINT_GAP = 2

/** Is the hint lit `t` s after it started (blinking, gone after STRUCTURE_HINT_TIME)? */
export function structureHintLit(t: number): boolean {
  if (t < 0 || t >= STRUCTURE_HINT_TIME) return false
  return Math.floor((t / STRUCTURE_HINT_TIME) * STRUCTURE_HINT_BLINKS * 2) % 2 === 0
}

/** Four corner brackets (3-point polylines) round art `w`×`h` centred on `c`. */
export function hintBrackets(c: Point, w: number, h: number): Point[][] {
  const hw = Math.round(w / 2) + STRUCTURE_HINT_GAP
  const hh = Math.round(h / 2) + STRUCTURE_HINT_GAP
  const a = STRUCTURE_HINT_ARM
  return [
    [-1, -1],
    [1, -1],
    [-1, 1],
    [1, 1],
  ].map(([sx = 1, sy = 1]) => {
    const corner = { x: Math.round(c.x) + sx * hw, y: Math.round(c.y) + sy * hh }
    return [{ x: corner.x - sx * a, y: corner.y }, corner, { x: corner.x, y: corner.y - sy * a }]
  })
}

/** Is a point inside the view? */
export const inView = (p: Point, view: { x: number; y: number; width: number; height: number }): boolean =>
  p.x >= view.x && p.x <= view.x + view.width && p.y >= view.y && p.y <= view.y + view.height
