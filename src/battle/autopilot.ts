import type { Point } from './geometry'

/** How far the bot looks for enemies to back away from, and for coins to pick up (world px). */
export const AUTOPILOT_DANGER_RADIUS = 70
export const AUTOPILOT_COIN_RADIUS = 110
/** Extra margin the bot keeps from a boss warning zone. */
export const AUTOPILOT_ZONE_MARGIN = 8

/** A circle the bot should leave (a boss attack warning). */
export interface DangerZone {
  x: number
  y: number
  r: number
}

/**
 * Dev bot for watching battles: a joystick vector (length ≤ 1) that backs away from nearby enemies, drifts
 * toward coins, drifts out of soft zones (mud), plus a slow wander. It is deliberately imperfect, so it still gets hit.
 */
export function autopilotMove(player: Point, enemies: readonly Point[], coins: readonly Point[], t: number, zones: readonly DangerZone[] = [], soft: readonly DangerZone[] = []): Point {
  let x = Math.cos(t * 0.7) * 0.25
  let y = Math.sin(t * 0.9) * 0.25
  // Boss warnings come first: run straight out of any zone the bot stands in (coins wait).
  let escape: Point | null = null
  for (const z of zones) {
    const dx = player.x - z.x
    const dy = player.y - z.y
    const d = Math.hypot(dx, dy)
    if (d >= z.r + AUTOPILOT_ZONE_MARGIN) continue
    const ex = d === 0 ? 1 : dx / d
    const ey = d === 0 ? 0 : dy / d
    escape = escape ? { x: escape.x + ex, y: escape.y + ey } : { x: ex, y: ey }
  }
  if (escape) {
    const len = Math.hypot(escape.x, escape.y) || 1
    return { x: escape.x / len, y: escape.y / len }
  }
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
