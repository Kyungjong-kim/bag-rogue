import type { WeaponPattern } from '../core/data/items'
import { tickCooldown } from './status'

/** The parts of a weapon the firing clock needs. */
export interface VolleyWeapon {
  weaponId: string
  cooldown: number
  /** Spinning and sweeping weapons keep their copies together (see `siblingGap`). */
  pattern?: WeaponPattern
}

/** Seconds between the swings of sword copies: one quick cascade, so each fanned sweep (and its numbers) reads apart. */
export const SWEEP_STAGGER = 0.08

/**
 * How long a copy waits after a sibling attacks. Most weapons alternate (cooldown ÷ copies); hammers spin
 * together, spread around the player; swords swing in a quick cascade, fanned out around the target.
 */
function siblingGap(w: VolleyWeapon, count: number): number {
  if (w.pattern === 'spin') return 0
  if (w.pattern === 'arc') return SWEEP_STAGGER
  return w.cooldown / count
}

/** Each weapon's place among the copies of the same weapon (e.g. which way a sword fans out). */
export interface CopySlot {
  index: number
  count: number
}

export function copySlots(weapons: readonly VolleyWeapon[]): CopySlot[] {
  const counts = new Map<string, number>()
  for (const w of weapons) counts.set(w.weaponId, (counts.get(w.weaponId) ?? 0) + 1)
  const seen = new Map<string, number>()
  return weapons.map((w) => {
    const index = seen.get(w.weaponId) ?? 0
    seen.set(w.weaponId, index + 1)
    return { index, count: counts.get(w.weaponId) ?? 1 }
  })
}

/** One countdown per weapon; the first attack comes half a cooldown into the round. */
export function createWeaponTimers(weapons: readonly VolleyWeapon[]): { left: number }[] {
  return weapons.map((w) => ({ left: w.cooldown * 0.5 }))
}

/**
 * Advances cooldowns and calls `fire(i)` per due attack (false = nothing to hit, wait at ready).
 * Copies of one weapon take turns, each still once per cooldown, so two daggers alternate; hammers and
 * swords keep their copies together instead (see `siblingGap`).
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
      if (count < 2) continue
      weapons.forEach((other, j) => {
        const t = timers[j]
        if (j === i || other.weaponId !== w.weaponId || !t) return
        t.left = Math.max(t.left, siblingGap(other, count))
      })
    }
  })
}
