import { describe, expect, it } from 'vitest'
import { computeLoadout } from '../../src/core/bag/loadout'
import { NO_MODS } from '../../src/core/data/meta'
import { WEAPONS } from '../../src/core/data/items'
import { STAGES } from '../../src/core/data/stages'
import type { StageId } from '../../src/core/types'
import { createDpsMeter, defaultTraining, meterDps, recordDamage, trainingBag, trainingEnemyOptions, type TrainingSetup } from '../../src/battle/training'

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

describe('training room enemy options', () => {
  it('lists the swamp non-boss enemies by Korean name, never the giant frog', () => {
    const options = trainingEnemyOptions('swamp')
    expect(options.map((o) => o.id)).toEqual(['frog', 'tiny-slug', 'slug', 'mushroom', 'muddy'])
    expect(options.every((o) => /[가-힣]/.test(o.name))).toBe(true)
    expect(options.some((o) => o.id === 'giant-frog')).toBe(false)
  })

  it('never offers a stage boss', () => {
    for (const id of Object.keys(STAGES) as StageId[]) {
      expect(trainingEnemyOptions(id).some((o) => o.id === STAGES[id].boss.enemyId)).toBe(false)
    }
  })

  it('defaults to the wave-1 mix in wave mode', () => {
    expect(defaultTraining()).toMatchObject({ enemyId: null, mode: 'wave' })
  })
})
