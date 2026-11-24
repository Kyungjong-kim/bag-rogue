import { describe, expect, it } from 'vitest'
import { THRUST_HOLD, fanOffset, sweepRotation, thrustMs, thrustPose } from '../../src/game/combat/sweep'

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

describe('thrust', () => {
  it('shoots out, holds fully visible at full reach, then pulls back and fades', () => {
    expect(thrustPose(0).out).toBeLessThan(0.3)
    expect(thrustPose(0).alpha).toBe(1)
    for (const t of [THRUST_HOLD[0], 0.5, THRUST_HOLD[1]]) expect(thrustPose(t)).toEqual({ out: 1, alpha: 1 })
    expect(thrustPose(1).alpha).toBe(0)
    expect(thrustPose(1).out).toBeLessThan(1)
    let prev = -1
    for (let t = 0; t <= THRUST_HOLD[0]; t += 0.01) {
      const { out } = thrustPose(t)
      expect(out).toBeGreaterThanOrEqual(prev)
      expect(out).toBeLessThanOrEqual(1)
      prev = out
    }
  })

  it('fits inside the cooldown so fast weapons never stack their own thrusts', () => {
    expect(thrustMs(300, 2)).toBe(300)
    expect(thrustMs(300, 0.3)).toBeLessThanOrEqual(0.3 * 1000 * 0.8)
    expect(thrustMs(300, 0.3)).toBeGreaterThan(150)
  })
})

describe('sword fan', () => {
  it('leaves a single sword on the target', () => {
    expect(fanOffset({ index: 0, count: 1 }, HALF)).toBe(0)
  })

  it('spreads copies symmetrically, each cone still covering the target', () => {
    for (const count of [2, 3, 4]) {
      const offsets = Array.from({ length: count }, (_, index) => fanOffset({ index, count }, HALF))
      expect(offsets[0]).toBeCloseTo(-(offsets[count - 1] ?? 0))
      for (const o of offsets) expect(Math.abs(o)).toBeLessThan(HALF)
      expect(offsets[count - 1]).toBeGreaterThan(HALF * 0.8)
    }
  })
})
