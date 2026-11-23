/**
 * Sword sweep angles (no Phaser import, unit-tested). The blade turns exactly `2 × halfAngle` across the
 * target direction; callers drive `t` from 0 to 1 instead of tweening `rotation`, because Phaser wraps
 * rotation into [-π, π] and a tween across that seam spins the blade a whole extra turn.
 */
export function sweepRotation(angle: number, halfAngle: number, dir: 1 | -1, t: number): number {
  // Sprites point up at rotation 0, so add π/2 to aim the blade along `angle`.
  return angle - dir * halfAngle + dir * 2 * halfAngle * t + Math.PI / 2
}
