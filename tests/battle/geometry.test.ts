import { describe, expect, it } from 'vitest'
import { angleDiff, chainTargets, clamp, inCone, inLine, nearestIndex, radialAngles, stepToward, withinRadius } from '../../src/battle/geometry'

const O = { x: 0, y: 0 }

describe('geometry', () => {
  it('finds the nearest point within range', () => {
    const pts = [{ x: 50, y: 0 }, { x: 10, y: 10 }, { x: -5, y: 0 }]
    expect(nearestIndex(O, pts, 100)).toBe(2)
    expect(nearestIndex(O, pts, 4)).toBe(-1)
  })

  it('selects points within a radius', () => {
    expect(withinRadius({ x: 10, y: 0 }, [{ x: 0, y: 0 }, { x: 15, y: 0 }, { x: 50, y: 0 }], 10)).toEqual([0, 1])
  })

  it('measures angle differences across the wrap-around', () => {
    expect(angleDiff(0.1, -0.1)).toBeCloseTo(0.2)
    expect(angleDiff(Math.PI - 0.1, -Math.PI + 0.1)).toBeCloseTo(0.2)
  })

  it('keeps cone hits inside the angle and range', () => {
    const pts = [{ x: 20, y: 0 }, { x: 20, y: 20 }, { x: -20, y: 0 }, { x: 60, y: 0 }]
    expect(inCone(O, 0, Math.PI / 3, 40, pts)).toEqual([0, 1])
  })

  it('keeps line hits inside the thrust rectangle', () => {
    const pts = [{ x: 30, y: 2 }, { x: 30, y: 12 }, { x: -5, y: 0 }, { x: 95, y: 0 }]
    expect(inLine(O, 0, 90, 8, pts)).toEqual([0])
  })

  it('chains through nearby targets without repeats', () => {
    const pts = [{ x: 100, y: 0 }, { x: 30, y: 0 }, { x: 160, y: 0 }, { x: 300, y: 0 }]
    expect(chainTargets(O, pts, 120, 70, 4)).toEqual([1, 0, 2])
    expect(chainTargets(O, pts, 10, 70, 4)).toEqual([])
  })

  it('spaces radial angles evenly', () => {
    const a = radialAngles(4)
    expect(a[1]).toBeCloseTo(Math.PI / 2)
    expect(a).toHaveLength(4)
  })

  it('steps toward a target without overshooting', () => {
    expect(stepToward(O, { x: 10, y: 0 }, 4)).toEqual({ x: 4, y: 0 })
    expect(stepToward(O, { x: 3, y: 0 }, 4)).toEqual({ x: 3, y: 0 })
    expect(clamp(5, 0, 3)).toBe(3)
  })
})
