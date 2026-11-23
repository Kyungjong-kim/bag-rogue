import { SHOP_SLOTS, SHOP_WEIGHTS } from './constants'
import { ITEMS } from './data/items'
import { createRandom, hashSeed } from './rng'
import type { ItemId, OwnedItem, RunState } from './types'

export function priceOf(run: RunState, itemId: ItemId): number {
  const def = ITEMS[itemId]
  return def.kind === 'bagPiece' ? def.basePrice + def.priceStep * run.bagPiecesBought : def.price
}

export function rerollCost(run: RunState): number {
  return 1 + run.shop.rerolls
}

export function sellRefund(item: OwnedItem): number {
  return Math.floor(item.paid / 2)
}

/** Offers depend only on (seed, prep index, reroll count), so reloading cannot change them. */
export function rollOffers(run: RunState): ItemId[] {
  const prep = run.phase.type === 'prep' ? run.phase.index : 0
  const rand = createRandom(hashSeed(run.seed, prep, run.shop.rerolls))
  const weapons = run.pool.filter((id) => ITEMS[id].kind === 'weapon')
  const accessories = run.pool.filter((id) => ITEMS[id].kind === 'accessory')
  const pick = (list: ItemId[]): ItemId => list[Math.floor(rand() * list.length)] ?? 'bag-piece'
  return Array.from({ length: SHOP_SLOTS }, () => {
    const r = rand()
    if (r < SHOP_WEIGHTS.weapon || accessories.length === 0) return pick(weapons)
    if (r < SHOP_WEIGHTS.weapon + SHOP_WEIGHTS.accessory) return pick(accessories)
    return 'bag-piece'
  })
}
