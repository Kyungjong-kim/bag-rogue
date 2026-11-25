import { BOSS_REACHED } from './constants'
import { STAGE_INFO, STAGE_ORDER, isAvailable } from './data/stages'
import type { MetaState, StageId } from './types'

/** What the unlock rule reads from the meta save. */
export type StageProgress = Pick<MetaState, 'best' | 'stages'>

/** Themes with content, in theme order: the order stages unlock in. */
export function availableOrder(): StageId[] {
  return STAGE_ORDER.filter(isAvailable)
}

/** The stage's boss has been beaten. */
export function isCleared(meta: Pick<MetaState, 'best'>, id: StageId): boolean {
  return (meta.best[id] ?? 0) > BOSS_REACHED
}

/** Open stages in `STAGE_ORDER` order: forest ∪ ever unlocked (never re-locks) ∪ next available after each cleared one. */
export function unlockedStages(meta: StageProgress): StageId[] {
  const open = new Set<StageId>(['forest', ...meta.stages])
  const order = availableOrder()
  order.forEach((id, i) => {
    const next = order[i + 1]
    if (next && isCleared(meta, id)) open.add(next)
  })
  return STAGE_ORDER.filter((id) => open.has(id))
}

export function isUnlocked(meta: StageProgress, id: StageId): boolean {
  return unlockedStages(meta).includes(id)
}

/** Why a stage is closed: "<previous available stage> 클리어 시 열림", or "준비 중" for a theme without content. */
export function lockHint(id: StageId): string {
  if (!isAvailable(id)) return '준비 중'
  const order = availableOrder()
  const prev = order[order.indexOf(id) - 1]
  return prev ? `${STAGE_INFO[prev].name} 클리어 시 열림` : ''
}
