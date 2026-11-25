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

describe('ellipse colliders (pools)', () => {
  // a wide pool: horizontal radius 20, vertical 6; the player is a 6 px circle, so the grown shape is 26 x 12
  const pool = { x: 100, y: 50, r: 20, ry: 6 }

  it('pushes out along the horizontal axis to the grown edge', () => {
    const p = pushOut({ x: 120, y: 50 }, 6, [pool])
    expect(p.x).toBeCloseTo(126)
    expect(p.y).toBeCloseTo(50)
    const q = pushOut({ x: 78, y: 50 }, 6, [pool])
    expect(q.x).toBeCloseTo(74)
  })

  it('pushes out along the vertical axis to the grown edge, much closer than the horizontal one', () => {
    const p = pushOut({ x: 100, y: 58 }, 6, [pool])
    expect(p.x).toBeCloseTo(100)
    expect(p.y).toBeCloseTo(62)
    const q = pushOut({ x: 100, y: 40 }, 6, [pool])
    expect(q.y).toBeCloseTo(38)
  })

  it('handles the tips and the exact centre', () => {
    // just inside the right tip: out to the tip, no vertical jump
    const tip = pushOut({ x: 125.5, y: 50.2 }, 6, [pool])
    expect(blockedBy(tip, 6, [pool])).toBe(false)
    expect(Math.abs(tip.y - 50)).toBeLessThan(1)
    expect(tip.x).toBeGreaterThan(125.5)
    const centre = pushOut({ x: 100, y: 50 }, 6, [pool])
    expect(blockedBy(centre, 6, [pool])).toBe(false)
  })

  it('lets a step along the long side slide instead of stopping', () => {
    // touching the top edge and stepping down-right into it: the sideways part survives
    const p = pushOut({ x: 110, y: 40 }, 6, [pool])
    expect(p.x).toBeGreaterThan(108)
    expect(blockedBy(p, 6, [pool])).toBe(false)
  })

  it('blocks inside the grown ellipse only, and leaves circles unchanged', () => {
    expect(blockedBy({ x: 125, y: 50 }, 6, [pool])).toBe(true)
    expect(blockedBy({ x: 100, y: 61 }, 6, [pool])).toBe(true)
    expect(blockedBy({ x: 100, y: 63 }, 6, [pool])).toBe(false)
    expect(blockedBy({ x: 122, y: 58 }, 6, [pool])).toBe(false)
    // a circle collider has no ry and behaves exactly as before
    expect(pushOut({ x: 8, y: 0 }, 6, [{ x: 0, y: 0, r: 7 }]).x).toBeCloseTo(13)
  })
})
