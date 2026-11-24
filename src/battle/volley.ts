import type { WeaponPattern } from '../core/data/items'
import { tickCooldown } from './status'

/** The parts of a weapon the firing clock needs. */
export interface VolleyWeapon {
  weaponId: string
  cooldown: number
  /** Spinning weapons (the hammer) keep their copies together: side by side they read as several hammers. */
  pattern?: WeaponPattern
}

/** One countdown per weapon; the first attack comes half a cooldown into the round. */
export function createWeaponTimers(weapons: readonly VolleyWeapon[]): { left: number }[] {
  return weapons.map((w) => ({ left: w.cooldown * 0.5 }))
}

/**
 * Advances cooldowns and calls `fire(i)` per due attack (false = nothing to hit, wait at ready).
 * Copies of one weapon take turns, each still once per cooldown, so two daggers alternate; spinning
 * weapons are the exception and fire their copies together.
 */
export function tickWeapons(
  weapons: readonly VolleyWeapon[],
  timers: { left: number }[],
  dt: number,
  fire: (index: number) => boolean,
): void {
  const copies = new Map<string, number>()
  for (const w of weapons) copies.set(w.weaponId, (copies.get(w.weaponId) ?? 0) + 1)

  weapons.forEach((w, i) => {
    const timer = timers[i]
    if (!timer) return
    for (let n = tickCooldown(timer, w.cooldown, dt); n > 0; n--) {
      if (!fire(i)) {
        timer.left = 0
        break
      }
      const count = copies.get(w.weaponId) ?? 1
      if (count < 2 || w.pattern === 'spin') continue
      weapons.forEach((other, j) => {
        const t = timers[j]
        if (j === i || other.weaponId !== w.weaponId || !t) return
        t.left = Math.max(t.left, other.cooldown / count)
      })
    }
  })
}
