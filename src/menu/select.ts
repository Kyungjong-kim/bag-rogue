import { BOSS_REACHED } from '../core/constants'
import { CHARACTERS } from '../core/data/characters'
import { UNLOCKS } from '../core/data/meta'
import { STAGE_INFO, STAGE_ORDER, isAvailable } from '../core/data/stages'
import { ITEMS, WEAPONS } from '../core/data/items'
import { availableItems } from '../core/run'
import type { CharacterId, MetaState, StageId, UnlockId, WeaponId } from '../core/types'
import { isCleared, lockHint, unlockedStages } from '../core/unlocks'

export interface CharacterOption {
  id: CharacterId
  name: string
  /** e.g. "체력 100 · 이동 100% · 장검" */
  stats: string
  locked: boolean
  /** Unlock condition while locked, else null. */
  lockHint: string | null
}

export interface StageOption {
  id: StageId
  name: string
  /** The theme has content; false shows it as 「준비 중」 (always locked). */
  available: boolean
  locked: boolean
  /** "<previous stage> 클리어 시 열림" or "준비 중" while locked, else null. */
  lockHint: string | null
  /** Best result so far, e.g. "최고 웨이브 3", "보스 도달", "클리어", or null if never played. */
  best: string | null
  /** The stage boss has been beaten. */
  cleared: boolean
  bossName: string | null
}

const isLocked = (meta: MetaState, unlock: UnlockId | null): boolean => unlock !== null && !meta.unlocked.includes(unlock)
const hintFor = (unlock: UnlockId | null): string | null => UNLOCKS.find((u) => u.id === unlock)?.condition ?? null

export function characterOptions(meta: MetaState): CharacterOption[] {
  return Object.values(CHARACTERS).map((c) => {
    const locked = isLocked(meta, c.unlock)
    const items = c.start.map((s) => ITEMS[s.itemId].name).join('·')
    return { id: c.id, name: c.name, stats: `체력 ${c.maxHp} · 이동 ${c.speedPct}% · ${items}`, locked, lockHint: locked ? hintFor(c.unlock) : null }
  })
}

export function bestLabel(best: number): string | null {
  if (best <= 0) return null
  if (best > BOSS_REACHED) return '클리어'
  if (best === BOSS_REACHED) return '보스 도달'
  return `최고 웨이브 ${best}`
}

/** One option per theme, in theme order. */
export function stageOptions(meta: MetaState): StageOption[] {
  const open = unlockedStages(meta)
  return STAGE_ORDER.map((id) => {
    const available = isAvailable(id)
    const locked = !available || !open.includes(id)
    const { name, bossName } = STAGE_INFO[id]
    return { id, name, available, locked, lockHint: locked ? lockHint(id) : null, best: bestLabel(meta.best[id] ?? 0), cleared: isCleared(meta, id), bossName }
  })
}

export interface StartWeaponOption {
  id: WeaponId
  name: string
}

/** Weapons the "추가 시작 무기" perk may add (unlocked ones); empty without the perk. */
export function startWeaponOptions(meta: MetaState): StartWeaponOption[] {
  if (!meta.perks.includes('startWeapon')) return []
  return availableItems(meta.unlocked)
    .filter((id): id is WeaponId => ITEMS[id].kind === 'weapon')
    .map((id) => ({ id, name: WEAPONS[id].name }))
}

