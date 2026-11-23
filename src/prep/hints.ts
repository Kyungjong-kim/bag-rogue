import { ITEMS } from '../core/data/items'
import type { MetaState, RunEvent, RunState } from '../core/types'

/** First prep (spec §2.11): point from a staged item to the bag until the player places one. */
export function showFirstPrepHint(run: RunState, meta: MetaState): boolean {
  return !meta.tutorial.firstPrep && run.phase.type === 'prep' && run.staging.some((s) => s !== null)
}

/** True when these events bought the player's first accessory and the bubble has not been shown yet. */
export function firstAccessoryBought(events: RunEvent[], meta: MetaState): boolean {
  return !meta.tutorial.firstAccessory && events.some((e) => e.type === 'bought' && ITEMS[e.itemId].kind === 'accessory')
}

export const ACCESSORY_HINT = '닿은 무기를 강화해요'
export const FIRST_PREP_HINT = '가방으로 끌어 놓으세요'
