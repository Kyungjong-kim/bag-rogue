import { describe, expect, it } from 'vitest'
import { createBag } from '../../src/core/bag/grid'
import { computeLoadout } from '../../src/core/bag/loadout'
import { BASE_MAGNET_RADIUS, BASE_MOVE_SPEED } from '../../src/core/constants'
import { WEAPONS, chainTargetsAt } from '../../src/core/data/items'
import { NO_MODS, runModsFor } from '../../src/core/data/meta'
import type { BagState, PlacedItem, Star } from '../../src/core/types'

const NO_UPGRADES = NO_MODS
const placed = (uid: string, itemId: PlacedItem['itemId'], x: number, y: number, star: Star = 1): PlacedItem => ({
  uid, itemId, star, paid: 0, x, y, rot: 0,
})
const bagWith = (...items: PlacedItem[]): BagState => ({ ...createBag(4, 3), items })

describe('computeLoadout', () => {
  it('lets the lightning orb chain one more enemy per star (2, 3, 4)', () => {
    expect([1, 2, 3].map((s) => chainTargetsAt(s as Star))).toEqual([2, 3, 4])
    const hits = ([1, 2, 3] as Star[]).map((s) => computeLoadout(bagWith(placed('o', 'lightning-orb', 0, 0, s)), 'squire', NO_UPGRADES).weapons[0]!.hits)
    expect(hits[0]).toBe(WEAPONS['lightning-orb'].hits)
    expect(hits[1]).toBeCloseTo(hits[0]! * 1.5)
    expect(hits[2]).toBeCloseTo(hits[0]! * 2)
  })

  it('uses base weapon stats with no accessories', () => {
    const { weapons } = computeLoadout(bagWith(placed('s', 'longsword', 0, 0)), 'squire', NO_UPGRADES)
    expect(weapons).toHaveLength(1)
    expect(weapons[0]).toMatchObject({ uid: 's', damage: WEAPONS.longsword.damage, cooldown: WEAPONS.longsword.cooldown, burn: null })
  })

  it('applies whetstone, feather and fire charm only to adjacent weapons, and stacks them', () => {
    const bag = bagWith(
      placed('s', 'longsword', 0, 0),
      placed('w1', 'whetstone', 1, 0),
      placed('w2', 'whetstone', 1, 1),
      placed('f', 'feather', 0, 2),
      placed('c', 'fire-charm', 2, 2),
      placed('d', 'dagger', 3, 0),
    )
    const [sword, dagger] = computeLoadout(bag, 'squire', NO_UPGRADES).weapons
    expect(sword?.damage).toBeCloseTo(WEAPONS.longsword.damage * 1.4)
    expect(sword?.cooldown).toBeCloseTo(WEAPONS.longsword.cooldown / 1.15)
    expect(sword?.burn).toBeNull()
    expect(dagger?.damage).toBe(WEAPONS.dagger.damage)
  })

  it('gives burn to a weapon next to a fire charm', () => {
    const bag = bagWith(placed('d', 'dagger', 0, 0), placed('c', 'fire-charm', 1, 0))
    expect(computeLoadout(bag, 'squire', NO_UPGRADES).weapons[0]?.burn).toEqual({ dps: 3, duration: 3 })
  })

  it('scales accessory effects by their star like weapon damage', () => {
    const near = computeLoadout(bagWith(placed('d', 'dagger', 0, 0), placed('w', 'whetstone', 1, 0, 2)), 'squire', NO_UPGRADES)
    expect(near.weapons[0]?.damage).toBeCloseTo(WEAPONS.dagger.damage * (1 + (20 * 1.8) / 100))
    const armor = computeLoadout(bagWith(placed('a', 'leather-armor', 0, 0, 3)), 'squire', NO_UPGRADES)
    expect(armor.player.armor).toBeCloseTo(3 * 3.2)
    const burns = computeLoadout(bagWith(placed('d', 'dagger', 1, 0), placed('c', 'fire-charm', 0, 0, 2), placed('e', 'fire-charm', 2, 0)), 'squire', NO_UPGRADES)
    expect(burns.weapons[0]?.burn?.dps).toBeCloseTo(3 * 1.8) // the strongest burn wins
  })

  it('scales damage by star', () => {
    const bag = bagWith(placed('a', 'dagger', 0, 0, 2), placed('b', 'dagger', 2, 0, 3))
    const [two, three] = computeLoadout(bag, 'squire', NO_UPGRADES).weapons
    expect(two?.damage).toBeCloseTo(WEAPONS.dagger.damage * 1.8)
    expect(three?.damage).toBeCloseTo(WEAPONS.dagger.damage * 3.2)
  })

  it('sums global accessories and the character base', () => {
    const bag = bagWith(
      placed('a', 'leather-armor', 0, 0),
      placed('r', 'life-ring', 2, 0),
      placed('h', 'herb', 3, 0),
      placed('n', 'pull-necklace', 2, 1),
      placed('p', 'lucky-pendant', 3, 1),
    )
    const { player } = computeLoadout(bag, 'hunter', NO_UPGRADES)
    expect(player).toMatchObject({ maxHp: 80 + 20, armor: 3, regen: 0.5, magnetRadius: BASE_MAGNET_RADIUS + 40 })
    expect(player.moveSpeed).toBeCloseTo(BASE_MOVE_SPEED * 1.1)
    expect(player.coinBonus).toBeCloseTo(0.1)
  })

  it('applies growth level stats and perks from the run modifiers', () => {
    const mods = runModsFor({ level: 8, perks: ['accessoryBoost', 'bossDamage', 'lastStand'] })
    // level 8: damage +4%, HP +8, attack speed +3%, armor +1
    const { weapons, player } = computeLoadout(bagWith(placed('d', 'dagger', 0, 0), placed('w', 'whetstone', 1, 0)), 'squire', mods)
    expect(weapons[0]?.damage).toBeCloseTo(WEAPONS.dagger.damage * (1 + (20 * 1.2) / 100) * 1.04)
    expect(weapons[0]?.cooldown).toBeCloseTo(WEAPONS.dagger.cooldown / 1.03)
    expect(player).toMatchObject({ maxHp: 100 + 8, armor: 1, bossDamagePct: 20, lastStand: true })
  })
})
