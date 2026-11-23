import { BOSS_REACHED } from './constants'
import { CLEAR_BONUS_STARS, UPGRADE_MAX, UPGRADES } from './data/meta'
import type { MetaCommand, MetaEvent, MetaState, RejectReason, Result, RunSummary, UnlockId, UpgradeKey } from './types'

export function createMeta(): MetaState {
  return {
    version: 1,
    stars: 0,
    upgrades: { maxHp: 0, startCoins: 0, moveSpeed: 0 },
    unlocked: [],
    best: { forest: 0, crypt: 0 },
    tutorial: { firstPrep: false, firstAccessory: false },
  }
}

export function starsFor(summary: RunSummary): number {
  return summary.reached + (summary.won ? CLEAR_BONUS_STARS : 0)
}

/** Unlocks earned by this run, in display order. */
export function unlocksFor(summary: RunSummary): UnlockId[] {
  const earned: UnlockId[] = []
  if (summary.won && summary.stageId === 'forest') earned.push('hunter', 'crypt')
  if (summary.reached >= 5) earned.push('lightning-orb')
  if (summary.coinsEarned >= 100) earned.push('throwing-axe')
  if (summary.bestStar >= 3) earned.push('fire-charm')
  if (summary.won && summary.stageId === 'crypt') earned.push('lucky-pendant')
  return earned
}

export function applyMeta(prev: MetaState, command: MetaCommand): Result<MetaState, MetaEvent> {
  const state = structuredClone(prev)
  const events: MetaEvent[] = []
  const rejection = runCommand(state, command, events)
  if (rejection) return { state: prev, events: [{ type: 'rejected', reason: rejection }] }
  return { state, events }
}

function runCommand(state: MetaState, command: MetaCommand, events: MetaEvent[]): RejectReason | null {
  switch (command.type) {
    case 'runFinished':
      finishRun(state, command.summary, events)
      return null
    case 'buyUpgrade':
      return buyUpgrade(state, command.key, events)
    case 'tutorialSeen':
      state.tutorial[command.key] = true
      return null
  }
}

function finishRun(state: MetaState, summary: RunSummary, events: MetaEvent[]): void {
  const stars = starsFor(summary)
  state.stars += stars
  events.push({ type: 'starsChanged', delta: stars })
  const record = summary.won ? BOSS_REACHED + 1 : summary.reached
  state.best[summary.stageId] = Math.max(state.best[summary.stageId], record)
  for (const id of unlocksFor(summary)) {
    if (state.unlocked.includes(id)) continue
    state.unlocked.push(id)
    events.push({ type: 'unlocked', id })
  }
}

function buyUpgrade(state: MetaState, key: UpgradeKey, events: MetaEvent[]): RejectReason | null {
  const level = state.upgrades[key]
  if (level >= UPGRADE_MAX) return 'maxLevel'
  const cost = UPGRADES[key].cost(level)
  if (state.stars < cost) return 'notEnoughStars'
  state.stars -= cost
  state.upgrades[key] = level + 1
  events.push({ type: 'starsChanged', delta: -cost })
  events.push({ type: 'upgraded', key, level: level + 1 })
  return null
}
