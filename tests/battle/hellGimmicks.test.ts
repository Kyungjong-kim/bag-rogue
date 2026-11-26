import { describe, expect, it } from 'vitest'
import { ALTAR_CLOCK, ALTAR_EVERY, ALTAR_FIRST, ALTAR_MAX_ALIVE, ALTAR_SUMMONS, ALTAR_SUMMON_MARK, CRACK_HALF_WIDTH, altarSummonPoint, VENT_EVERY, fissureVent, onCrack, stepAltar, ventCycle, ventOffset, type AltarClock } from '../../src/battle/hellGimmicks'
import { HELL_FIELD, altarsIn, cracksIn, hellHazardNear, lavaIn, ventsIn } from '../../src/battle/hellField'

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

describe('hell placement: start distances', () => {
  const rect = { x: -2000, y: -2000, w: 4000, h: 4000 }

  it('keeps every kind clear of the start', () => {
    for (const p of lavaIn(rect, 3)) expect(Math.hypot(p.x, p.y)).toBeGreaterThanOrEqual(HELL_FIELD.pool.safe)
    for (const v of ventsIn(rect, 3)) expect(Math.hypot(v.x, v.y)).toBeGreaterThanOrEqual(HELL_FIELD.vent.safe)
    for (const a of altarsIn(rect, 3)) expect(Math.hypot(a.x, a.y)).toBeGreaterThanOrEqual(HELL_FIELD.altar.safe)
    for (const c of cracksIn(rect, 3)) expect(Math.hypot(c.x, c.y)).toBeGreaterThanOrEqual(HELL_FIELD.crack.safe)
  })
})

describe('altar summon (QA 22)', () => {
  it('stands each imp up beside the altar, alternating sides, on a short-lived summon ring', () => {
    const altar = { x: 100, y: 50 }
    expect([0, 1, 2].map((i) => altarSummonPoint(altar, i))).toEqual([{ x: 86, y: 56 }, { x: 114, y: 56 }, { x: 86, y: 56 }])
    expect(ALTAR_SUMMON_MARK.ms).toBeLessThan(500)
  })
})

describe('hell hazards near a point', () => {
  it('finds the cracks, vents, lava and altar sigils that hellField places', () => {
    for (let seed = 1; seed <= 5; seed++) {
      const rect = { x: -600, y: -600, w: 1200, h: 1200 }
      for (const c of cracksIn(rect, seed)) expect(hellHazardNear(c.points[2] ?? c, 0, seed)).toBe(true)
      for (const v of ventsIn(rect, seed)) expect(hellHazardNear(v, 0, seed)).toBe(true)
      for (const l of lavaIn(rect, seed)) expect(hellHazardNear(l, 0, seed)).toBe(true)
      for (const a of altarsIn(rect, seed)) expect(hellHazardNear({ x: a.collider.x + 40, y: a.collider.y }, 0, seed)).toBe(true)
    }
    // the start stays clear of every hazard (each keeps its `safe` distance)
    for (let seed = 1; seed <= 5; seed++) expect(hellHazardNear({ x: 0, y: 0 }, 20, seed)).toBe(false)
  })
})
