/** Impact emphasis rules (engine-free): when to freeze the battle for a moment and how big a damage number is. */

/** Freeze lengths in seconds. */
export const HIT_STOP = {
  playerHit: 0.06,
  eliteKill: 0.07,
  bossHeavyHit: 0.03,
  bossKill: 0.18,
} as const

/** Minimum time between two freezes (battle seconds); a boss kill ignores it. */
export const HIT_STOP_COOLDOWN = 0.35

/** Damage at or above these values gets a bigger number (tier 1 and 2). */
export const BIG_DAMAGE = 15
export const HUGE_DAMAGE = 40

export type DamageTier = 0 | 1 | 2

export function damageTier(amount: number): DamageTier {
  return amount >= HUGE_DAMAGE ? 2 : amount >= BIG_DAMAGE ? 1 : 0
}

/** Seconds to freeze for a hit on an enemy (0 for none). */
export function hitStopFor(hit: { damage: number; killed: boolean; boss: boolean; elite: boolean }): number {
  if (hit.boss) return hit.killed ? HIT_STOP.bossKill : damageTier(hit.damage) >= 1 ? HIT_STOP.bossHeavyHit : 0
  return hit.killed && hit.elite ? HIT_STOP.eliteKill : 0
}

export interface HitStopState {
  /** Seconds of freeze left. */
  left: number
  /** Battle time before which a new (non-forced) freeze is ignored. */
  readyAt: number
}

export const NO_HIT_STOP: HitStopState = { left: 0, readyAt: 0 }

export function requestHitStop(state: HitStopState, seconds: number, now: number, force = false): HitStopState {
  if (seconds <= 0 || (!force && now < state.readyAt)) return state
  return { left: Math.max(state.left, seconds), readyAt: now + HIT_STOP_COOLDOWN }
}

/** Spends real time on the freeze; while `left > 0` the battle does not advance. */
export function tickHitStop(state: HitStopState, realDt: number): HitStopState {
  return state.left > 0 ? { ...state, left: Math.max(0, state.left - realDt) } : state
}
