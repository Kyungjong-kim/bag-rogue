import { describe, expect, it } from 'vitest'
import { sweepRotation } from '../../src/game/combat/sweep'

const HALF = Math.PI / 3

describe('sword sweep', () => {
  it('turns exactly the cone width, in the given direction, for any aim', () => {
    for (const angle of [0, Math.PI / 2, Math.PI, -Math.PI, -2.8, 2.9]) {
      for (const dir of [1, -1] as const) {
        const span = sweepRotation(angle, HALF, dir, 1) - sweepRotation(angle, HALF, dir, 0)
        expect(span).toBeCloseTo(dir * 2 * HALF)
        expect(sweepRotation(angle, HALF, dir, 0.5)).toBeCloseTo(angle + Math.PI / 2)
      }
    }
  })
})
