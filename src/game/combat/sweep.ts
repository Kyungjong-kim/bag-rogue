/**
 * Sword sweep angles (no Phaser import, unit-tested). The blade turns exactly `2 × halfAngle` across the
 * target direction; callers drive `t` from 0 to 1 instead of tweening `rotation`, because Phaser wraps
 * rotation into [-π, π] and a tween across that seam spins the blade a whole extra turn.
 */
export function sweepRotation(angle: number, halfAngle: number, dir: 1 | -1, t: number): number {
  // Sprites point up at rotation 0, so add π/2 to aim the blade along `angle`.
  return angle - dir * halfAngle + dir * 2 * halfAngle * t + Math.PI / 2
}

/** Progress window where a thrust sits at full reach, fully opaque, so the hit is readable. */
export const THRUST_HOLD: readonly [number, number] = [0.3, 0.65]

/** Thrust (dagger stab, spear pierce) at progress `t`: `out` is the share of reach, `alpha` the opacity. */
export function thrustPose(t: number): { out: number; alpha: number } {
  const [hold, release] = THRUST_HOLD
  if (t < hold) {
    const k = t / hold
    return { out: 0.2 + 0.8 * (1 - (1 - k) * (1 - k)), alpha: 1 }
  }
  if (t <= release) return { out: 1, alpha: 1 }
  const k = Math.min(1, (t - release) / (1 - release))
  return { out: 1 - 0.6 * k, alpha: 1 - k }
}

/** Thrust length (ms): `base`, shortened to 75% of the cooldown so one weapon's thrusts never overlap. */
export function thrustMs(base: number, cooldownSec: number): number {
  return Math.min(base, cooldownSec * 1000 * 0.75)
}

/** Widest a fanned sword turns from the target, as a share of its cone's half-angle: every copy still hits it. */
const FAN_REACH = 0.9

/** Angle offset of sword copy `index` of `count`: copies spread evenly across ±90% of the half-angle. */
export function fanOffset(slot: { index: number; count: number }, halfAngle: number): number {
  if (slot.count < 2) return 0
  return (slot.index / (slot.count - 1) - 0.5) * 2 * FAN_REACH * halfAngle
}
