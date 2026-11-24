import { SPIN_HIT_COOLDOWN } from './constants'

/**
 * Where each active spin's hammer sits and when its hits begin. Spins that started on the same tick
 * (copies of the hammer fire together) spread evenly around the player, and each one's hits trail the
 * previous by a fraction of the hit cooldown, so every hammer shows its own damage numbers.
 * The delay stays under one cooldown, so each hammer still lands the same number of hits per spin.
 */
export function spinLayout(starts: readonly number[]): { angle: number; delay: number }[] {
  return starts.map((start, i) => {
    const group = starts.filter((s) => s === start).length
    const rank = starts.slice(0, i).filter((s) => s === start).length
    return { angle: (2 * Math.PI * rank) / group, delay: (SPIN_HIT_COOLDOWN * rank) / group }
  })
}
