import { describe, expect, it } from 'vitest'
import { isFarFromView, pointOutside, sideAhead } from '../../src/battle/field'

const view = { x: 100, y: 200, width: 180, height: 320 }

describe('endless field', () => {
  it('places points just outside each side of the view', () => {
    expect(pointOutside(view, 0, 0.5, 24)).toEqual({ x: 76, y: 360 })
    expect(pointOutside(view, 1, 0, 24)).toEqual({ x: 304, y: 200 })
    expect(pointOutside(view, 2, 0.5, 24)).toEqual({ x: 190, y: 176 })
    expect(pointOutside(view, 3, 1, 24)).toEqual({ x: 280, y: 544 })
  })

  it('picks the side the player is heading toward', () => {
    expect(sideAhead({ x: 0, y: 0 })).toBeNull()
    expect(sideAhead({ x: -1, y: 0.3 })).toBe(0)
    expect(sideAhead({ x: 0.9, y: 0.2 })).toBe(1)
    expect(sideAhead({ x: 0.2, y: -0.8 })).toBe(2)
    expect(sideAhead({ x: -0.1, y: 1 })).toBe(3)
  })

  it('flags enemies left far behind the view', () => {
    const diag = Math.hypot(180, 320)
    expect(isFarFromView({ x: 190, y: 360 }, view)).toBe(false)
    expect(isFarFromView({ x: 190, y: 360 + diag - 1 }, view)).toBe(false)
    expect(isFarFromView({ x: 190, y: 360 + diag + 1 }, view)).toBe(true)
  })
})
