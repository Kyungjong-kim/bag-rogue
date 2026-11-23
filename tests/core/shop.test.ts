import { describe, expect, it } from 'vitest'
import { BAG_PIECE, BAG_PIECE_IDS, ITEMS, isBagPiece } from '../../src/core/data/items'
import { applyRun } from '../../src/core/run'
import { priceOf, rerollCost, rollOffers, sellRefund } from '../../src/core/shop'
import { inPrep } from './helpers'

describe('rollOffers', () => {
  it('is fixed by seed, prep index and reroll count', () => {
    const run = inPrep()
    expect(rollOffers(run)).toEqual(rollOffers(structuredClone(run)))
    expect(rollOffers({ ...run, shop: { ...run.shop, rerolls: 1 } })).not.toEqual(rollOffers(run))
  })

  it('matches the golden offers for seed 11, squire, forest, prep 1, no rerolls', () => {
    expect(rollOffers(inPrep())).toEqual(['herb', 'whetstone', 'longsword', 'life-ring'])
  })

  it('only offers pool items or bag pieces', () => {
    const run = inPrep()
    for (let rerolls = 0; rerolls < 50; rerolls++) {
      for (const id of rollOffers({ ...run, shop: { offers: [], rerolls } })) {
        expect(isBagPiece(id) || run.pool.includes(id)).toBe(true)
      }
    }
  })

  it('offers every kind of bag piece over many rerolls', () => {
    const run = inPrep()
    const seen = new Set<string>()
    for (let rerolls = 0; rerolls < 400; rerolls++) for (const id of rollOffers({ ...run, shop: { offers: [], rerolls } })) if (isBagPiece(id)) seen.add(id)
    expect([...seen].sort()).toEqual([...BAG_PIECE_IDS].sort())
  })

  it('never offers locked items on a fresh profile', () => {
    expect(inPrep().pool).not.toContain('lightning-orb')
    expect(inPrep().pool).not.toContain('fire-charm')
  })
})

describe('prices', () => {
  it('raises the bag piece price for each one bought', () => {
    const run = inPrep()
    expect(priceOf(run, 'bag-piece')).toBe(BAG_PIECE.basePrice)
    expect(priceOf({ ...run, bagPiecesBought: 2 }, 'bag-piece')).toBe(BAG_PIECE.basePrice + 2 * BAG_PIECE.priceStep)
    expect(priceOf(run, 'dagger')).toBe(ITEMS.dagger.kind === 'weapon' ? ITEMS.dagger.price : -1)
  })

  it('reroll costs 1, 2, 3 and resets on the next prep', () => {
    let run = inPrep()
    expect(rerollCost(run)).toBe(1)
    run = applyRun(run, { type: 'reroll' }).state
    run = applyRun(run, { type: 'reroll' }).state
    expect(rerollCost(run)).toBe(3)
    expect(run.coins).toBe(100 - 1 - 2)
    run = applyRun(run, { type: 'nextWave' }).state
    run = applyRun(run, { type: 'waveEnded', coins: 0, alive: true }).state
    expect(rerollCost(run)).toBe(1)
  })

  it('refunds half of everything paid (three quarters with the perk), rounded down', () => {
    expect(sellRefund({ uid: 'a', itemId: 'dagger', star: 1, paid: 5 }, 0.5)).toBe(2)
    expect(sellRefund({ uid: 'a', itemId: 'dagger', star: 2, paid: 8 }, 0.5)).toBe(4)
    expect(sellRefund({ uid: 'a', itemId: 'dagger', star: 2, paid: 8 }, 0.75)).toBe(6)
  })

  it('makes the first reroll of each prep free with the perk', () => {
    const run = inPrep()
    const free = { ...run, mods: { ...run.mods, freeReroll: true } }
    expect(rerollCost(free)).toBe(0)
    expect(rerollCost({ ...free, shop: { ...free.shop, rerolls: 1 } })).toBe(2)
  })
})
