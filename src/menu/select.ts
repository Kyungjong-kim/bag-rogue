import { BOSS_REACHED } from '../core/constants'
import { CHARACTERS } from '../core/data/characters'
import { UNLOCKS } from '../core/data/meta'
import { STAGES } from '../core/data/stages'
import { ITEMS } from '../core/data/items'
import type { CharacterId, MetaState, StageId, UnlockId } from '../core/types'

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
  locked: boolean
  lockHint: string | null
  /** Best result so far, e.g. "최고 웨이브 3", "보스 도달", "클리어", or null if never played. */
  best: string | null
  /** The stage boss has been beaten. */
  cleared: boolean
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

export function stageOptions(meta: MetaState): StageOption[] {
  return Object.values(STAGES).map((s) => {
    const locked = isLocked(meta, s.unlock)
    return { id: s.id, name: s.name, locked, lockHint: locked ? hintFor(s.unlock) : null, best: bestLabel(meta.best[s.id]), cleared: meta.best[s.id] > BOSS_REACHED }
  })
}
