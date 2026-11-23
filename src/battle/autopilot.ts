import { ARENA_H, ARENA_W } from './constants'
import type { Point } from './geometry'

/** How far the bot looks for enemies to back away from, and for coins to pick up (world px). */
export const AUTOPILOT_DANGER_RADIUS = 70
export const AUTOPILOT_COIN_RADIUS = 110
const WALL_MARGIN = 48
/** Walls push harder than enemies so the bot does not get pinned in a corner. */
const WALL_WEIGHT = 2

/**
 * Dev bot for watching battles: a joystick vector (length ≤ 1) that backs away from nearby enemies, drifts
 * toward coins and away from walls, plus a slow wander. It is deliberately imperfect, so it still gets hit.
 */
export function autopilotMove(player: Point, enemies: readonly Point[], coins: readonly Point[], t: number): Point {
  let x = Math.cos(t * 0.7) * 0.25
  let y = Math.sin(t * 0.9) * 0.25
  for (const e of enemies) {
    const dx = player.x - e.x
    const dy = player.y - e.y
    const d = Math.hypot(dx, dy)
    if (d === 0 || d > AUTOPILOT_DANGER_RADIUS) continue
    const push = ((AUTOPILOT_DANGER_RADIUS - d) / AUTOPILOT_DANGER_RADIUS) ** 2
    x += (dx / d) * push
    y += (dy / d) * push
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
  if (player.x < WALL_MARGIN) x += (WALL_MARGIN - player.x) * WALL_WEIGHT / WALL_MARGIN
  if (player.x > ARENA_W - WALL_MARGIN) x -= (player.x - (ARENA_W - WALL_MARGIN)) * WALL_WEIGHT / WALL_MARGIN
  if (player.y < WALL_MARGIN) y += (WALL_MARGIN - player.y) * WALL_WEIGHT / WALL_MARGIN
  if (player.y > ARENA_H - WALL_MARGIN) y -= (player.y - (ARENA_H - WALL_MARGIN)) * WALL_WEIGHT / WALL_MARGIN
  const len = Math.hypot(x, y)
  return len > 1 ? { x: x / len, y: y / len } : { x, y }
}
