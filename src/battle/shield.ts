import type { Point } from './geometry'

/** Orc shaman shield (fortress spec §2.1), engine-free: who gets shielded and how a shield soaks damage. */

/** Seconds between casts, cast radius, most allies shielded per cast, base absorb (× wave hpMult × stage hpScale). */
export const SHIELD_EVERY = 4
export const SHIELD_RADIUS = 60
export const SHIELD_TARGETS = 3
export const SHIELD_ABSORB = 10
/** Seconds a shield lasts before it fades (unspent absorb is lost), so shields can't pile up over a wave. */
export const SHIELD_DURATION = 6

export interface ShieldCandidate extends Point {
  shielded: boolean
  boss: boolean
}

/** Indices into `others` of up to `max` nearest unshielded allies within `radius` (never the caster itself or a boss). */
export function pickShieldTargets<T extends ShieldCandidate>(caster: T, others: readonly T[], max: number, radius: number): number[] {
  return others
    .map((o, i) => ({ i, o, d: Math.hypot(o.x - caster.x, o.y - caster.y) }))
    .filter(({ o, d }) => o !== caster && !o.boss && !o.shielded && d <= radius)
    .sort((a, b) => a.d - b.d)
    .slice(0, max)
    .map(({ i }) => i)
}

/** Damage hits the shield first: what is left of the shield and the damage that goes through to HP. */
export function absorb(shield: number, damage: number): { shield: number; rest: number } {
  const soaked = Math.min(Math.max(0, shield), damage)
  return { shield: shield - soaked, rest: damage - soaked }
}
