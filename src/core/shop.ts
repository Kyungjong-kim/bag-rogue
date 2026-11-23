import { SHOP_SLOTS, SHOP_WEIGHTS } from './constants'
import { BAG_PIECE_IDS, ITEMS } from './data/items'
import { createRandom, hashSeed } from './rng'
import type { ItemId, OwnedItem, RunState } from './types'

export function priceOf(run: RunState, itemId: ItemId): number {
  const def = ITEMS[itemId]
  return def.kind === 'bagPiece' ? def.basePrice + def.priceStep * run.bagPiecesBought : def.price
}

/** 1, 2, 3 … coins per prep; with the "무료 새로고침" perk the first one costs nothing. */
export function rerollCost(run: RunState): number {
  return run.mods.freeReroll && run.shop.rerolls === 0 ? 0 : 1 + run.shop.rerolls
}

/** Half the paid price (three quarters with the "좋은 흥정" perk). */
export function sellRefund(item: OwnedItem, sellRate: number): number {
  return Math.floor(item.paid * sellRate)
}

/** Offers depend only on (seed, prep index, reroll count), so reloading cannot change them. */
export function rollOffers(run: RunState): ItemId[] {
  const prep = run.phase.type === 'prep' ? run.phase.index : 0
  const rand = createRandom(hashSeed(run.seed, prep, run.shop.rerolls))
  const weapons = run.pool.filter((id) => ITEMS[id].kind === 'weapon')
  const accessories = run.pool.filter((id) => ITEMS[id].kind === 'accessory')
  const pick = (list: readonly ItemId[]): ItemId => list[Math.floor(rand() * list.length)] ?? 'bag-piece'
  return Array.from({ length: SHOP_SLOTS }, () => {
    const r = rand()
    if (r < SHOP_WEIGHTS.weapon || accessories.length === 0) return pick(weapons)
    if (r < SHOP_WEIGHTS.weapon + SHOP_WEIGHTS.accessory) return pick(accessories)
    return pick(BAG_PIECE_IDS)
  })
}
