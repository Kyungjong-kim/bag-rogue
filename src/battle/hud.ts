/** HUD feedback rules (engine-free). */

/** Below this HP fraction the HP bar blinks. */
export const LOW_HP_FRACTION = 0.3
/** After a hit the lost HP stays visible as a white "ghost" segment this long (s)… */
export const HP_GHOST_HOLD = 0.35
/** …then shrinks at this fraction of max HP per second. */
export const HP_GHOST_RATE = 0.6

export interface HpGhost {
  value: number
  hold: number
}

export const createHpGhost = (hp: number): HpGhost => ({ value: hp, hold: 0 })

/** A hit restarts the hold so the lost chunk stays readable. */
export function holdHpGhost(ghost: HpGhost): HpGhost {
  return { ...ghost, hold: HP_GHOST_HOLD }
}

/** Advances the ghost: it never sits below current HP (regen) and drains toward it once the hold ends. */
export function stepHpGhost(ghost: HpGhost, hp: number, maxHp: number, dt: number): HpGhost {
  if (ghost.value <= hp) return { value: hp, hold: 0 }
  if (ghost.hold > 0) return { value: ghost.value, hold: Math.max(0, ghost.hold - dt) }
  return { value: Math.max(hp, ghost.value - HP_GHOST_RATE * maxHp * dt), hold: 0 }
}

export const isLowHp = (hp: number, maxHp: number): boolean => hp > 0 && hp / maxHp < LOW_HP_FRACTION
