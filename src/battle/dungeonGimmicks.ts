import type { Point } from './geometry'

/**
 * Dungeon gimmick rules (dungeon spec §1-§3), pure: treasure chest admission, opening and seeded outcome, the living
 * tomb's rising clock, the cursed candle ring's damage cut. Placement lives in `dungeon.ts` (`chestsIn`, `candlesIn`)
 * and `fieldDeco.ts` (`tombsIn`); the battle wiring in `game/combat/dungeon.ts`. Tomb and candelabrum HP and coins go
 * through the shared structure rules (`STRUCTURE_HP`, `STRUCTURE_COINS` in `camp.ts`); the mimic is an enemy in the
 * dungeon's stage table (HP 80 × wave `hpMult` × `hpScale`, speed 60, damage 9, 5 coins).
 */

/** FNV-1a of a key mixed with the seed, in [0, 1). */
function keyUnit(key: string, seed: number): number {
  let h = (0x811c9dc5 ^ seed) >>> 0
  for (let i = 0; i < key.length; i++) h = Math.imul(h ^ key.charCodeAt(i), 0x01000193) >>> 0
  return h / 4294967296
}

// ---------------------------------------------------------------- treasure chests (§1)

/** At most this many chests are placed in a round: the first candidates to come into view (none in the boss round). */
export const CHEST_PER_ROUND = 2
/** A chest opens when the player's feet come this close to its box centre (world px). */
export const CHEST_OPEN_RANGE = 36
/** Seconds of the opening animation before the outcome shows. */
export const CHEST_OPEN_TIME = 0.4
/** Outcome odds: gold, mimic, gem (they sum to 1). */
export const CHEST_ODDS = { gold: 0.65, mimic: 0.3, gem: 0.05 } as const
/** Gold: this many coins pop out; the chest stays, open and empty. */
export const CHEST_GOLD_COINS = 2
/** Gem: one pickup worth this many coins. */
export const CHEST_GEM_VALUE = 10

export type ChestOutcome = 'gold' | 'mimic' | 'gem'

/** What a chest holds, from its key and the battle's seed. */
export function chestOutcome(key: string, seed: number): ChestOutcome {
  const u = keyUnit(key, seed ^ 0xc4e5)
  return u < CHEST_ODDS.gold ? 'gold' : u < CHEST_ODDS.gold + CHEST_ODDS.mimic ? 'mimic' : 'gem'
}

/**
 * The round's chests after new candidates came into view: the ones already placed, then new candidates in the order
 * they were seen, up to CHEST_PER_ROUND. Later candidates are never placed.
 */
export function admitChests(placed: readonly string[], seen: readonly string[]): string[] {
  const out = [...placed]
  for (const key of seen) {
    if (out.length >= CHEST_PER_ROUND) break
    if (!out.includes(key)) out.push(key)
  }
  return out
}

/** Do the player's feet open the chest whose box centre is `box`? */
export function chestOpens(feet: Point, box: Point): boolean {
  return Math.hypot(feet.x - box.x, feet.y - box.y) <= CHEST_OPEN_RANGE
}

// ---------------------------------------------------------------- rising tombs (§2)

/** A standing living tomb raises skeletons while the player is this close to its footprint centre (world px). */
export const TOMB_RANGE = 160
/** One skeleton every TOMB_EVERY s; the bone warning shows for the last TOMB_WARN s before it. */
export const TOMB_EVERY = 6
export const TOMB_WARN = 0.6
/** The first skeleton rises this many seconds after the player first comes in range (the clock starts part-wound). */
export const TOMB_FIRST = 2
/** Skeletons one tomb has raised that may be alive at once. */
export const TOMB_MAX_ALIVE = 3

export interface TombClock {
  timer: number
  warning: boolean
}

/** A tomb's clock at the start of the round; it is kept per tomb key and only pauses (never resets) out of range. */
export const TOMB_CLOCK: TombClock = { timer: TOMB_EVERY - TOMB_FIRST, warning: false }

/**
 * Tomb rising clock: runs while the player is near and the tomb has room for another skeleton; once the warning has
 * started it runs on regardless. `warn`: the warning starts this step; `raise`: a skeleton rises this step.
 */
export function stepTomb(clock: TombClock, dt: number, near: boolean, alive: number): { clock: TombClock; warn: boolean; raise: boolean } {
  if (!clock.warning && (!near || alive >= TOMB_MAX_ALIVE)) return { clock, warn: false, raise: false }
  const timer = clock.timer + dt
  if (!clock.warning) {
    const warn = timer >= TOMB_EVERY - TOMB_WARN
    return { clock: { timer, warning: warn }, warn, raise: false }
  }
  if (timer >= TOMB_EVERY) return { clock: { timer: timer - TOMB_EVERY, warning: false }, warn: false, raise: alive < TOMB_MAX_ALIVE }
  return { clock: { timer, warning: true }, warn: false, raise: false }
}

// ---------------------------------------------------------------- cursed candles (§3)

/** While a ring's candelabrum stands, enemies within CURSE_RADIUS of the ring centre take CURSE_DAMAGE_MULT of each hit. */
export const CURSE_RADIUS = 80
export const CURSE_DAMAGE_MULT = 0.7
/** The purple film laid over a cursed enemy. */
export const CURSE_FILM_ALPHA = 0.3

/** Damage multiplier for an enemy at `p` given the centres of the lit rings (the cut does not stack). */
export function curseMult(p: Point, litRings: readonly Point[]): number {
  return litRings.some((r) => Math.hypot(p.x - r.x, p.y - r.y) <= CURSE_RADIUS) ? CURSE_DAMAGE_MULT : 1
}

// ---------------------------------------------------------------- chest visibility

/** A closed chest glints for CHEST_GLINT_TIME s every CHEST_GLINT_EVERY s (each chest on its own phase). */
export const CHEST_GLINT_EVERY = 1.8
export const CHEST_GLINT_TIME = 0.3
/** Closed chests (placed, or the candidates that would be placed next) this close to the player get an edge arrow when off screen. */
export const CHEST_ARROW_RANGE = 400
/** The arrow sits this far inside the view edge (world px). */
export const CHEST_ARROW_INSET = 8

/** Glint brightness 0..1 at time `t` for chest `key` (a quick rise and fall, 0 between glints). */
export function chestGlint(t: number, key: string, seed: number): number {
  const phase = (t + keyUnit(key, seed ^ 0x61e7) * CHEST_GLINT_EVERY) % CHEST_GLINT_EVERY
  if (phase >= CHEST_GLINT_TIME) return 0
  return Math.sin((phase / CHEST_GLINT_TIME) * Math.PI)
}

/**
 * Where an off-screen target's arrow sits: the point where the line from the view centre to `target` leaves the view
 * shrunk by `inset`, and the arrow's angle. Null when the target is inside the view.
 */
export function edgeArrow(view: { x: number; y: number; width: number; height: number }, target: Point, inset = CHEST_ARROW_INSET): { x: number; y: number; angle: number } | null {
  if (target.x >= view.x && target.x <= view.x + view.width && target.y >= view.y && target.y <= view.y + view.height) return null
  const cx = view.x + view.width / 2
  const cy = view.y + view.height / 2
  const dx = target.x - cx
  const dy = target.y - cy
  const hw = view.width / 2 - inset
  const hh = view.height / 2 - inset
  const k = Math.min(dx !== 0 ? hw / Math.abs(dx) : Infinity, dy !== 0 ? hh / Math.abs(dy) : Infinity)
  return { x: cx + dx * k, y: cy + dy * k, angle: Math.atan2(dy, dx) }
}
