import { hashSeed } from '../core/rng'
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

/**
 * Glyph pulse (§3 「문양 맥동」, option B): a light runs round the 12 glow pieces (0 = top, clockwise), then the whole
 * ring breathes to half; a piece shows the larger of the two. Curves ease in and out on a cosine, as in the preview.
 */
export const GLYPH_PIECES = 12
/** Piece i starts at i × stagger, eases to 1 over rise and back to 0 over fall (the light goes round in 1.2 s). */
export const GLYPH_SWEEP = { stagger: 0.1, rise: 0.4, fall: 0.6 } as const
/** At `at` s into the cycle every piece eases to `peak` over rise and back over fall (the approved preview's timing). */
export const GLYPH_BREATHE = { at: 2.0, rise: 0.7, fall: 1.0, peak: 0.5 } as const
/** Cycle lengths always fall in [min, max] s. */
export const GLYPH_CYCLE = { min: 3.5, max: 4.5 } as const
/**
 * Each ring keeps its own base period in [min, max] s, so neighbouring rings slide past each other instead of pulsing
 * together all round (QA 18, 19); every cycle start is nudged by ±wobble s, so a cycle is base ± 2 × wobble long.
 * The wide base range matters more than the wobble: 3.7–4.3 with ±0.1 still left 2% of side-by-side pairs in step for
 * 10 cycles under the best step below.
 */
export const GLYPH_PERIOD = { min: 3.6, max: 4.4, wobble: 0.05 } as const
/**
 * Base periods step across the ring cells by these fractions of the range, shifted by the round seed. Sixths put every
 * cell offset a screen can hold (|dx| ≤ 1, |dy| ≤ 2, including the diagonals) at least 1/6 of the range apart — the
 * most any step pair reaches (searched); the golden-ratio steps left the (1, 1) diagonal 0.032 apart (QA 19).
 */
const GLYPH_PERIOD_STEP = { x: 1 / 6, y: 1 / 3 } as const

/** A ring's pulse clock: its seed (phase, wobble) and its base period. */
export interface GlyphClock {
  seed: number
  period: number
}

/** Seeded unit in [0, 1) for (seed, n); the finaliser spreads neighbouring n. */
function pulseUnit(seed: number, n: number): number {
  let h = hashSeed(seed, n, 0x9e3779b9)
  h = Math.imul(h ^ (h >>> 16), 0x85ebca6b) >>> 0
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35) >>> 0
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296
}

/** The pulse clock of the ring with `candlesIn` key `cx,cy` (its candle cell) for the round `seed`. */
export function glyphClock(seed: number, key: string): GlyphClock {
  const [cx = 0, cy = 0] = key.split(',').map(Number)
  const step = pulseUnit(seed, 0x9a7e) + cx * GLYPH_PERIOD_STEP.x + cy * GLYPH_PERIOD_STEP.y
  return {
    seed: hashSeed(seed, cx, cy, 0x617c),
    period: GLYPH_PERIOD.min + (step - Math.floor(step)) * (GLYPH_PERIOD.max - GLYPH_PERIOD.min),
  }
}

/** Battle time cycle `k` of the ring starts at (each ring offset by up to one period). */
export function glyphCycleStart(k: number, clock: GlyphClock): number {
  return (k - pulseUnit(clock.seed, -1)) * clock.period + (pulseUnit(clock.seed, k) * 2 - 1) * GLYPH_PERIOD.wobble
}

/** Cosine-eased bump `x` s after its start: 0 → peak over rise, back to 0 over fall, 0 outside. */
function bump(x: number, rise: number, fall: number, peak: number): number {
  if (x <= 0 || x >= rise + fall) return 0
  const u = x < rise ? x / rise : 1 - (x - rise) / fall
  return peak * (0.5 - 0.5 * Math.cos(Math.PI * u))
}

/** The whole-ring breath `x` s into a cycle. */
const breath = (x: number): number => bump(x - GLYPH_BREATHE.at, GLYPH_BREATHE.rise, GLYPH_BREATHE.fall, GLYPH_BREATHE.peak)

/** Alpha 0..1 of each glow piece at battle time `t` for the ring with this clock (deterministic). */
export function glyphPulse(t: number, clock: GlyphClock): number[] {
  let k = Math.floor(t / clock.period + pulseUnit(clock.seed, -1)) + 1
  while (glyphCycleStart(k, clock) > t) k--
  // a cycle lights for 3.7 s and may be as short as 3.5 s, so the last one's breath can run into this one
  const x = t - glyphCycleStart(k, clock)
  const breathe = Math.max(breath(x), breath(t - glyphCycleStart(k - 1, clock)))
  return Array.from({ length: GLYPH_PIECES }, (_, i) =>
    Math.max(breathe, bump(x - i * GLYPH_SWEEP.stagger, GLYPH_SWEEP.rise, GLYPH_SWEEP.fall, 1)),
  )
}

// ---------------------------------------------------------------- chest visibility

/** A closed chest glints for CHEST_GLINT_TIME s every CHEST_GLINT_EVERY s (each chest on its own phase). */
export const CHEST_GLINT_EVERY = 1.2
export const CHEST_GLINT_TIME = 0.4
/** Each glint shows several stars, the next one starting this much later; the whole chest brightens up to this much with it. */
export const CHEST_GLINT_STAGGER = 0.08
export const CHEST_SHINE = 0.5
/** Closed chests (placed, or the candidates that would be placed next) this close to the player get an edge arrow when off screen. */
export const CHEST_ARROW_RANGE = 400

/** Glint brightness 0..1 at time `t` for chest `key` (a quick rise and fall, 0 between glints). */
export function chestGlint(t: number, key: string, seed: number): number {
  const phase = (t + keyUnit(key, seed ^ 0x61e7) * CHEST_GLINT_EVERY) % CHEST_GLINT_EVERY
  if (phase >= CHEST_GLINT_TIME) return 0
  return Math.sin((phase / CHEST_GLINT_TIME) * Math.PI)
}

