import { GROWTH_MAX, GROWTH_STATS, PERK_COST, PERKS, UNLOCKS, growthCap, growthCost, growthStatOf, growthTotals } from '../core/data/meta'
import { perkRequiredLevel } from '../core/meta'
import type { MetaState, PerkId, UnlockId } from '../core/types'

export interface GrowthView {
  level: number
  max: number
  /** Highest level reachable before the next breakthrough. */
  cap: number
  /** At the cap and waiting for a breakthrough perk. */
  needsBreakthrough: boolean
  /** Gold for the next level, or null at the maximum / cap. */
  nextCost: number | null
  canLevel: boolean
  /** What the next level adds, e.g. "공격력 +2%". */
  nextGain: string | null
  /** Totals so far, e.g. ["공격력 +6%", "최대 체력 +8", …]. */
  totals: string[]
}

const fmt = (v: number): string => String(Math.round(v * 10) / 10)

export function growthView(meta: MetaState): GrowthView {
  const cap = growthCap(meta.perks)
  const atCap = meta.level >= cap
  const nextCost = meta.level < GROWTH_MAX && !atCap ? growthCost(meta.level + 1) : null
  const next = meta.level < GROWTH_MAX ? growthStatOf(meta.level + 1) : null
  const totals = growthTotals(meta.level)
  return {
    level: meta.level,
    max: GROWTH_MAX,
    cap,
    needsBreakthrough: atCap && meta.level < GROWTH_MAX,
    nextCost,
    canLevel: nextCost !== null && meta.gold >= nextCost,
    nextGain: next ? `${next.name} +${fmt(next.perLevel)}${next.unit}` : null,
    totals: GROWTH_STATS.map((s) => `${s.name} +${fmt(totals[s.stat])}${s.unit}`),
  }
}

export interface PerkRow {
  id: PerkId
  name: string
  description: string
  owned: boolean
  canBuy: boolean
  /** Why it cannot be bought yet: the tier level, or stars; null when buyable or owned. */
  blocked: 'level' | 'stars' | null
}

export interface PerkTier {
  tier: 1 | 2 | 3
  requiredLevel: number
  cost: number
  /** The growth level reaches this tier's cap (its perks can be bought). */
  reached: boolean
  /** A perk of this tier is owned, which lifted the cap. */
  opened: boolean
  perks: PerkRow[]
}

export function perkTiers(meta: MetaState): PerkTier[] {
  return ([1, 2, 3] as const).map((tier) => {
    const defs = PERKS.filter((p) => p.tier === tier)
    const requiredLevel = defs[0] ? perkRequiredLevel(defs[0].id) : GROWTH_MAX
    const cost = PERK_COST[tier]
    const reached = meta.level >= requiredLevel
    return {
      tier,
      requiredLevel,
      cost,
      reached,
      opened: defs.some((d) => meta.perks.includes(d.id)),
      perks: defs.map((d) => {
        const owned = meta.perks.includes(d.id)
        const blocked = owned ? null : !reached ? 'level' : meta.stars < cost ? 'stars' : null
        return { id: d.id, name: d.name, description: d.description, owned, canBuy: !owned && blocked === null, blocked }
      }),
    }
  })
}

export interface UnlockRow {
  id: UnlockId
  name: string
  condition: string
  unlocked: boolean
}

export function unlockRows(meta: MetaState): UnlockRow[] {
  return UNLOCKS.map((u) => ({ id: u.id, name: u.name, condition: u.condition, unlocked: meta.unlocked.includes(u.id) }))
}
