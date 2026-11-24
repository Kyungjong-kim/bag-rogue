import type { AccessoryId, BagPieceId, ItemId, Star, WeaponId } from '../types'

export type WeaponPattern = 'stab' | 'arc' | 'projectile' | 'pierce' | 'boomerang' | 'spin' | 'explosion' | 'chain'

export interface WeaponDef {
  kind: 'weapon'
  id: WeaponId
  name: string
  w: number
  h: number
  price: number
  damage: number
  cooldown: number
  range: number
  pattern: WeaponPattern
  /** Average enemies hit per attack. Used only by the balance model. */
  hits: number
  /** Times each struck enemy is hit per attack (hammer spin, axe out and back); default 1. Balance model only. */
  strikes?: number
}

export type AccessoryEffect =
  | { scope: 'adjacent'; kind: 'damagePct'; value: number }
  | { scope: 'adjacent'; kind: 'attackSpeedPct'; value: number }
  | { scope: 'adjacent'; kind: 'burn'; dps: number; duration: number }
  | { scope: 'global'; kind: 'armor' | 'maxHp' | 'regen' | 'magnet' | 'coinPct'; value: number }

export interface AccessoryDef {
  kind: 'accessory'
  id: AccessoryId
  name: string
  w: number
  h: number
  price: number
  effect: AccessoryEffect
}

export interface BagPieceDef {
  kind: 'bagPiece'
  id: BagPieceId
  name: string
  w: number
  h: number
  /** Cells inside the unrotated w×h box; absent = the whole box. */
  shape?: readonly (readonly [number, number])[]
  basePrice: number
  /** Every bag piece bought in the run (any kind) raises every piece's price by this. */
  priceStep: number
}

export type ItemDef = WeaponDef | AccessoryDef | BagPieceDef

export const WEAPONS: Readonly<Record<WeaponId, WeaponDef>> = {
  dagger: { kind: 'weapon', id: 'dagger', name: '단검', w: 1, h: 1, price: 6, damage: 6, cooldown: 0.4, range: 28, pattern: 'stab', hits: 1 },
  longsword: { kind: 'weapon', id: 'longsword', name: '장검', w: 1, h: 2, price: 10, damage: 12, cooldown: 1.0, range: 40, pattern: 'arc', hits: 2.5 },
  bow: { kind: 'weapon', id: 'bow', name: '활', w: 1, h: 2, price: 8, damage: 12, cooldown: 0.8, range: 160, pattern: 'projectile', hits: 1.5 },
  spear: { kind: 'weapon', id: 'spear', name: '창', w: 1, h: 2, price: 8, damage: 12, cooldown: 1.1, range: 90, pattern: 'pierce', hits: 2 },
  'throwing-axe': { kind: 'weapon', id: 'throwing-axe', name: '던지는 도끼', w: 1, h: 1, price: 8, damage: 8, cooldown: 1.4, range: 120, pattern: 'boomerang', hits: 2, strikes: 2 },
  'great-hammer': { kind: 'weapon', id: 'great-hammer', name: '거대 망치', w: 1, h: 3, price: 12, damage: 11, cooldown: 3.0, range: 36, pattern: 'spin', hits: 6, strikes: 2 },
  'fire-staff': { kind: 'weapon', id: 'fire-staff', name: '화염 지팡이', w: 1, h: 2, price: 12, damage: 18, cooldown: 1.8, range: 140, pattern: 'explosion', hits: 3 },
  'lightning-orb': { kind: 'weapon', id: 'lightning-orb', name: '번개 오브', w: 1, h: 1, price: 7, damage: 9, cooldown: 1.2, range: 120, pattern: 'chain', hits: 1.8 },
}

export const ACCESSORIES: Readonly<Record<AccessoryId, AccessoryDef>> = {
  whetstone: { kind: 'accessory', id: 'whetstone', name: '숫돌', w: 1, h: 1, price: 5, effect: { scope: 'adjacent', kind: 'damagePct', value: 20 } },
  feather: { kind: 'accessory', id: 'feather', name: '깃털', w: 1, h: 1, price: 5, effect: { scope: 'adjacent', kind: 'attackSpeedPct', value: 15 } },
  'fire-charm': { kind: 'accessory', id: 'fire-charm', name: '화염 부적', w: 1, h: 1, price: 7, effect: { scope: 'adjacent', kind: 'burn', dps: 3, duration: 3 } },
  'leather-armor': { kind: 'accessory', id: 'leather-armor', name: '가죽 갑옷', w: 2, h: 2, price: 8, effect: { scope: 'global', kind: 'armor', value: 3 } },
  'life-ring': { kind: 'accessory', id: 'life-ring', name: '생명의 반지', w: 1, h: 1, price: 6, effect: { scope: 'global', kind: 'maxHp', value: 20 } },
  herb: { kind: 'accessory', id: 'herb', name: '재생 약초', w: 1, h: 1, price: 5, effect: { scope: 'global', kind: 'regen', value: 0.5 } },
  'pull-necklace': { kind: 'accessory', id: 'pull-necklace', name: '끌림의 목걸이', w: 1, h: 1, price: 4, effect: { scope: 'global', kind: 'magnet', value: 40 } },
  'lucky-pendant': { kind: 'accessory', id: 'lucky-pendant', name: '행운의 펜던트', w: 1, h: 1, price: 6, effect: { scope: 'global', kind: 'coinPct', value: 10 } },
}

/** About 3 coins per cell; the shared step makes each further expansion dearer. */
export const BAG_PIECES: Readonly<Record<BagPieceId, BagPieceDef>> = {
  'bag-piece-1': { kind: 'bagPiece', id: 'bag-piece-1', name: '작은 가방 조각', w: 1, h: 1, basePrice: 3, priceStep: 3 },
  'bag-piece': { kind: 'bagPiece', id: 'bag-piece', name: '가방 조각', w: 1, h: 2, basePrice: 6, priceStep: 3 },
  'bag-piece-l': { kind: 'bagPiece', id: 'bag-piece-l', name: 'ㄱ자 가방 조각', w: 2, h: 2, shape: [[0, 0], [1, 0], [1, 1]], basePrice: 9, priceStep: 3 },
  'bag-piece-4': { kind: 'bagPiece', id: 'bag-piece-4', name: '긴 가방 조각', w: 1, h: 4, basePrice: 12, priceStep: 3 },
}
export const BAG_PIECE: BagPieceDef = BAG_PIECES['bag-piece']
export const BAG_PIECE_IDS = Object.keys(BAG_PIECES) as BagPieceId[]

export const ITEMS: Readonly<Record<ItemId, ItemDef>> = { ...WEAPONS, ...ACCESSORIES, ...BAG_PIECES }

export function isBagPiece(id: ItemId): id is BagPieceId {
  return ITEMS[id].kind === 'bagPiece'
}

/** Lightning orb: enemies one bolt reaches — 2 at ★1, one more per star. */
export const chainTargetsAt = (star: Star): number => star + 1

/** Star multiplier: weapon damage, and every accessory effect value (burn: damage per second). */
export const STAR_DAMAGE: Readonly<Record<Star, number>> = { 1: 1, 2: 1.8, 3: 3.2 }

export function isItemId(id: string): id is ItemId {
  return Object.hasOwn(ITEMS, id)
}
