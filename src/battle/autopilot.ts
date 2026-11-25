import type { Point } from './geometry'

/** How far the bot looks for enemies to back away from, and for coins to pick up (world px). */
export const AUTOPILOT_DANGER_RADIUS = 70
export const AUTOPILOT_COIN_RADIUS = 110
/** Extra margin the bot keeps from a boss warning zone. */
export const AUTOPILOT_ZONE_MARGIN = 8

/** Extra margin the bot keeps from a projectile lane, and how far ahead (s) it reads a projectile's path. */
export const AUTOPILOT_LANE_MARGIN = 4
export const AUTOPILOT_LANE_LOOKAHEAD = 0.9

/** A circle the bot should leave (a boss attack warning). */
export interface DangerZone {
  x: number
  y: number
  r: number
}

/**
 * A capsule the bot steps sideways out of: segment a→b, half-width `r` (the projectile's hit radius plus the player's).
 * Live enemy projectiles (their path for the next AUTOPILOT_LANE_LOOKAHEAD s) and locked aim lines while they aim.
 */
export interface DangerLane {
  ax: number
  ay: number
  bx: number
  by: number
  r: number
}

/** The path a projectile at `at` moving at (vx, vy) covers in the next AUTOPILOT_LANE_LOOKAHEAD s, cut at `rangeLeft`. */
export function flightLane(at: Point, vx: number, vy: number, rangeLeft: number, r: number): DangerLane {
  const speed = Math.hypot(vx, vy)
  const len = Math.max(0, Math.min(speed * AUTOPILOT_LANE_LOOKAHEAD, rangeLeft))
  const k = speed > 0 ? len / speed : 0
  return { ax: at.x, ay: at.y, bx: at.x + vx * k, by: at.y + vy * k, r }
}

/** A locked aim line from `from` along unit direction `dir` (the shot that follows flies along it). */
export function aimLane(from: Point, dir: Point, length: number, r: number): DangerLane {
  return { ax: from.x, ay: from.y, bx: from.x + dir.x * length, by: from.y + dir.y * length, r }
}

/**
 * Unit step out of `lane` when `p` is within its half-width plus `margin`, else null. Always sideways (perpendicular to
 * the lane, toward the side `p` already is on), never along it: running ahead of a faster shot does not get out.
 */
export function laneEscape(p: Point, lane: DangerLane, margin = AUTOPILOT_LANE_MARGIN): Point | null {
  const lx = lane.bx - lane.ax
  const ly = lane.by - lane.ay
  const len2 = lx * lx + ly * ly
  const t = len2 > 0 ? Math.max(0, Math.min(1, ((p.x - lane.ax) * lx + (p.y - lane.ay) * ly) / len2)) : 0
  const d = Math.hypot(p.x - (lane.ax + lx * t), p.y - (lane.ay + ly * t))
  if (d >= lane.r + margin) return null
  const len = Math.sqrt(len2)
  const n = len > 0 ? { x: -ly / len, y: lx / len } : { x: 1, y: 0 }
  const side = (p.x - lane.ax) * n.x + (p.y - lane.ay) * n.y
  return side >= 0 ? n : { x: -n.x, y: -n.y }
}

/**
 * Dev bot for watching battles: a joystick vector (length ≤ 1) that backs away from nearby enemies, drifts
 * toward coins, drifts out of soft zones (mud), plus a slow wander. It is deliberately imperfect, so it still gets hit.
 * Danger zones (boss warnings) and lanes (enemy projectiles, aim lines) override the rest until it is out of them.
 */
export function autopilotMove(player: Point, enemies: readonly Point[], coins: readonly Point[], t: number, zones: readonly DangerZone[] = [], soft: readonly DangerZone[] = [], lanes: readonly DangerLane[] = []): Point {
  let x = Math.cos(t * 0.7) * 0.25
  let y = Math.sin(t * 0.9) * 0.25
  // Boss warnings and shots come first: run straight out of any zone, sideways out of any lane (coins wait).
  let escape: Point | null = null
  for (const lane of lanes) {
    const out = laneEscape(player, lane)
    if (out) escape = escape ? { x: escape.x + out.x, y: escape.y + out.y } : out
  }
  for (const z of zones) {
    const dx = player.x - z.x
    const dy = player.y - z.y
    const d = Math.hypot(dx, dy)
    if (d >= z.r + AUTOPILOT_ZONE_MARGIN) continue
    const ex = d === 0 ? 1 : dx / d
    const ey = d === 0 ? 0 : dy / d
    escape = escape ? { x: escape.x + ex, y: escape.y + ey } : { x: ex, y: ey }
  }
  // (escapes that cancel out, e.g. between two lanes from opposite sides, fall through to the normal steering)
  const escLen = escape ? Math.hypot(escape.x, escape.y) : 0
  if (escape && escLen > 1e-3) return { x: escape.x / escLen, y: escape.y / escLen }
  for (const e of enemies) {
    const dx = player.x - e.x
    const dy = player.y - e.y
    const d = Math.hypot(dx, dy)
    if (d === 0 || d > AUTOPILOT_DANGER_RADIUS) continue
    const push = ((AUTOPILOT_DANGER_RADIUS - d) / AUTOPILOT_DANGER_RADIUS) ** 2
    x += (dx / d) * push
    y += (dy / d) * push
  }
  // Mud and other soft zones: a gentle outward push (max 0.4, fading to 0 at the edge), weaker than boss warnings.
  for (const z of soft) {
    const dx = player.x - z.x
    const dy = player.y - z.y
    const d = Math.hypot(dx, dy)
    if (d >= z.r + AUTOPILOT_ZONE_MARGIN) continue
    const push = 0.4 * (1 - d / (z.r + AUTOPILOT_ZONE_MARGIN))
    x += d === 0 ? push : (dx / d) * push
    y += d === 0 ? 0 : (dy / d) * push
  }
  let best: Point | null = null
  let bestD = AUTOPILOT_COIN_RADIUS
  for (const c of coins) {
    const d = Math.hypot(c.x - player.x, c.y - player.y)
    if (d < bestD) {
      best = c
      bestD = d
    }
  }
  if (best && bestD > 0) {
    x += ((best.x - player.x) / bestD) * 0.6
    y += ((best.y - player.y) / bestD) * 0.6
  }
  const len = Math.hypot(x, y)
  return len > 1 ? { x: x / len, y: y / len } : { x, y }
}
