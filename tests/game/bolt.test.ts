import { describe, expect, it } from 'vitest'
import { boltPoints } from '../../src/game/combat/bolt'

const seq = (values: number[]) => {
  let i = 0
  return () => values[i++ % values.length] ?? 0.5
}

describe('lightning bolt', () => {
  it('starts and ends exactly on the two points', () => {
    const pts = boltPoints({ x: 0, y: 0 }, { x: 100, y: 0 }, Math.random)
    expect(pts[0]).toEqual({ x: 0, y: 0 })
    expect(pts[pts.length - 1]).toEqual({ x: 100, y: 0 })
  })

  it('zigzags sideways within a limit, more segments for longer hops', () => {
    const short = boltPoints({ x: 0, y: 0 }, { x: 20, y: 0 }, seq([0, 1]))
    const long = boltPoints({ x: 0, y: 0 }, { x: 120, y: 0 }, seq([0, 1]))
    expect(long.length).toBeGreaterThan(short.length)
    const sideways = long.slice(1, -1).map((p) => Math.abs(p.y))
    expect(Math.max(...sideways)).toBeGreaterThan(2)
    for (const d of sideways) expect(d).toBeLessThanOrEqual(8)
    // marches forward along the hop
    long.slice(1).forEach((p, i) => expect(p.x).toBeGreaterThan(long[i]?.x ?? 0))
  })

  it('jitters perpendicular to any direction', () => {
    const pts = boltPoints({ x: 0, y: 0 }, { x: 0, y: 100 }, seq([1]))
    for (const p of pts.slice(1, -1)) expect(Math.abs(p.x)).toBeGreaterThan(0)
  })
})

describe('lightning bolt shape', () => {
  it('kinks to alternate sides every segment, never nearly straight', () => {
    const pts = boltPoints({ x: 0, y: 0 }, { x: 120, y: 0 }, Math.random)
    const kinks = pts.slice(1, -1).map((p) => p.y)
    kinks.slice(1).forEach((y, i) => expect(Math.sign(y)).toBe(-Math.sign(kinks[i] ?? 0)))
    for (const y of kinks) expect(Math.abs(y)).toBeGreaterThanOrEqual(2)
  })
})
