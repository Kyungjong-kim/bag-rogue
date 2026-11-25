import { describe, expect, it } from 'vitest'
import { blockedBy, pushOut } from '../../src/battle/obstacles'

describe('pushOut', () => {
  const rock = { x: 0, y: 0, r: 7 }

  it('leaves a free circle alone', () => {
    expect(pushOut({ x: 20, y: 0 }, 6, [rock])).toEqual({ x: 20, y: 0 })
    expect(pushOut({ x: 5, y: 5 }, 6, [])).toEqual({ x: 5, y: 5 })
  })

  it('pushes an overlapping circle out to touching distance along the normal', () => {
    const p = pushOut({ x: 8, y: 0 }, 6, [rock])
    expect(p.x).toBeCloseTo(13)
    expect(p.y).toBeCloseTo(0)
  })

  it('slides along a collider: the tangent part of a step survives', () => {
    // touching at the top of the rock, stepping diagonally into it
    const p = pushOut({ x: 3, y: -10 }, 6, [rock])
    expect(Math.hypot(p.x, p.y)).toBeCloseTo(13)
    expect(p.x).toBeGreaterThan(2.5)
  })

  it('handles an exactly coincident centre', () => {
    const p = pushOut({ x: 0, y: 0 }, 6, [rock])
    expect(Math.hypot(p.x, p.y)).toBeCloseTo(13)
  })

  it('settles in a gap wide enough for it, between two colliders', () => {
    const a = { x: 0, y: 0, r: 7 }
    const b = { x: 30, y: 0, r: 7 }
    const p = pushOut({ x: 12, y: 0 }, 6, [a, b])
    expect(p.x).toBeCloseTo(13)
    expect(blockedBy(p, 6, [a, b])).toBe(false)
  })

  it('resolves overlap with two colliders at once in a narrow but passable gap', () => {
    const a = { x: 0, y: 0, r: 7 }
    const b = { x: 28, y: 0, r: 7 }
    const p = pushOut({ x: 15, y: 4 }, 6, [a, b])
    expect(blockedBy(p, 6, [a, b])).toBe(false)
  })
})

describe('blockedBy', () => {
  it('is true only on overlap', () => {
    expect(blockedBy({ x: 12, y: 0 }, 6, [{ x: 0, y: 0, r: 7 }])).toBe(true)
    expect(blockedBy({ x: 13, y: 0 }, 6, [{ x: 0, y: 0, r: 7 }])).toBe(false)
  })
})
