/** Steps that end a battle, in order: clear the field, then the hero's death dust, the end banner, the result screen. */
export type EndStep = 'clear' | 'dust' | 'banner' | 'ended'

/** Ms between the end banner and the result screen. */
export const END_BANNER_TIME = 1200

/**
 * When each end step runs (ms after the battle ends), in the order they must run. The dust comes after the clear,
 * which removes every live effect (QA 21), and the banner waits `dustMs` for it to play out (QA 20). No dust: 0.
 */
export function endPlan(dustMs: number): { step: EndStep; at: number }[] {
  return [
    { step: 'clear', at: 0 },
    ...(dustMs > 0 ? [{ step: 'dust' as const, at: 0 }] : []),
    { step: 'banner', at: dustMs },
    { step: 'ended', at: dustMs + END_BANNER_TIME },
  ]
}
