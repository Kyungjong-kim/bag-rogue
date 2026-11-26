import { FX_ANIMS } from '../art/gen/fx'

/**
 * The death look of a non-boss body: a white flash, a pop to `scale` × that fades out over `ms`, and the `fx` puff on
 * its position. The 0x72 cast's look, kept for the original cast too (user, 2026-11-26: it reads better than the dust).
 */
export const DEATH_POP = { scale: 1.35, ms: 140, fx: 'fx_death_poof' } as const

/** Ms until the death look has played out: the longer of the pop and the puff (the end banner waits for it). */
export function deathTime(): number {
  const fx = FX_ANIMS[DEATH_POP.fx]
  return Math.max(DEATH_POP.ms, fx ? (fx.frames * 1000) / fx.fps : 0)
}
