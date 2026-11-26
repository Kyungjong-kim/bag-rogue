import type { Point } from './geometry'

/** Hell enemies (hell spec §0): the chort's charge and the player's burn. Engine-free; `BattleWorld` plays them. */

/** Chort charge: starts within this range, warns (body flashes red, lane locked toward the player), rushes, cools down. */
export const CHORT_CHARGE = { range: 120, warn: 0.5, rush: 0.6, speed: 180, cooldown: 1.5, reaim: 0.3 } as const
/** Charges in a row: the chort brute (elite) charges twice, with a short re-aim between. */
export const CHARGE_LEGS: Readonly<Record<string, number>> = { chort: 1, 'chort-brute': 2 }

export interface ChargeState {
  mode: 'walk' | 'warn' | 'rush' | 'cool'
  timer: number
  /** Unit direction, locked when the warning starts. */
  dir: Point | null
  /** Charges done in this run of charges. */
  leg: number
}

export const NO_CHARGE: ChargeState = { mode: 'walk', timer: 0, dir: null, leg: 0 }

/** One charger step (`toPlayer` = charger → player); `warned` when a warning starts (lock and draw the lane). */
export function stepCharge(state: ChargeState, dt: number, toPlayer: Point, legs: number): { state: ChargeState; warned: boolean } {
  const d = Math.hypot(toPlayer.x, toPlayer.y)
  const aim = (): Point => (d > 0 ? { x: toPlayer.x / d, y: toPlayer.y / d } : { x: 1, y: 0 })
  if (state.mode === 'walk') {
    if (d > CHORT_CHARGE.range) return { state, warned: false }
    return { state: { mode: 'warn', timer: CHORT_CHARGE.warn, dir: aim(), leg: 0 }, warned: true }
  }
  const timer = state.timer - dt
  if (timer > 0) return { state: { ...state, timer }, warned: false }
  if (state.mode === 'warn') return { state: { ...state, mode: 'rush', timer: CHORT_CHARGE.rush }, warned: false }
  if (state.mode === 'rush') {
    if (state.leg + 1 < legs) return { state: { mode: 'warn', timer: CHORT_CHARGE.reaim, dir: aim(), leg: state.leg + 1 }, warned: true }
    return { state: { mode: 'cool', timer: CHORT_CHARGE.cooldown, dir: null, leg: 0 }, warned: false }
  }
  return { state: NO_CHARGE, warned: false }
}

/** The lane a charge covers from `from` along its locked direction (for the warning and the bot): rush length + body. */
export const chargeLaneLength = (radius: number): number => CHORT_CHARGE.speed * CHORT_CHARGE.rush + radius

// ---------------------------------------------------------------- wogol

/** Wogol fireball: aim time, hit radius (fireball 6 + player), and the burn it leaves. */
export const WOGOL_AIM = 0.5
export const WOGOL_FIREBALL_RADIUS = 6
export const WOGOL_BURN = { dps: 3, duration: 3 } as const

// ---------------------------------------------------------------- player burn

/** Burning player: damage per second for this many seconds more, ticking once a second (no stacking, the stronger wins). */
export interface PlayerBurn {
  dps: number
  left: number
  /** Seconds until the next tick. */
  tick: number
}

export const BURN_TICK = 1

/** Sets the player alight: refreshes the time, keeps the stronger damage; a fresh burn ticks after BURN_TICK s. */
export function applyPlayerBurn(burn: PlayerBurn | null, dps: number, duration: number): PlayerBurn {
  if (!burn) return { dps, left: duration, tick: BURN_TICK }
  return { dps: Math.max(burn.dps, dps), left: Math.max(burn.left, duration), tick: burn.tick }
}

/** Advances the burn: the damage due this step (whole ticks) and what is left (null once it is out). */
export function stepPlayerBurn(burn: PlayerBurn | null, dt: number): { burn: PlayerBurn | null; damage: number } {
  if (!burn) return { burn: null, damage: 0 }
  let tick = burn.tick - dt
  let damage = 0
  while (tick <= 1e-9) {
    damage += burn.dps * BURN_TICK
    tick += BURN_TICK
  }
  const left = burn.left - dt
  return { burn: left > 1e-9 ? { ...burn, left, tick } : null, damage }
}
