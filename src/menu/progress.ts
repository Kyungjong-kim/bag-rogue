import { UNLOCKS, UPGRADE_MAX, UPGRADES } from '../core/data/meta'
import type { MetaState, UnlockId, UpgradeKey } from '../core/types'

export interface UpgradeRow {
  key: UpgradeKey
  name: string
  level: number
  max: number
  /** e.g. "+10" or "+6%" for the current level. */
  effect: string
  /** Cost of the next level, or null at the maximum. */
  nextCost: number | null
  canBuy: boolean
}

export interface UnlockRow {
  id: UnlockId
  name: string
  condition: string
  unlocked: boolean
}

const UNITS: Readonly<Record<UpgradeKey, string>> = { maxHp: '', startCoins: '', moveSpeed: '%' }

export function upgradeRows(meta: MetaState): UpgradeRow[] {
  return Object.values(UPGRADES).map((u) => {
    const level = meta.upgrades[u.key]
    const nextCost = level < UPGRADE_MAX ? u.cost(level) : null
    return {
      key: u.key,
      name: u.name,
      level,
      max: UPGRADE_MAX,
      effect: `+${level * u.perLevel}${UNITS[u.key]}`,
      nextCost,
      canBuy: nextCost !== null && meta.stars >= nextCost,
    }
  })
}

export function unlockRows(meta: MetaState): UnlockRow[] {
  return UNLOCKS.map((u) => ({ id: u.id, name: u.name, condition: u.condition, unlocked: meta.unlocked.includes(u.id) }))
}
