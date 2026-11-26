import { describe, expect, it } from 'vitest'
import { cellKey } from '../../src/core/bag/grid'
import { computeLoadout } from '../../src/core/bag/loadout'
import { starsFor } from '../../src/core/meta'
import { BAG_PIECE, ITEMS, WEAPONS } from '../../src/core/data/items'
import { applyRun, createRun, summarizeRun } from '../../src/core/run'
import type { ItemId, RunState } from '../../src/core/types'
import { freshMeta, inPrep, newRun, play } from './helpers'

const withOffers = (run: RunState, offers: ItemId[]): RunState => ({ ...run, shop: { offers, rerolls: 0 } })
const price = (id: ItemId): number => {
  const def = ITEMS[id]
  return def.kind === 'bagPiece' ? def.basePrice : def.price
}
const stagedUid = (run: RunState, index = 0): string => {
  const item = run.staging[index]
  if (!item) throw new Error(`staging ${index} is empty`)
  return item.uid
}

describe('createRun', () => {
  it('starts the squire on wave 1 with a placed longsword and 5 coins', () => {
    const run = newRun()
    expect(run.phase).toEqual({ type: 'wave', index: 1 })
    expect(run.coins).toBe(5)
    expect(run.bag.cells).toHaveLength(12)
    expect(run.bag.items).toEqual([{ uid: 'i1', itemId: 'longsword', star: 1, paid: WEAPONS.longsword.price, x: 0, y: 0, rot: 0 }])
    expect(run.staging).toEqual([null, null, null])
  })

  it('centres the starting bag on the board so it can grow on every side', () => {
    const squire = createRun({ seed: 1, characterId: 'squire', stageId: 'forest', meta: freshMeta() })
    expect([...squire.bag.cells].sort()).toEqual(['1,1', '1,2', '1,3', '2,1', '2,2', '2,3', '3,1', '3,2', '3,3', '4,1', '4,2', '4,3'])
    expect(squire.bag.items[0]).toMatchObject({ itemId: 'longsword', x: 1, y: 1 })
    const hunter = createRun({ seed: 1, characterId: 'hunter', stageId: 'forest', meta: freshMeta() })
    expect(hunter.bag.items.map((i) => [i.itemId, i.x, i.y])).toEqual([['bow', 1, 0], ['feather', 2, 0]])
  })

  it('starts the hunter with bow and feather', () => {
    const run = createRun({ seed: 1, characterId: 'hunter', stageId: 'forest', meta: freshMeta() })
    expect(run.bag.cells).toHaveLength(12)
    expect(run.bag.items.map((i) => i.itemId)).toEqual(['bow', 'feather'])
    expect(run.mods).toMatchObject({ damagePct: 0, sellRate: 0.5, freeReroll: false, lastStand: false })
  })

  it('applies breakthrough perks to the start: coins, staging, bag cells and an extra weapon', () => {
    const meta = { ...freshMeta(), level: 20, perks: ['startCoins' as const, 'stagingSlot' as const, 'bagCells' as const, 'startWeapon' as const] }
    const run = createRun({ seed: 1, characterId: 'squire', stageId: 'forest', meta, startWeapon: 'dagger' })
    expect(run.coins).toBe(5 + 10)
    expect(run.staging).toHaveLength(4)
    expect(run.bag.cells).toEqual(expect.arrayContaining([cellKey(5, 1), cellKey(5, 2)])) // right of the centred bag's top two rows
    expect(run.bag.items.map((i) => i.itemId)).toEqual(['longsword', 'dagger'])
    expect(run.bag.items[1]).toMatchObject({ paid: WEAPONS.dagger.price })
    expect(run.mods.damagePct).toBe(10) // level 20: five damage levels
    // without the perk, or with a locked weapon, nothing extra is added
    expect(createRun({ seed: 1, characterId: 'squire', stageId: 'forest', meta: freshMeta(), startWeapon: 'dagger' }).bag.items).toHaveLength(1)
    expect(createRun({ seed: 1, characterId: 'squire', stageId: 'forest', meta, startWeapon: 'throwing-axe' }).bag.items).toHaveLength(1)
    // the hunter's 3×4 bag starts at (1,0): the perk cells land right of its top two rows, still on the board
    const hunter = createRun({ seed: 1, characterId: 'hunter', stageId: 'forest', meta })
    expect(hunter.bag.cells).toEqual(expect.arrayContaining([cellKey(4, 0), cellKey(4, 1)]))
    expect(hunter.bag.cells).toHaveLength(14)
  })
})

describe('phases', () => {
  it('goes to prep with coins and a fresh shop after surviving a wave', () => {
    const { state, events } = applyRun(newRun(), { type: 'waveEnded', coins: 12, alive: true })
    expect(state.phase).toEqual({ type: 'prep', index: 1 })
    expect(state.coins).toBe(17)
    expect(state.coinsEarned).toBe(12)
    expect(state.shop.offers).toHaveLength(4)
    expect(events).toContainEqual({ type: 'phaseChanged', phase: { type: 'prep', index: 1 } })
  })

  it('adds the lucky pendant bonus to earned coins', () => {
    const run = newRun()
    run.bag.items.push({ uid: 'p', itemId: 'lucky-pendant', star: 1, paid: 6, x: 3, y: 0, rot: 0 })
    expect(applyRun(run, { type: 'waveEnded', coins: 25, alive: true }).state.coins).toBe(5 + 25 + 2)
  })

  it('loses when dying in a wave', () => {
    expect(applyRun(newRun(), { type: 'waveEnded', coins: 3, alive: false }).state.phase).toEqual({ type: 'lost', reached: 1 })
  })

  it('moves from prep to the next wave, and from prep 5 to the boss', () => {
    expect(play(inPrep(), { type: 'nextWave' }).phase).toEqual({ type: 'wave', index: 2 })
    expect(play({ ...inPrep(), phase: { type: 'prep', index: 5 } }, { type: 'nextWave' }).phase).toEqual({ type: 'boss' })
  })

  it('ends the run after the boss', () => {
    const boss = { ...newRun(), phase: { type: 'boss' as const } }
    expect(play(boss, { type: 'bossEnded', coins: 4, win: true }).phase).toEqual({ type: 'won' })
    expect(play(boss, { type: 'bossEnded', coins: 0, win: false }).phase).toEqual({ type: 'lost', reached: 6 })
  })

  it('pays nothing for a lost boss fight', () => {
    const boss = { ...newRun(), phase: { type: 'boss' as const } }
    const lost = play(boss, { type: 'bossEnded', coins: 10, win: false })
    expect(lost.coins).toBe(boss.coins)
    expect(lost.coinsEarned).toBe(boss.coinsEarned)
    expect(lost.phase).toEqual({ type: 'lost', reached: 6 })
    const rejected = applyRun(boss, { type: 'bossEnded', coins: -1, win: false })
    expect(rejected.events).toEqual([{ type: 'rejected', reason: 'invalidAmount' }])
  })

  describe('abandon', () => {
    it('loses from a wave, a prep and the boss with the right reached value', () => {
      const wave2 = { ...newRun(), phase: { type: 'wave' as const, index: 2 } }
      const prep3 = { ...inPrep(), phase: { type: 'prep' as const, index: 3 } }
      const boss = { ...newRun(), phase: { type: 'boss' as const } }
      expect(play(wave2, { type: 'abandon' }).phase).toEqual({ type: 'lost', reached: 2 })
      expect(play(prep3, { type: 'abandon' }).phase).toEqual({ type: 'lost', reached: 3 })
      expect(play(boss, { type: 'abandon' }).phase).toEqual({ type: 'lost', reached: 6 })
    })

    it('changes no coins, emits phaseChanged and can be summarized', () => {
      const prep = inPrep(7)
      const result = applyRun(prep, { type: 'abandon' })
      expect(result.state.coins).toBe(7)
      expect(result.state.coinsEarned).toBe(prep.coinsEarned)
      expect(result.events).toEqual([{ type: 'phaseChanged', phase: { type: 'lost', reached: 1 } }])
      expect(summarizeRun(result.state)).toMatchObject({ stageId: 'forest', won: false, reached: 1, coinsEarned: 0, bestStar: 1 })
    })

    it('is rejected after the run is over, keeping the same state object', () => {
      const won = play({ ...newRun(), phase: { type: 'boss' as const } }, { type: 'bossEnded', coins: 0, win: true })
      const lost = play(newRun(), { type: 'abandon' })
      for (const done of [won, lost]) {
        const result = applyRun(done, { type: 'abandon' })
        expect(result.state).toBe(done)
        expect(result.events).toEqual([{ type: 'rejected', reason: 'wrongPhase' }])
      }
    })
  })

  it('rejects negative, fractional and NaN coin reports and keeps the same state object', () => {
    const wave = newRun()
    const boss = { ...newRun(), phase: { type: 'boss' as const } }
    for (const coins of [-1, 1.5, Number.NaN, Number.POSITIVE_INFINITY]) {
      const w = applyRun(wave, { type: 'waveEnded', coins, alive: true })
      expect(w.state).toBe(wave)
      expect(w.events).toEqual([{ type: 'rejected', reason: 'invalidAmount' }])
      const b = applyRun(boss, { type: 'bossEnded', coins, win: true })
      expect(b.state).toBe(boss)
      expect(b.events).toEqual([{ type: 'rejected', reason: 'invalidAmount' }])
    }
  })

  it('summarizes finished runs and nothing else', () => {
    const lost = play(newRun(), { type: 'waveEnded', coins: 3, alive: false })
    expect(summarizeRun(lost)).toMatchObject({ stageId: 'forest', won: false, reached: 1, coinsEarned: 0, bestStar: 1 })
    const boss = { ...newRun(), phase: { type: 'boss' as const } }
    const bossLost = play(boss, { type: 'bossEnded', coins: 4, win: false })
    expect(summarizeRun(bossLost)).toMatchObject({ stageId: 'forest', won: false, reached: 6, coinsEarned: 0, bestStar: 1 })
    const won = play(boss, { type: 'bossEnded', coins: 4, win: true })
    const summary = summarizeRun(won)
    expect(summary).toMatchObject({ stageId: 'forest', won: true, reached: 6, coinsEarned: 4, bestStar: 1 })
    expect(summary && starsFor(summary)).toBe(16)
    expect(summarizeRun(newRun())).toBeNull()
    expect(summarizeRun(inPrep())).toBeNull()
    expect(summarizeRun(boss)).toBeNull()
  })

  it('leaves prev untouched after a successful command', () => {
    const prev = inPrep()
    const before = structuredClone(prev)
    const result = applyRun(prev, { type: 'place', uid: 'i1', x: 1, y: 2, rot: 1 })
    expect(result.events.some((e) => e.type === 'rejected')).toBe(false)
    expect(prev).toEqual(before)
    expect(result.state).not.toBe(prev)
  })

  it('rejects commands in the wrong phase and keeps the same state object', () => {
    const run = newRun()
    const result = applyRun(run, { type: 'buy', slot: 0 })
    expect(result.state).toBe(run)
    expect(result.events).toEqual([{ type: 'rejected', reason: 'wrongPhase' }])
    expect(applyRun(run, { type: 'nextWave' }).events).toEqual([{ type: 'rejected', reason: 'wrongPhase' }])
  })
})

describe('buy and sell', () => {
  it('moves the item to staging, pays and empties the offer', () => {
    const { state, events } = applyRun(withOffers(inPrep(), ['dagger', 'whetstone', 'bag-piece', 'bow']), { type: 'buy', slot: 0 })
    expect(state.coins).toBe(100 - price('dagger'))
    expect(state.staging[0]).toMatchObject({ itemId: 'dagger', star: 1, paid: price('dagger') })
    expect(state.shop.offers[0]).toBeNull()
    expect(events).toContainEqual({ type: 'bought', uid: stagedUid(state), itemId: 'dagger' })
  })

  it('counts bag pieces for pricing', () => {
    const state = play(withOffers(inPrep(), ['bag-piece', 'bag-piece', 'dagger', 'dagger']), { type: 'buy', slot: 0 }, { type: 'buy', slot: 1 })
    expect(state.bagPiecesBought).toBe(2)
    expect(state.coins).toBe(100 - BAG_PIECE.basePrice - (BAG_PIECE.basePrice + BAG_PIECE.priceStep))
  })

  it('rejects empty slots, missing coins and a full staging area', () => {
    const run = withOffers(inPrep(), ['dagger', 'dagger', 'dagger', 'dagger'])
    expect(applyRun(play(run, { type: 'buy', slot: 0 }), { type: 'buy', slot: 0 }).events).toEqual([{ type: 'rejected', reason: 'emptySlot' }])
    expect(applyRun({ ...run, coins: 1 }, { type: 'buy', slot: 0 }).events).toEqual([{ type: 'rejected', reason: 'notEnoughCoins' }])
    const full = play(run, { type: 'buy', slot: 0 }, { type: 'buy', slot: 1 }, { type: 'buy', slot: 2 })
    expect(applyRun(full, { type: 'buy', slot: 3 }).events).toEqual([{ type: 'rejected', reason: 'stagingFull' }])
  })

  it('sells from staging or bag for half the price', () => {
    const run = play(withOffers(inPrep(), ['dagger', 'dagger', 'dagger', 'dagger']), { type: 'buy', slot: 0 })
    const sold = play(run, { type: 'sell', uid: stagedUid(run) })
    expect(sold.coins).toBe(run.coins + Math.floor(price('dagger') / 2))
    expect(sold.staging[0]).toBeNull()
    const noSword = play(inPrep(), { type: 'sell', uid: 'i1' })
    expect(noSword.bag.items).toEqual([])
    expect(noSword.coins).toBe(100 + Math.floor(WEAPONS.longsword.price / 2))
  })

  it('lets the starting longsword be sold and the refund pay for a reroll', () => {
    const prep = { ...inPrep(0), phase: { type: 'prep' as const, index: 1 } }
    expect(applyRun(prep, { type: 'reroll' }).events).toEqual([{ type: 'rejected', reason: 'notEnoughCoins' }])
    const sold = play(prep, { type: 'sell', uid: 'i1' })
    expect(sold.coins).toBe(Math.floor(WEAPONS.longsword.price / 2))
    const rerolled = play(sold, { type: 'reroll' })
    expect(rerolled.coins).toBe(sold.coins - 1)
    expect(rerolled.shop.rerolls).toBe(1)
  })
})

describe('placing', () => {
  const bought = (offers: ItemId[], slots: number[]): RunState =>
    play(withOffers(inPrep(), offers), ...slots.map((slot) => ({ type: 'buy' as const, slot })))

  it('places a staged item into free cells', () => {
    const run = bought(['great-hammer', 'dagger', 'dagger', 'dagger'], [0])
    const state = play(run, { type: 'place', uid: stagedUid(run), x: 1, y: 0, rot: 0 })
    expect(state.staging[0]).toBeNull()
    expect(state.bag.items.find((i) => i.itemId === 'great-hammer')).toMatchObject({ x: 1, y: 0, rot: 0 })
  })

  it('rejects overlap and the board edge; the workspace outside the bag is allowed but blocks the next wave', () => {
    const run = bought(['great-hammer', 'dagger', 'dagger', 'dagger'], [0])
    const uid = stagedUid(run)
    expect(applyRun(run, { type: 'place', uid, x: 0, y: 0, rot: 1 }).events).toEqual([{ type: 'rejected', reason: 'blocked' }])
    expect(applyRun(run, { type: 'place', uid, x: 4, y: 0, rot: 1 }).events).toEqual([{ type: 'rejected', reason: 'outOfBoard' }])
    const parked = play(run, { type: 'place', uid, x: 2, y: 0, rot: 1 }) // sticks out of the 4-wide bag
    expect(applyRun(parked, { type: 'nextWave' }).events).toEqual([{ type: 'rejected', reason: 'itemsOutsideBag' }])
    // it does not count in battle
    expect(computeLoadout(parked.bag, parked.characterId, parked.mods).weapons.map((w) => w.weaponId)).toEqual(['longsword'])
    // moved inside, the wave can start
    expect(applyRun(play(parked, { type: 'place', uid, x: 1, y: 0, rot: 0 }), { type: 'nextWave' }).events).toContainEqual({ type: 'phaseChanged', phase: { type: 'wave', index: 2 } })
  })

  it('combines two equal staged items, and a staged item into an equal bag item', () => {
    const run = bought(['dagger', 'dagger', 'dagger', 'whetstone'], [0, 1, 2])
    const [a, b, c] = [stagedUid(run, 0), stagedUid(run, 1), stagedUid(run, 2)]
    const { state, events } = applyRun(run, { type: 'combine', uid: a, targetUid: b })
    expect(events).toEqual([{ type: 'merged', uid: b, star: 2 }])
    expect(state.staging.filter((s) => s?.itemId === 'dagger').map((s) => s?.star)).toEqual([2, 1])
    expect(applyRun(state, { type: 'combine', uid: c, targetUid: b }).events).toEqual([{ type: 'rejected', reason: 'cannotCombine' }]) // stars differ
    expect(applyRun(run, { type: 'combine', uid: a, targetUid: 'i1' }).events).toEqual([{ type: 'rejected', reason: 'cannotCombine' }]) // dagger onto the longsword
    const withSword = bought(['longsword', 'dagger', 'dagger', 'dagger'], [0])
    const sword = play(withSword, { type: 'combine', uid: 'i1', targetUid: stagedUid(withSword, 0) })
    expect(sword.bag.items).toEqual([])
    expect(sword.staging[0]).toMatchObject({ itemId: 'longsword', star: 2 })
  })

  it('never combines bag pieces or past ★3, and only during prep', () => {
    const pieces = bought(['bag-piece', 'bag-piece', 'dagger', 'dagger'], [0, 1])
    expect(applyRun(pieces, { type: 'combine', uid: stagedUid(pieces, 0), targetUid: stagedUid(pieces, 1) }).events).toEqual([{ type: 'rejected', reason: 'cannotCombine' }])
    const stars = bought(['dagger', 'dagger', 'dagger', 'dagger'], [0, 1])
    const three = { ...stars, staging: stars.staging.map((s) => (s ? { ...s, star: 3 as const } : s)) }
    expect(applyRun(three, { type: 'combine', uid: stagedUid(three, 0), targetUid: stagedUid(three, 1) }).events).toEqual([{ type: 'rejected', reason: 'cannotCombine' }])
    const inWave = { ...stars, phase: { type: 'wave' as const, index: 2 } }
    expect(applyRun(inWave, { type: 'combine', uid: stagedUid(stars, 0), targetUid: stagedUid(stars, 1) }).events).toEqual([{ type: 'rejected', reason: 'wrongPhase' }])
  })

  it('swaps a staged item onto a bag item with the same footprint, keeping star and price', () => {
    let run = bought(['lightning-orb', 'throwing-axe', 'dagger', 'dagger'], [0, 1])
    const [orb, axe] = [stagedUid(run, 0), stagedUid(run, 1)]
    run = play(run, { type: 'place', uid: axe, x: 2, y: 0, rot: 0 })
    run = { ...run, bag: { ...run.bag, items: run.bag.items.map((i) => (i.uid === axe ? { ...i, star: 2 as const, paid: 16 } : i)) } }
    const { state, events } = applyRun(run, { type: 'place', uid: orb, x: 2, y: 0, rot: 0 })
    expect(events).toEqual([{ type: 'swapped', uid: orb, targetUid: axe }])
    expect(state.bag.items.find((i) => i.uid === orb)).toMatchObject({ itemId: 'lightning-orb', x: 2, y: 0 })
    expect(state.bag.items.some((i) => i.uid === axe)).toBe(false)
    expect(state.staging[0]).toEqual({ uid: axe, itemId: 'throwing-axe', star: 2, paid: 16 })
  })

  it('does not swap items with different footprints, and still merges equal items', () => {
    const run = bought(['dagger', 'longsword', 'dagger', 'dagger'], [0, 1])
    // a 1x1 dagger onto the 1x2 longsword at (0,0): just blocked
    expect(applyRun(run, { type: 'place', uid: stagedUid(run, 0), x: 0, y: 0, rot: 0 }).events).toEqual([{ type: 'rejected', reason: 'blocked' }])
    expect(applyRun(run, { type: 'place', uid: stagedUid(run, 1), x: 0, y: 0, rot: 0 }).events).toEqual([{ type: 'merged', uid: 'i1', star: 2 }])
  })

  it('swaps two bag items, turning each to fit the other spot', () => {
    let run = bought(['bow', 'dagger', 'dagger', 'dagger'], [0])
    const bow = stagedUid(run, 0)
    run = play(run, { type: 'place', uid: bow, x: 1, y: 2, rot: 1 }) // lying at (1,2)-(2,2)
    const state = play(run, { type: 'place', uid: 'i1', x: 1, y: 2, rot: 0 }) // the standing longsword dragged onto it
    expect(state.bag.items.find((i) => i.uid === 'i1')).toMatchObject({ x: 1, y: 2, rot: 1 })
    expect(state.bag.items.find((i) => i.uid === bow)).toMatchObject({ x: 0, y: 0, rot: 0 })
  })

  it('swaps a bag item with a staged item through the swap command', () => {
    const run = bought(['bow', 'dagger', 'dagger', 'dagger'], [0, 1])
    const [bow, dagger] = [stagedUid(run, 0), stagedUid(run, 1)]
    const state = play(run, { type: 'swap', uid: 'i1', targetUid: bow, rot: 0 })
    expect(state.staging[0]).toMatchObject({ uid: 'i1', itemId: 'longsword' })
    expect(state.bag.items).toEqual([{ uid: bow, itemId: 'bow', star: 1, paid: WEAPONS.bow.price, x: 0, y: 0, rot: 0 }])
    const cannot = [{ type: 'rejected', reason: 'cannotSwap' }]
    expect(applyRun(run, { type: 'swap', uid: 'i1', targetUid: dagger, rot: 0 }).events).toEqual(cannot) // 1x2 vs 1x1
    expect(applyRun(run, { type: 'swap', uid: bow, targetUid: dagger, rot: 0 }).events).toEqual(cannot) // both staged
    const inWave = { ...run, phase: { type: 'wave' as const, index: 2 } }
    expect(applyRun(inWave, { type: 'swap', uid: 'i1', targetUid: bow, rot: 0 }).events).toEqual([{ type: 'rejected', reason: 'wrongPhase' }])
  })

  it('never swaps bag pieces', () => {
    const run = bought(['bag-piece', 'dagger', 'dagger', 'dagger'], [0])
    expect(applyRun(run, { type: 'swap', uid: 'i1', targetUid: stagedUid(run, 0), rot: 0 }).events).toEqual([{ type: 'rejected', reason: 'cannotSwap' }])
  })

  it('gives a parked accessory no effect on the weapon it touches', () => {
    let run = bought(['whetstone', 'dagger', 'dagger', 'dagger'], [0])
    const stone = stagedUid(run, 0)
    const base = computeLoadout(run.bag, run.characterId, run.mods).weapons[0]!.damage
    // longsword stands at (0,0)-(0,1); (0,3) is below the 3-tall bag but touches nothing; (1,0) is inside and touches it
    const inside = play(run, { type: 'place', uid: stone, x: 1, y: 0, rot: 0 })
    expect(computeLoadout(inside.bag, inside.characterId, inside.mods).weapons[0]!.damage).toBeGreaterThan(base)
    run = { ...run, bag: { ...run.bag, items: run.bag.items.map((i) => ({ ...i, y: 1 })) } } // sword at (0,1)-(0,2)
    const parked = play(run, { type: 'place', uid: stone, x: 0, y: 3, rot: 0 }) // workspace, touching the sword's bottom
    expect(parked.bag.items.some((i) => i.uid === stone)).toBe(true)
    expect(computeLoadout(parked.bag, parked.characterId, parked.mods).weapons[0]!.damage).toBe(base)
  })

  it('keeps bag pieces off cells used by parked items', () => {
    let run = bought(['dagger', 'bag-piece', 'dagger', 'dagger'], [0, 1])
    run = play(run, { type: 'place', uid: stagedUid(run, 0), x: 4, y: 0, rot: 0 })
    expect(applyRun(run, { type: 'place', uid: stagedUid(run, 1), x: 4, y: 0, rot: 0 }).events).toEqual([{ type: 'rejected', reason: 'blocked' }])
  })

  it('moves and rotates an item already in the bag', () => {
    const state = play(inPrep(), { type: 'place', uid: 'i1', x: 1, y: 2, rot: 1 })
    expect(state.bag.items[0]).toMatchObject({ x: 1, y: 2, rot: 1 })
  })

  it('merges two equal weapons into the next star', () => {
    let run = bought(['dagger', 'dagger', 'dagger', 'whetstone'], [0, 1])
    run = play(run, { type: 'place', uid: stagedUid(run, 0), x: 1, y: 0, rot: 0 })
    const { state, events } = applyRun(run, { type: 'place', uid: stagedUid(run, 1), x: 1, y: 0, rot: 0 })
    const dagger = state.bag.items.find((i) => i.itemId === 'dagger')
    expect(dagger).toMatchObject({ star: 2, paid: 2 * price('dagger') })
    expect(state.staging[1]).toBeNull()
    expect(state.bestStar).toBe(2)
    expect(events).toContainEqual({ type: 'merged', uid: dagger?.uid, star: 2 })
  })

  it('merges two equal accessories too, without counting them as a star-3 weapon', () => {
    let run = bought(['whetstone', 'whetstone', 'dagger', 'dagger'], [0, 1])
    run = play(run, { type: 'place', uid: stagedUid(run, 0), x: 1, y: 0, rot: 0 })
    const target = run.bag.items.find((i) => i.itemId === 'whetstone')
    const { state, events } = applyRun(run, { type: 'place', uid: stagedUid(run, 1), x: 1, y: 0, rot: 0 })
    expect(events).toContainEqual({ type: 'merged', uid: target?.uid, star: 2 })
    expect(state.bag.items.filter((i) => i.itemId === 'whetstone')).toHaveLength(1)
    expect(state.bestStar).toBe(1)
  })

  it('does not merge different stars; it swaps them instead', () => {
    const starTwo = play(inPrep(), { type: 'unplace', uid: 'i1' })
    starTwo.staging[0] = { uid: 'i1', itemId: 'longsword', star: 2, paid: 20 }
    starTwo.bag.items.push({ uid: 'x', itemId: 'longsword', star: 1, paid: 10, x: 0, y: 0, rot: 0 })
    expect(applyRun(starTwo, { type: 'place', uid: 'i1', x: 0, y: 0, rot: 0 }).events).toEqual([{ type: 'swapped', uid: 'i1', targetUid: 'x' }])
  })

  it('does not merge two star-3 weapons', () => {
    const run = inPrep()
    run.bag.items.push({ uid: 'a', itemId: 'dagger', star: 3, paid: 12, x: 1, y: 0, rot: 0 })
    run.staging[0] = { uid: 'b', itemId: 'dagger', star: 3, paid: 12 }
    const result = applyRun(run, { type: 'place', uid: 'b', x: 1, y: 0, rot: 0 })
    expect(result.events).toEqual([{ type: 'rejected', reason: 'blocked' }])
    expect(result.state).toBe(run)
  })

  it('merges from bag to bag and removes the dragged item', () => {
    const run = inPrep()
    run.bag.items.push(
      { uid: 'a', itemId: 'dagger', star: 1, paid: price('dagger'), x: 1, y: 0, rot: 0 },
      { uid: 'b', itemId: 'dagger', star: 1, paid: price('dagger'), x: 2, y: 2, rot: 0 },
    )
    const { state, events } = applyRun(run, { type: 'place', uid: 'b', x: 1, y: 0, rot: 0 })
    expect(state.bag.items.map((i) => i.uid)).toEqual(['i1', 'a'])
    expect(state.bag.items.find((i) => i.uid === 'a')).toMatchObject({ star: 2, paid: 2 * price('dagger') })
    expect(events).toContainEqual({ type: 'merged', uid: 'a', star: 2 })
  })

  it('turns a bag piece into new bag cells', () => {
    const run = bought(['bag-piece', 'dagger', 'dagger', 'dagger'], [0])
    const { state, events } = applyRun(run, { type: 'place', uid: stagedUid(run), x: 4, y: 0, rot: 0 })
    expect(state.bag.cells).toContain(cellKey(4, 0))
    expect(state.bag.cells).toContain(cellKey(4, 1))
    expect(state.bag.cells).toHaveLength(14)
    expect(state.staging[0]).toBeNull()
    expect(events).toContainEqual({ type: 'bagExpanded', cells: [{ x: 4, y: 0 }, { x: 4, y: 1 }] })
    expect(applyRun(run, { type: 'place', uid: stagedUid(run), x: 5, y: 0, rot: 0 }).events).toEqual([
      { type: 'rejected', reason: 'notTouchingBag' },
    ])
  })

  it('expands by the cells of each piece kind, all counting toward the price step', () => {
    let run = bought(['bag-piece-l', 'bag-piece-1', 'bag-piece-4', 'dagger'], [0, 1, 2])
    expect(run.bagPiecesBought).toBe(3)
    const [l, one, four] = run.staging.map((s) => s!.uid)
    run = play(run, { type: 'place', uid: l!, x: 4, y: 0, rot: 0 }, { type: 'place', uid: one!, x: 4, y: 2, rot: 0 }, { type: 'place', uid: four!, x: 0, y: 3, rot: 1 })
    for (const c of ['4,0', '5,0', '5,1', '4,2', '0,3', '1,3', '2,3', '3,3']) expect(run.bag.cells).toContain(c)
    expect(run.bag.cells).not.toContain('4,1')
    expect(run.bag.cells).toHaveLength(12 + 3 + 1 + 4)
  })

  it('unplaces into staging and rejects when staging is full', () => {
    const state = play(inPrep(), { type: 'unplace', uid: 'i1' })
    expect(state.bag.items).toEqual([])
    expect(state.staging[0]).toEqual({ uid: 'i1', itemId: 'longsword', star: 1, paid: WEAPONS.longsword.price })
    const full = bought(['dagger', 'dagger', 'dagger', 'dagger'], [0, 1, 2])
    expect(applyRun(full, { type: 'unplace', uid: 'i1' }).events).toEqual([{ type: 'rejected', reason: 'stagingFull' }])
  })

  it('keeps a piece attached in this prep movable: turned, moved, taken back or sold', () => {
    const run = bought(['bag-piece', 'dagger', 'dagger', 'dagger'], [0])
    const uid = stagedUid(run)
    const attached = play(run, { type: 'place', uid, x: 4, y: 0, rot: 0 })
    expect(attached.pieces).toEqual([{ uid, itemId: 'bag-piece', paid: price('bag-piece'), x: 4, y: 0, rot: 0 }])
    const turned = applyRun(attached, { type: 'place', uid, x: 4, y: 1, rot: 1 })
    expect(turned.events).toContainEqual({ type: 'bagExpanded', cells: [{ x: 4, y: 1 }, { x: 5, y: 1 }] })
    expect(turned.state.bag.cells).not.toContain('4,0')
    expect(turned.state.bag.cells).toHaveLength(14)
    expect(turned.state.pieces[0]).toMatchObject({ x: 4, y: 1, rot: 1 })
    // the move follows the attach rule: it must still touch the bag (its own old cells do not count)
    expect(applyRun(attached, { type: 'place', uid, x: 5, y: 0, rot: 0 }).events).toEqual([{ type: 'rejected', reason: 'notTouchingBag' }])
    const back = play(attached, { type: 'unplace', uid })
    expect(back.pieces).toEqual([])
    expect(back.bag.cells).toHaveLength(12)
    expect(back.staging[0]).toEqual({ uid, itemId: 'bag-piece', star: 1, paid: price('bag-piece') })
    const sold = applyRun(attached, { type: 'sell', uid })
    expect(sold.state.bag.cells).toHaveLength(12)
    expect(sold.events).toContainEqual({ type: 'sold', uid, refund: Math.floor(price('bag-piece') * 0.5) })
  })

  it('will not lift a piece with an item on it or one another piece hangs on, and fixes them at the next wave', () => {
    const run = bought(['bag-piece', 'bag-piece-1', 'dagger', 'dagger'], [0, 1, 2])
    const [piece, one, dagger] = run.staging.map((s) => s!.uid)
    const attached = play(run, { type: 'place', uid: piece!, x: 4, y: 0, rot: 0 })
    const covered = play(attached, { type: 'place', uid: dagger!, x: 4, y: 0, rot: 0 })
    expect(applyRun(covered, { type: 'unplace', uid: piece! }).events).toEqual([{ type: 'rejected', reason: 'pieceHoldsItems' }])
    const hanging = play(attached, { type: 'place', uid: one!, x: 5, y: 0, rot: 0 })
    expect(applyRun(hanging, { type: 'place', uid: piece!, x: 4, y: 2, rot: 0 }).events).toEqual([{ type: 'rejected', reason: 'bagWouldSplit' }])
    const fixed = play(attached, { type: 'nextWave' })
    expect(fixed.pieces).toEqual([])
    expect(fixed.bag.cells).toContain('4,0')
  })
})

describe('gold settlement', () => {
  it('pays only what the run gained: coins left + kept items (all on a clear, half on a loss) − the start value', () => {
    const start = newRun()
    const swordPrice = WEAPONS.longsword.price
    expect(start.startValue).toBe(5 + swordPrice)
    // abandoning straight away gains nothing (no gold farm)
    expect(summarizeRun(play(start, { type: 'abandon' }))?.gold).toBe(0)
    const lost = play(inPrep(40), { type: 'abandon' })
    expect(summarizeRun(lost)?.gold).toBe(40 + Math.floor(swordPrice * 0.5) - (5 + swordPrice))
    let won = play(inPrep(20), { type: 'nextWave' })
    for (let i = 2; i <= 5; i++) won = play(won, { type: 'waveEnded', coins: 0, alive: true }, { type: 'nextWave' })
    won = play(won, { type: 'bossEnded', coins: 7, win: true })
    expect(summarizeRun(won)?.gold).toBe(won.coins + swordPrice - (5 + swordPrice))
  })

  it('values a loss at the sell rate (selling first never pays more) and ignores bag pieces', () => {
    const run = inPrep(40)
    const better = { ...run, mods: { ...run.mods, sellRate: 0.75 } }
    const swordPrice = WEAPONS.longsword.price
    expect(summarizeRun(play(better, { type: 'abandon' }))?.gold).toBe(40 + Math.floor(swordPrice * 0.75) - run.startValue)
    const withPiece = { ...run, staging: [{ uid: 'p', itemId: 'bag-piece' as const, star: 1 as const, paid: 6 }, null, null] }
    expect(summarizeRun(play(withPiece, { type: 'abandon' }))?.gold).toBe(summarizeRun(play(run, { type: 'abandon' }))?.gold)
  })

  it('spends the run\'s last stand when a wave reports it', () => {
    const run = { ...newRun(), mods: { ...newRun().mods, lastStand: true } }
    expect(applyRun(run, { type: 'waveEnded', coins: 0, alive: true, lastStandUsed: true }).state.mods.lastStand).toBe(false)
    expect(applyRun(run, { type: 'waveEnded', coins: 0, alive: true }).state.mods.lastStand).toBe(true)
  })
})
