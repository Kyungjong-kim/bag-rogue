import { ENEMY_RADIUS, PLAYER_RADIUS } from './constants'
import type { Point } from './geometry'

/** How far the bot looks for enemies to back away from, and for coins to pick up (world px). */
export const AUTOPILOT_DANGER_RADIUS = 70
export const AUTOPILOT_COIN_RADIUS = 110
/** Extra margin the bot keeps from a boss warning zone. */
export const AUTOPILOT_ZONE_MARGIN = 8

/** Extra margin the bot keeps from a projectile lane. */
export const AUTOPILOT_LANE_MARGIN = 4
/** The bot dodges only shots that reach it within this many seconds (time to impact). */
export const AUTOPILOT_DODGE_WINDOW = 0.5
/** A dodge is judged over this much movement time (s): where the bot is halfway and at the end. */
export const AUTOPILOT_DODGE_STEP = 0.3
/** A dodge must keep at least this gap (world px) between the bot's body and every mob's body. */
export const AUTOPILOT_DODGE_CLEARANCE = 4
/** Mobs are assumed to close in on the bot at this speed (px/s) while it dodges. */
export const AUTOPILOT_MOB_CLOSE_IN = 40
/** Candidate dodge directions, evenly round the circle. */
export const AUTOPILOT_DODGE_DIRECTIONS = 16

/** A circle the bot should leave (a boss attack warning). */
export interface DangerZone {
  x: number
  y: number
  r: number
}

/** A mob the bot must not touch: centre and body radius (ENEMY_RADIUS when left out); bosses are flagged. */
export interface Mob extends Point {
  r?: number
  boss?: boolean
}

/** Gap (world px) between the bot's body and a boss's body it never closes, even in a safe window. */
export const AUTOPILOT_BOSS_CONTACT_GAP = 4
/** Gap it keeps while the boss winds up or attacks (telegraph / act, or warning zones up). */
export const AUTOPILOT_BOSS_STAY_OUT = 40
/** How far inside its shortest-reach weapon's range the bot stands in a safe window. */
export const AUTOPILOT_REACH_INSET = 6
/** Bosses within `hold + AUTOPILOT_KITE_RANGE` are steered round; farther ones are left to the usual steering. */
export const AUTOPILOT_KITE_RANGE = 160
/** Strength of the circle-strafe round a boss: while it is dangerous, and while it is fought up close. */
export const AUTOPILOT_STRAFE = 0.6
export const AUTOPILOT_STRAFE_ENGAGED = 0.3
/** A minion this close to the line from the bot to the boss (beyond both bodies) blocks the way in. */
export const AUTOPILOT_BLOCK_WIDTH = 8

/** A boss the bot fights: centre, body radius, a safe window (chasing or recovering, no warning zones up), and the distances (centre to centre) it holds in a safe window and otherwise. */
export interface Kite extends Point {
  r: number
  safe: boolean
  hold: number
  out: number
}

/** The shortest range among the weapons that deal damage (range is centre to centre, like targeting); 0 with none. */
export function shortestWeaponReach(weapons: readonly { damage: number; range: number }[]): number {
  const ranges = weapons.filter((w) => w.damage > 0).map((w) => w.range)
  return ranges.length > 0 ? Math.min(...ranges) : 0
}

/** Body-contact distance plus AUTOPILOT_BOSS_CONTACT_GAP: the bot never comes closer than this. */
export const bossContactHold = (bossRadius: number): number => bossRadius + PLAYER_RADIUS + AUTOPILOT_BOSS_CONTACT_GAP

/** Safe-window distance: just inside the shortest weapon's reach, but never closer than `bossContactHold`. */
export const engageHold = (bossRadius: number, reach: number): number => Math.max(bossContactHold(bossRadius), reach - AUTOPILOT_REACH_INSET)

/** Distance kept while the boss winds up or attacks. */
export const stayOutHold = (bossRadius: number): number => bossRadius + PLAYER_RADIUS + AUTOPILOT_BOSS_STAY_OUT

/** Is a minion standing between the bot and the boss (near the line, nearer than the boss's body)? */
export function wayBlocked(player: Point, boss: Kite, mobs: readonly Mob[]): boolean {
  const dx = boss.x - player.x
  const dy = boss.y - player.y
  const d = Math.hypot(dx, dy)
  if (d === 0) return false
  const ux = dx / d
  const uy = dy / d
  return mobs.some((m) => {
    if (m.boss) return false
    const along = (m.x - player.x) * ux + (m.y - player.y) * uy
    if (along <= 0 || along >= d - boss.r) return false
    return Math.abs((m.x - player.x) * -uy + (m.y - player.y) * ux) < (m.r ?? ENEMY_RADIUS) + PLAYER_RADIUS + AUTOPILOT_BLOCK_WIDTH
  })
}

/**
 * Boss steer, like a human fights one: in a safe window close in to `hold` (the shortest weapon's reach, so melee lands;
 * up to 1.0) unless a minion stands in the way (then wait: the weapons hit the nearest first); otherwise back off to
 * `out` (up to 1.2). Never closer than `bossContactHold` (pushed out at 1.5). Circle-strafes toward the side with fewer
 * mobs ahead, else a slow time-based swap, so it does not flip every frame.
 */
export function kiteMove(player: Point, bosses: readonly Kite[], mobs: readonly Mob[], t: number): Point {
  let x = 0
  let y = 0
  for (const b of bosses) {
    const dx = player.x - b.x
    const dy = player.y - b.y
    const d = Math.hypot(dx, dy)
    const hold = b.safe ? b.hold : b.out
    if (d > hold + AUTOPILOT_KITE_RANGE) continue
    const u = d > 0 ? { x: dx / d, y: dy / d } : { x: 1, y: 0 }
    let radial = Math.max(-1, Math.min(1.2, (hold - d) / 12))
    if (radial < 0 && b.safe && wayBlocked(player, b, mobs)) radial = 0
    if (d < bossContactHold(b.r)) radial = 1.5
    const crowd = (sign: number) => {
      const probe = { x: player.x - u.y * sign * 24, y: player.y + u.x * sign * 24 }
      return mobs.filter((m) => !m.boss && Math.hypot(m.x - probe.x, m.y - probe.y) < 30).length
    }
    const left = crowd(1)
    const right = crowd(-1)
    const sign = left + 1 < right ? 1 : right + 1 < left ? -1 : Math.sin(t * 0.25) >= 0 ? 1 : -1
    const strafe = b.safe ? AUTOPILOT_STRAFE_ENGAGED : AUTOPILOT_STRAFE
    x += u.x * radial - u.y * sign * strafe
    y += u.y * radial + u.x * sign * strafe
  }
  return { x, y }
}

/**
 * A shot's path: it starts at (ax, ay) after `delay` s (0 for one already flying, the aim time left for an aim line),
 * flies along unit (dx, dy) at `speed` px/s for `length` px, and hits within half-width `r` (shot + player radius).
 */
export interface DangerLane {
  ax: number
  ay: number
  dx: number
  dy: number
  length: number
  speed: number
  delay: number
  r: number
}

/** A projectile at `at` moving at (vx, vy) with `rangeLeft` px still to fly. */
export function flightLane(at: Point, vx: number, vy: number, rangeLeft: number, r: number): DangerLane {
  const speed = Math.hypot(vx, vy)
  const k = speed > 0 ? 1 / speed : 0
  return { ax: at.x, ay: at.y, dx: vx * k, dy: vy * k, length: Math.max(0, rangeLeft), speed, delay: 0, r }
}

/** A locked aim line from `from` along unit `dir`: the shot leaves in `delay` s at `speed` and flies `length` px. */
export function aimLane(from: Point, dir: Point, length: number, speed: number, delay: number, r: number): DangerLane {
  return { ax: from.x, ay: from.y, dx: dir.x, dy: dir.y, length, speed, delay: Math.max(0, delay), r }
}

/** Signed distance of `p` from the lane's line (positive on the left of its direction). */
export function laneSide(p: Point, lane: DangerLane): number {
  return (p.x - lane.ax) * -lane.dy + (p.y - lane.ay) * lane.dx
}

/**
 * Seconds until the shot reaches `p`, when `p` stands in its path (within `r + margin` of the line, between the start
 * and the end of its flight); null when it will not hit there.
 */
export function laneImpact(p: Point, lane: DangerLane, margin = AUTOPILOT_LANE_MARGIN): number | null {
  if (Math.abs(laneSide(p, lane)) >= lane.r + margin) return null
  const along = (p.x - lane.ax) * lane.dx + (p.y - lane.ay) * lane.dy
  if (along < -lane.r || along > lane.length + lane.r || lane.speed <= 0) return null
  return lane.delay + Math.max(0, along) / lane.speed
}

/**
 * A dodge for the shots that reach the bot within AUTOPILOT_DODGE_WINDOW s, or null (nothing due, or no safe way out).
 * Tries AUTOPILOT_DODGE_DIRECTIONS directions moving at `speed` for AUTOPILOT_DODGE_STEP s. A direction counts only if
 * it leaves every due lane without crossing it, keeps out of danger zones and keeps AUTOPILOT_DODGE_CLEARANCE from every
 * mob halfway and at the end (mobs closing in at AUTOPILOT_MOB_CLOSE_IN); among those the one with the most room to the nearest mob wins, minus soft zones (props,
 * mud) it would stand in and a little for running along the lanes. No safe direction → no dodge: one shot costs less
 * than walking into the crowd.
 */
export function dodgeMove(player: Point, lanes: readonly DangerLane[], mobs: readonly Mob[], speed: number, zones: readonly DangerZone[] = [], soft: readonly DangerZone[] = []): Point | null {
  const due = lanes.filter((l) => {
    const t = laneImpact(player, l)
    return t !== null && t <= AUTOPILOT_DODGE_WINDOW
  })
  if (due.length === 0) return null
  const reach = speed * AUTOPILOT_DODGE_STEP
  let best: Point | null = null
  let bestScore = -Infinity
  for (let i = 0; i < AUTOPILOT_DODGE_DIRECTIONS; i++) {
    const a = (i / AUTOPILOT_DODGE_DIRECTIONS) * Math.PI * 2
    const dir = { x: Math.cos(a), y: Math.sin(a) }
    const mid = { x: player.x + dir.x * reach * 0.5, y: player.y + dir.y * reach * 0.5 }
    const end = { x: player.x + dir.x * reach, y: player.y + dir.y * reach }
    // out of every due lane at the end, moving away from its line (never across it)
    const clears = due.every((l) => {
      const side = laneSide(player, l)
      const sign = side >= 0 ? 1 : -1
      return (dir.x * -l.dy + dir.y * l.dx) * sign > 0.2 && Math.abs(laneSide(end, l)) >= l.r + AUTOPILOT_LANE_MARGIN
    })
    if (!clears) continue
    if (zones.some((z) => Math.hypot(end.x - z.x, end.y - z.y) < z.r + AUTOPILOT_ZONE_MARGIN)) continue
    let room = Infinity
    for (const m of mobs) {
      const body = PLAYER_RADIUS + (m.r ?? ENEMY_RADIUS)
      const closeIn = AUTOPILOT_MOB_CLOSE_IN * AUTOPILOT_DODGE_STEP
      room = Math.min(room, Math.hypot(mid.x - m.x, mid.y - m.y) - body - closeIn * 0.5, Math.hypot(end.x - m.x, end.y - m.y) - body - closeIn)
    }
    if (room < AUTOPILOT_DODGE_CLEARANCE) continue
    let score = Math.min(room, AUTOPILOT_DANGER_RADIUS)
    for (const z of soft) {
      const d = Math.hypot(end.x - z.x, end.y - z.y)
      if (d < z.r) score -= 2 * (z.r - d)
    }
    for (const l of due) score -= 6 * Math.abs(dir.x * l.dx + dir.y * l.dy)
    if (score > bestScore) {
      bestScore = score
      best = dir
    }
  }
  return best
}

/**
 * Dev bot for watching battles: a joystick vector (length ≤ 1) that backs away from nearby enemies, drifts
 * toward coins, drifts out of soft zones (mud), plus a slow wander. It is deliberately imperfect, so it still gets hit.
 * Danger zones (boss warnings) override the rest until it is out of them; then shots about to hit it (`lanes`) are
 * dodged when a safe direction exists (`dodgeMove`, at the bot's move `speed`). Bosses in `bosses` are fought
 * in safe windows and kept off otherwise (`kiteMove`) on top of the usual mob push, soft zones and coins; coins near a kited boss are left alone.
 */
export function autopilotMove(player: Point, enemies: readonly Mob[], coins: readonly Point[], t: number, zones: readonly DangerZone[] = [], soft: readonly DangerZone[] = [], lanes: readonly DangerLane[] = [], speed = 80, bosses: readonly Kite[] = []): Point {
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
  const dodge = dodgeMove(player, lanes, enemies, speed, zones, soft)
  if (dodge) return dodge
  const kite = kiteMove(player, bosses, enemies, t)
  x += kite.x
  y += kite.y
  for (const e of enemies) {
    // kited bosses are steered by kiteMove
    if (e.boss && bosses.length > 0) continue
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
    if (bosses.some((b) => Math.hypot(c.x - b.x, c.y - b.y) < (b.safe ? b.hold : b.out) + 12)) continue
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
