import type { ItemId, MetaState, PerkId, RunMods, UnlockId } from '../types'

export const BASE_START_COINS = 5
export const CLEAR_BONUS_STARS = 10

// --- growth levels (gold) -----------------------------------------------------

export const GROWTH_MAX = 40
/** Levels where growth stops until a breakthrough perk of that tier is bought. */
export const GROWTH_CAPS: readonly number[] = [10, 20, 30]

/** Gold to go from level L−1 to L (L ≥ 1). */
export function growthCost(level: number): number {
  return Math.round(30 * 1.18 ** (level - 1))
}

export type GrowthStat = 'damagePct' | 'maxHp' | 'attackSpeedPct' | 'armor'

/** Levels raise these in turn: level 1 damage, 2 HP, 3 attack speed, 4 armor, 5 damage … */
export const GROWTH_STATS: readonly { stat: GrowthStat; name: string; perLevel: number; unit: string }[] = [
  { stat: 'damagePct', name: '공격력', perLevel: 2, unit: '%' },
  { stat: 'maxHp', name: '최대 체력', perLevel: 4, unit: '' },
  { stat: 'attackSpeedPct', name: '공격속도', perLevel: 1.5, unit: '%' },
  { stat: 'armor', name: '방어', perLevel: 0.5, unit: '' },
]

export const growthStatOf = (level: number) => GROWTH_STATS[(level - 1) % GROWTH_STATS.length] ?? GROWTH_STATS[0]

/** Sum of all growth stats up to `level`. */
export function growthTotals(level: number): Record<GrowthStat, number> {
  const totals: Record<GrowthStat, number> = { damagePct: 0, maxHp: 0, attackSpeedPct: 0, armor: 0 }
  for (let l = 1; l <= level; l++) {
    const s = growthStatOf(l)
    if (s) totals[s.stat] += s.perLevel
  }
  return totals
}

// --- breakthrough perks (stars) -------------------------------------------------

export interface PerkDef {
  id: PerkId
  /** 1, 2 or 3: needs growth level GROWTH_CAPS[tier − 1]; the first perk bought in a tier lifts that cap. */
  tier: 1 | 2 | 3
  name: string
  description: string
}

export const PERK_COST: Readonly<Record<1 | 2 | 3, number>> = { 1: 15, 2: 30, 3: 50 }

export const PERKS: readonly PerkDef[] = [
  { id: 'startWeapon', tier: 1, name: '추가 시작 무기', description: '해금한 무기 하나를 골라 더 들고 시작' },
  { id: 'stagingSlot', tier: 1, name: '대기칸 +1', description: '대기칸 3칸 → 4칸' },
  { id: 'startCoins', tier: 1, name: '시작 코인 +10', description: '판을 코인 15개로 시작' },
  { id: 'bagCells', tier: 2, name: '시작 가방 +2칸', description: '가방 오른쪽 위에 2칸 추가' },
  { id: 'freeReroll', tier: 2, name: '무료 새로고침', description: '정비마다 첫 새로고침 무료' },
  { id: 'bossDamage', tier: 2, name: '보스 사냥꾼', description: '보스에게 주는 피해 +20%' },
  { id: 'lastStand', tier: 3, name: '한 번 버티기', description: '판마다 1회, 쓰러질 피해를 받아도 체력 1로 버팀' },
  { id: 'accessoryBoost', tier: 3, name: '장신구 강화', description: '모든 장신구 효과 +20%' },
  { id: 'sellRate', tier: 3, name: '좋은 흥정', description: '판매 가격 50% → 75%' },
]

export const perkDef = (id: PerkId): PerkDef => PERKS.find((p) => p.id === id) ?? (PERKS[0] as PerkDef)

/** Highest growth level reachable with these perks: 10, then +10 for each tier opened, up to GROWTH_MAX. */
export function growthCap(perks: readonly PerkId[]): number {
  let cap = GROWTH_CAPS[0] ?? GROWTH_MAX
  for (let tier = 1; tier <= GROWTH_CAPS.length; tier++) {
    if (!perks.some((p) => perkDef(p).tier === tier)) break
    cap = GROWTH_CAPS[tier] ?? GROWTH_MAX
  }
  return cap
}

/** Everything the meta progress changes inside one run, fixed when the run starts. */
export function runModsFor(meta: Pick<MetaState, 'level' | 'perks'>): RunMods {
  const g = growthTotals(meta.level)
  const has = (id: PerkId) => meta.perks.includes(id)
  return {
    damagePct: g.damagePct,
    attackSpeedPct: g.attackSpeedPct,
    maxHp: g.maxHp,
    armor: g.armor,
    accessoryPct: has('accessoryBoost') ? 20 : 0,
    bossDamagePct: has('bossDamage') ? 20 : 0,
    freeReroll: has('freeReroll'),
    sellRate: has('sellRate') ? 0.75 : 0.5,
    lastStand: has('lastStand'),
  }
}

export const NO_MODS: RunMods = runModsFor({ level: 0, perks: [] })

// --- unlocks -------------------------------------------------------------------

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
  { id: 'swamp', name: '늪지대', condition: '숲길 클리어' },
  { id: 'crypt', name: '지하묘지', condition: '늪지대 클리어' },
  { id: 'lightning-orb', name: '번개 오브', condition: '웨이브 5 도달' },
  { id: 'throwing-axe', name: '던지는 도끼', condition: '한 판에 코인 100개 획득' },
  { id: 'fire-charm', name: '화염 부적', condition: '무기 ★3 만들기' },
  { id: 'lucky-pendant', name: '행운의 펜던트', condition: '지하묘지 클리어' },
]

/** The upgrades of v1 saves (each 0..5) — removed in v2. */
export const V1_UPGRADE_KEYS = ['maxHp', 'startCoins', 'moveSpeed'] as const
export const V1_UPGRADE_MAX = 5

/** v1 saves: stars spent on the removed upgrades (level n cost 5 + 10 + … + 5n per upgrade) are refunded. */
export function refundV1Upgrades(upgrades: Readonly<Record<(typeof V1_UPGRADE_KEYS)[number], number>>): number {
  return V1_UPGRADE_KEYS.reduce((sum, key) => sum + (5 * upgrades[key] * (upgrades[key] + 1)) / 2, 0)
}
