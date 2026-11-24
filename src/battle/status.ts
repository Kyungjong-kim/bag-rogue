/** Damage-over-time burn. Re-applying refreshes the duration; it does not stack. */
export interface Burn {
  dps: number
  remaining: number
}

export function applyBurn(current: Burn | null, dps: number, duration: number): Burn {
  return { dps: Math.max(current?.dps ?? 0, dps), remaining: duration }
}

/** Advances a burn by `dt`; returns the damage dealt this tick and the burn left (null when expired). */
export function tickBurn(burn: Burn | null, dt: number): { damage: number; burn: Burn | null } {
  if (!burn) return { damage: 0, burn: null }
  const used = Math.min(dt, burn.remaining)
  const remaining = burn.remaining - used
  return { damage: burn.dps * used, burn: remaining > 0 ? { dps: burn.dps, remaining } : null }
}

/** Fires a weapon on its cooldown. Returns how many attacks happened during `dt` (usually 0 or 1). */
export function tickCooldown(timer: { left: number }, cooldown: number, dt: number): number {
  timer.left -= dt
  let fired = 0
  while (timer.left <= 0) {
    fired += 1
    timer.left += cooldown
  }
  return fired
}

/** Seconds of burn summed into each floating number (burn ticks every frame, too small to show alone). */
export const BURN_NUMBER_EVERY = 1

/** Burn damage not shown yet, and how long it has been gathering. */
export interface BurnNumber {
  pending: number
  clock: number
}

export const NO_BURN_NUMBER: BurnNumber = { pending: 0, clock: 0 }

/** Gathers a frame's burn damage; `show` is the sum to pop every BURN_NUMBER_EVERY seconds, and the rest when the burn ends. */
export function tickBurnNumber(t: BurnNumber, damage: number, dt: number, burning: boolean): { ticker: BurnNumber; show: number | null } {
  const pending = t.pending + damage
  if (!burning) return { ticker: NO_BURN_NUMBER, show: pending > 0 ? pending : null }
  const clock = t.clock + dt
  if (clock >= BURN_NUMBER_EVERY - 1e-9) return { ticker: NO_BURN_NUMBER, show: pending }
  return { ticker: { pending, clock }, show: null }
}
