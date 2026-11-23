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
