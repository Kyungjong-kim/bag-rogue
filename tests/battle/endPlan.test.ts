import { describe, expect, it } from 'vitest'
import { END_BANNER_TIME, endPlan } from '../../src/battle/endPlan'

describe('battle end plan', () => {
  it('plays the hero death look after the field clear (which removes live effects), then the banner once it is done (QA 20, 21)', () => {
    const plan = endPlan(500)
    expect(plan.map((s) => s.step)).toEqual(['clear', 'death', 'banner', 'ended'])
    expect(plan.findIndex((s) => s.step === 'death')).toBeGreaterThan(plan.findIndex((s) => s.step === 'clear'))
    expect(plan.find((s) => s.step === 'banner')?.at).toBe(500)
    expect(plan.find((s) => s.step === 'ended')?.at).toBe(500 + END_BANNER_TIME)
  })

  it('without a hero death look: clear, banner at once, result screen 1.2 s later', () => {
    expect(endPlan(0)).toEqual([
      { step: 'clear', at: 0 },
      { step: 'banner', at: 0 },
      { step: 'ended', at: END_BANNER_TIME },
    ])
  })
})
