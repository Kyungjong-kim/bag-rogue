/** Steps that end a battle, in order: clear the field, then the hero's death look, the end banner, the result screen. */
export type EndStep = 'clear' | 'death' | 'banner' | 'ended'

/** Ms between the end banner and the result screen. */
export const END_BANNER_TIME = 1200

/**
 * When each end step runs (ms after the battle ends), in the order they must run. The hero's death look comes after the
 * clear, which removes every live effect (QA 21), and the banner waits `deathMs` for it to play out (QA 20). None: 0.
 */
export function endPlan(deathMs: number): { step: EndStep; at: number }[] {
  return [
    { step: 'clear', at: 0 },
    ...(deathMs > 0 ? [{ step: 'death' as const, at: 0 }] : []),
    { step: 'banner', at: deathMs },
    { step: 'ended', at: deathMs + END_BANNER_TIME },
  ]
}
