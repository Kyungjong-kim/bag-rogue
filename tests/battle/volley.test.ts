import { describe, expect, it } from 'vitest'
import { SWEEP_STAGGER, copySlots, createWeaponTimers, tickWeapons, type VolleyWeapon } from '../../src/battle/volley'

const DT = 0.01

/** Runs the clock for `seconds` and returns each attack as [time, weapon index]. */
function run(weapons: VolleyWeapon[], seconds: number, hasTarget: (t: number) => boolean = () => true) {
  const timers = createWeaponTimers(weapons)
  const shots: [number, number][] = []
  let t = 0
  for (let step = 0; step < Math.round(seconds / DT); step++) {
    t += DT
    tickWeapons(weapons, timers, DT, (i) => {
      if (!hasTarget(t)) return false
      shots.push([t, i])
      return true
    })
  }
  return shots
}

const gaps = (shots: [number, number][]) => shots.slice(1).map(([t], k) => t - (shots[k]?.[0] ?? 0))

describe('weapon volley clock', () => {
  it('alternates two copies of the same weapon half a cooldown apart', () => {
    const shots = run([{ weaponId: 'dagger', cooldown: 1 }, { weaponId: 'dagger', cooldown: 1 }], 6)
    expect(shots.map(([, i]) => i).slice(0, 6)).toEqual([0, 1, 0, 1, 0, 1])
    for (const g of gaps(shots)) expect(g).toBeCloseTo(0.5, 1)
  })

  it('keeps each copy at one attack per cooldown', () => {
    const one = run([{ weaponId: 'dagger', cooldown: 1 }], 10).length
    const two = run([{ weaponId: 'dagger', cooldown: 1 }, { weaponId: 'dagger', cooldown: 1 }], 10)
    expect(two.filter(([, i]) => i === 0)).toHaveLength(one)
    expect(Math.abs(two.filter(([, i]) => i === 1).length - one)).toBeLessThanOrEqual(1)
  })

  it('spreads three copies a third of a cooldown apart', () => {
    const w = { weaponId: 'bow', cooldown: 0.9 }
    const shots = run([w, { ...w }, { ...w }], 5)
    for (const g of gaps(shots)) expect(g).toBeCloseTo(0.3, 1)
  })

  it('leaves different weapons on their own clocks', () => {
    const shots = run([{ weaponId: 'dagger', cooldown: 1 }, { weaponId: 'sword', cooldown: 1 }], 1)
    expect(shots).toHaveLength(2)
    expect(shots[0]?.[0]).toBeCloseTo(shots[1]?.[0] ?? -1, 5)
  })

  it('re-staggers after a stretch with nothing to hit', () => {
    const shots = run(
      [{ weaponId: 'dagger', cooldown: 1 }, { weaponId: 'dagger', cooldown: 1 }],
      6,
      (t) => t > 2,
    )
    expect(shots[0]?.[0]).toBeGreaterThan(2)
    for (const g of gaps(shots)) expect(g).toBeCloseTo(0.5, 1)
  })
})

describe('spinning weapons', () => {
  it('fire their copies together instead of taking turns', () => {
    const w = { weaponId: 'great-hammer', cooldown: 3, pattern: 'spin' as const }
    const shots = run([w, { ...w }], 4)
    expect(shots).toHaveLength(2)
    expect(shots[0]?.[0]).toBeCloseTo(shots[1]?.[0] ?? -1, 5)
  })
})

describe('sweeping weapons', () => {
  it('swing their copies in a quick cascade instead of half a cooldown apart', () => {
    const w = { weaponId: 'longsword', cooldown: 1, pattern: 'arc' as const }
    const shots = run([w, { ...w }, { ...w }], 0.8)
    expect(shots.map(([, i]) => i)).toEqual([0, 1, 2])
    expect((shots[1]?.[0] ?? 0) - (shots[0]?.[0] ?? 0)).toBeCloseTo(SWEEP_STAGGER, 1)
    expect((shots[2]?.[0] ?? 0) - (shots[1]?.[0] ?? 0)).toBeCloseTo(SWEEP_STAGGER, 1)
  })

  it('keeps each copy at one swing per cooldown', () => {
    const w = { weaponId: 'longsword', cooldown: 1, pattern: 'arc' as const }
    const shots = run([w, { ...w }], 10)
    expect(Math.abs(shots.filter(([, i]) => i === 0).length - shots.filter(([, i]) => i === 1).length)).toBeLessThanOrEqual(1)
    expect(shots.filter(([, i]) => i === 0).length).toBe(run([w], 10).length)
  })
})

describe('copy slots', () => {
  it('numbers each copy among copies of the same weapon', () => {
    expect(copySlots([{ weaponId: 'a', cooldown: 1 }, { weaponId: 'b', cooldown: 1 }, { weaponId: 'a', cooldown: 1 }])).toEqual([
      { index: 0, count: 2 },
      { index: 0, count: 1 },
      { index: 1, count: 2 },
    ])
  })
})
