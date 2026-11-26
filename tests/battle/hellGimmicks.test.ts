import { describe, expect, it } from 'vitest'
import { ALTAR_CLOCK, ALTAR_EVERY, ALTAR_FIRST, ALTAR_MAX_ALIVE, ALTAR_SUMMONS, CRACK_HALF_WIDTH, VENT_EVERY, fissureVent, onCrack, stepAltar, ventCycle, ventOffset, type AltarClock } from '../../src/battle/hellGimmicks'
import { HELL_FIELD, altarsIn, cracksIn, lavaIn, ventsIn } from '../../src/battle/hellField'

describe('fire vent', () => {
  it('idles, cracks open in 3 steps over 1 s, erupts 0.6 s, cools 0.5 s, every 5 s', () => {
    const at = (t: number) => fissureVent(t).phase
    expect(at(0)).toBe('idle')
    expect(at(2.95)).toBe('crack1')
    expect(at(3.3)).toBe('crack2')
    expect(at(3.7)).toBe('crack3')
    expect(at(4.0)).toBe('erupt')
    expect(at(4.6)).toBe('cool')
    expect(at(VENT_EVERY + 4.0)).toBe('erupt')
    expect(at(-1)).toBe(at(VENT_EVERY - 1))
  })

  it('starts each vent at its own seeded point of the cycle, and counts eruptions', () => {
    const offsets = ['0,0', '1,0', '2,0', '0,1'].map((k) => ventOffset(k, 7))
    for (const o of offsets) expect(o).toBeGreaterThanOrEqual(0)
    for (const o of offsets) expect(o).toBeLessThan(VENT_EVERY)
    expect(new Set(offsets).size).toBe(offsets.length)
    expect(ventCycle(VENT_EVERY * 2 + 0.1, 0)).toBe(2)
  })
})

describe('lava crack', () => {
  it('burns feet on its line only', () => {
    const crack = [{ x: 0, y: 0 }, { x: 40, y: 0 }, { x: 60, y: 20 }]
    expect(onCrack({ x: 20, y: CRACK_HALF_WIDTH }, crack)).toBe(true)
    expect(onCrack({ x: 20, y: CRACK_HALF_WIDTH + 1 }, crack)).toBe(false)
    expect(onCrack({ x: 50, y: 10 }, crack)).toBe(true)
  })
})

describe('demon altar', () => {
  const run = (clock: AltarClock, seconds: number, near: boolean, alive: number) => {
    let c = clock
    let summoned = 0
    for (let t = 0; t < seconds; t += 0.1) {
      const r = stepAltar(c, 0.1, near, alive)
      c = r.clock
      summoned += r.summon
    }
    return { c, summoned }
  }

  it('summons 2 imps ALTAR_FIRST s after the player comes near, then every ALTAR_EVERY s', () => {
    expect(run(ALTAR_CLOCK, ALTAR_FIRST - 0.2, true, 0).summoned).toBe(0)
    expect(run(ALTAR_CLOCK, ALTAR_FIRST + 0.05, true, 0).summoned).toBe(ALTAR_SUMMONS)
    expect(run(ALTAR_CLOCK, ALTAR_FIRST + ALTAR_EVERY + 0.05, true, 0).summoned).toBe(ALTAR_SUMMONS * 2)
  })

  it('waits while the player is away or its imps are all alive, and never goes over the cap', () => {
    expect(run(ALTAR_CLOCK, 20, false, 0).summoned).toBe(0)
    expect(run(ALTAR_CLOCK, 20, true, ALTAR_MAX_ALIVE).summoned).toBe(0)
    expect(run(ALTAR_CLOCK, ALTAR_FIRST + 0.05, true, ALTAR_MAX_ALIVE - 1).summoned).toBe(1)
  })
})

describe('hell placement (provisional)', () => {
  const rect = { x: -2000, y: -2000, w: 4000, h: 4000 }

  it('keeps every kind clear of the start', () => {
    for (const p of lavaIn(rect, 3)) expect(Math.hypot(p.x, p.y)).toBeGreaterThanOrEqual(HELL_FIELD.pool.safe)
    for (const v of ventsIn(rect, 3)) expect(Math.hypot(v.x, v.y)).toBeGreaterThanOrEqual(HELL_FIELD.vent.safe)
    for (const a of altarsIn(rect, 3)) expect(Math.hypot(a.x, a.y)).toBeGreaterThanOrEqual(HELL_FIELD.altar.safe)
  })

  it('puts each kind in its own quarter of a chunk, so they never share a spot', () => {
    const spots = [...lavaIn(rect, 5), ...cracksIn(rect, 5).map((c) => ({ key: c.key, x: c.points[1]!.x, y: c.points[1]!.y })), ...ventsIn(rect, 5), ...altarsIn(rect, 5)]
    for (let i = 0; i < spots.length; i++) {
      for (let j = i + 1; j < spots.length; j++) {
        const a = spots[i]!
        const b = spots[j]!
        if (a.key === b.key) expect(Math.hypot(a.x - b.x, a.y - b.y)).toBeGreaterThan(40)
      }
    }
    expect(ventsIn(rect, 5).length).toBeGreaterThan(0)
  })
})
