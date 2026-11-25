import { describe, expect, it } from 'vitest'
import { POISON_TICK, POISON_TICK_DAMAGE, SPIT_LIFT, SPIT_POOL, SPIT_POOL_LIFE, SPIT_POOL_MAX, addPool, poisonDamageAt, poolAlpha, spitArc, stepPoison, tickPools } from '../../src/battle/spit'
import { inPuddle } from '../../src/battle/puddles'

describe('poison spit', () => {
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
    expect(pools[0]).toMatchObject({ ...SPIT_POOL, age: 0, tickDamage: 0 })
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

  it('stores the per-tick damage on the pool at landing', () => {
    expect(addPool([], { x: 0, y: 0 }, 2)[0]?.tickDamage).toBe(2)
    expect(POISON_TICK_DAMAGE).toBe(0.2)
  })

  it('picks the strongest overlapping pool, 0 outside', () => {
    const pools = addPool(addPool([], { x: 0, y: 0 }, 1), { x: 10, y: 0 }, 3)
    expect(poisonDamageAt({ x: 5, y: 0 }, pools)).toBe(3)
    expect(poisonDamageAt({ x: -25, y: 0 }, pools)).toBe(1)
    expect(poisonDamageAt({ x: 500, y: 0 }, pools)).toBe(0)
  })
})

describe('poison tick timer', () => {
  it('first tick comes after POISON_TICK s inside, not before', () => {
    const a = stepPoison(0, POISON_TICK - 0.1, true)
    expect(a.ticks).toBe(0)
    const b = stepPoison(a.timer, 0.1, true)
    expect(b.ticks).toBe(1)
    expect(b.timer).toBeCloseTo(0)
  })

  it('leaving resets the timer', () => {
    expect(stepPoison(0.4, 0.1, false)).toEqual({ timer: 0, ticks: 0 })
    expect(stepPoison(stepPoison(0.4, 0.1, false).timer, 0.2, true).ticks).toBe(0)
  })

  it('a big dt gives several ticks and keeps the remainder', () => {
    const r = stepPoison(0.1, 1.3, true)
    expect(r.ticks).toBe(2)
    expect(r.timer).toBeCloseTo(0.4)
  })
})
