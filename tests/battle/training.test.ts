import { describe, expect, it } from 'vitest'
import { computeLoadout } from '../../src/core/bag/loadout'
import { NO_MODS } from '../../src/core/data/meta'
import { WEAPONS } from '../../src/core/data/items'
import { createDpsMeter, defaultTraining, meterDps, recordDamage, trainingBag, type TrainingSetup } from '../../src/battle/training'

const loadoutOf = (setup: TrainingSetup) => computeLoadout(trainingBag(setup), 'squire', NO_MODS)

const withWeapons = (picks: TrainingSetup['weapons']): TrainingSetup => ({ ...defaultTraining(), weapons: picks })

describe('training bag', () => {
  it('fields each picked weapon copy at its star, and nothing else', () => {
    const { weapons } = loadoutOf(withWeapons({ spear: { count: 2, star: 3 }, dagger: { count: 1, star: 1 }, bow: { count: 0, star: 2 } }))
    expect(weapons.map((w) => [w.weaponId, w.star])).toEqual([['spear', 3], ['spear', 3], ['dagger', 1]])
    expect(weapons[2]?.damage).toBe(WEAPONS.dagger.damage)
  })

  it('gives every weapon one of each switched-on adjacent accessory, even the tallest', () => {
    const setup = { ...withWeapons({ 'great-hammer': { count: 1, star: 1 }, dagger: { count: 2, star: 1 } }), accessories: { whetstone: true, feather: true, 'fire-charm': true } }
    const plain = loadoutOf({ ...setup, accessories: { whetstone: false, feather: false, 'fire-charm': false } })
    const boosted = loadoutOf(setup)
    boosted.weapons.forEach((w, i) => {
      const base = plain.weapons[i]
      expect(w.damage).toBeCloseTo((base?.damage ?? 0) * 1.2)
      expect(w.cooldown).toBeCloseTo((base?.cooldown ?? 0) / 1.15)
      expect(w.burn).not.toBeNull()
    })
  })

  it('starts with one dagger and one spear', () => {
    expect(loadoutOf(defaultTraining()).weapons.map((w) => w.weaponId).sort()).toEqual(['dagger', 'spear'])
  })
})

describe('dps meter', () => {
  it('averages the damage of the last window, forgetting older hits', () => {
    const m = createDpsMeter(5)
    recordDamage(m, 0.5, 100)
    recordDamage(m, 4, 50)
    expect(meterDps(m, 5)).toBeCloseTo(30)
    expect(meterDps(m, 6)).toBeCloseTo(10)
    expect(meterDps(m, 10)).toBe(0)
  })

  it('divides by the time so far while the window is still filling', () => {
    const m = createDpsMeter(5)
    recordDamage(m, 1, 20)
    expect(meterDps(m, 2)).toBeCloseTo(10)
    expect(meterDps(m, 0)).toBe(0)
  })
})
