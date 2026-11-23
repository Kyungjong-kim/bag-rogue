import type { ItemId, UnlockId, UpgradeKey } from '../types'

export const UPGRADE_MAX = 5

export interface UpgradeDef {
  key: UpgradeKey
  name: string
  perLevel: number
  /** Cost of buying level (current + 1). */
  cost: (current: number) => number
}

export const UPGRADES: Readonly<Record<UpgradeKey, UpgradeDef>> = {
  maxHp: { key: 'maxHp', name: '최대 체력', perLevel: 5, cost: (level) => 5 * (level + 1) },
  startCoins: { key: 'startCoins', name: '시작 코인', perLevel: 2, cost: (level) => 5 * (level + 1) },
  moveSpeed: { key: 'moveSpeed', name: '이동속도', perLevel: 3, cost: (level) => 5 * (level + 1) },
}

export const BASE_START_COINS = 5
export const CLEAR_BONUS_STARS = 10

/** Items that start locked; everything else is in the shop pool from the first run. */
export const LOCKED_ITEMS: Readonly<Partial<Record<UnlockId, ItemId>>> = {
  'lightning-orb': 'lightning-orb',
  'throwing-axe': 'throwing-axe',
  'fire-charm': 'fire-charm',
  'lucky-pendant': 'lucky-pendant',
}

export interface UnlockRule {
  id: UnlockId
  name: string
  condition: string
}

export const UNLOCKS: readonly UnlockRule[] = [
  { id: 'hunter', name: '사냥꾼', condition: '숲길 클리어' },
  { id: 'crypt', name: '지하묘지', condition: '숲길 클리어' },
  { id: 'lightning-orb', name: '번개 오브', condition: '웨이브 5 도달' },
  { id: 'throwing-axe', name: '던지는 도끼', condition: '한 판에 코인 100개 획득' },
  { id: 'fire-charm', name: '화염 부적', condition: '무기 ★3 만들기' },
  { id: 'lucky-pendant', name: '행운의 펜던트', condition: '지하묘지 클리어' },
]
