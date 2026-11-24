import { describe, expect, it } from 'vitest'
import { SPIT_LIFT, SPIT_POOL, SPIT_POOL_LIFE, SPIT_POOL_MAX, addPool, poolAlpha, spitArc, tickPools } from '../../src/battle/spit'
import { inPuddle } from '../../src/battle/puddles'

describe('mud spit', () => {
  const from = { x: 0, y: 0 }
  const to = { x: 100, y: 40 }

  it('arcs from the mouth to the target, peaking at the middle', () => {
    expect(spitArc(from, to, 0)).toEqual(from)
    expect(spitArc(from, to, 1)).toEqual(to)
    const mid = spitArc(from, to, 0.5)
    expect(mid.x).toBeCloseTo(50)
    expect(mid.y).toBeCloseTo(20 - SPIT_LIFT)
    expect(spitArc(from, to, 2)).toEqual(to)
  })

  it('keeps at most three pools, dropping the oldest', () => {
    let pools = addPool([], { x: 1, y: 0 })
    for (const x of [2, 3, 4]) pools = addPool(pools, { x, y: 0 })
    expect(pools).toHaveLength(SPIT_POOL_MAX)
    expect(pools.map((p) => p.x)).toEqual([2, 3, 4])
    expect(pools[0]).toMatchObject({ ...SPIT_POOL, age: 0 })
  })

  it('ages pools and drops the expired ones', () => {
    const pools = tickPools(addPool([], { x: 0, y: 0 }), SPIT_POOL_LIFE - 0.1)
    expect(pools).toHaveLength(1)
    expect(pools[0]?.age).toBeCloseTo(SPIT_POOL_LIFE - 0.1)
    expect(tickPools(pools, 0.2)).toHaveLength(0)
  })

  it('fades only over the last second', () => {
    expect(poolAlpha({ age: 0 })).toBe(1)
    expect(poolAlpha({ age: SPIT_POOL_LIFE - 1 })).toBe(1)
    expect(poolAlpha({ age: SPIT_POOL_LIFE - 0.5 })).toBeCloseTo(0.5)
    expect(poolAlpha({ age: SPIT_POOL_LIFE })).toBe(0)
  })

  it('pools work with the ellipse test', () => {
    const pools = addPool([], { x: 10, y: 10 })
    expect(inPuddle({ x: 10 + SPIT_POOL.rx - 1, y: 10 }, pools)).toBe(true)
    expect(inPuddle({ x: 10, y: 10 + SPIT_POOL.ry + 1 }, pools)).toBe(false)
  })
})
