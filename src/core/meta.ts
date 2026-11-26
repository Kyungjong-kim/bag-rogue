import { BOSS_REACHED } from './constants'
import { CLEAR_BONUS_STARS, GROWTH_MAX, PERK_COST, growthCap, growthCost, perkDef, GROWTH_CAPS } from './data/meta'
import type { MetaCommand, MetaEvent, MetaState, PerkId, RejectReason, Result, RunSummary, UnlockId } from './types'
import { unlockedStages } from './unlocks'

export function createMeta(): MetaState {
  return {
    version: 5,
    stars: 0,
    gold: 0,
    level: 0,
    perks: [],
    unlocked: [],
    best: {},
    stages: ['forest'],
    tutorial: { firstPrep: false, firstAccessory: false },
  }
}

export function starsFor(summary: RunSummary): number {
  return summary.reached + (summary.won ? CLEAR_BONUS_STARS : 0)
}

/** Character and item unlocks earned by this run, in display order (stage unlocks: `core/unlocks.ts`). */
export function unlocksFor(summary: RunSummary): UnlockId[] {
  const earned: UnlockId[] = []
  if (summary.won && summary.stageId === 'forest') earned.push('hunter')
  if (summary.reached >= 5) earned.push('lightning-orb')
  if (summary.coinsEarned >= 100) earned.push('throwing-axe')
  if (summary.bestStar >= 3) earned.push('fire-charm')
  if (summary.won && summary.stageId === 'dungeon') earned.push('lucky-pendant')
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
    case 'levelUp':
      return levelUp(state, events)
    case 'buyPerk':
      return buyPerk(state, command.id, events)
    case 'tutorialSeen':
      state.tutorial[command.key] = true
      return null
  }
}

function finishRun(state: MetaState, summary: RunSummary, events: MetaEvent[]): void {
  const stars = starsFor(summary)
  state.stars += stars
  events.push({ type: 'starsChanged', delta: stars })
  if (summary.gold > 0) {
    state.gold += summary.gold
    events.push({ type: 'goldChanged', delta: summary.gold })
  }
  const record = summary.won ? BOSS_REACHED + 1 : summary.reached
  state.best[summary.stageId] = Math.max(state.best[summary.stageId] ?? 0, record)
  const stages = unlockedStages(state)
  for (const id of stages) if (!state.stages.includes(id)) events.push({ type: 'stageUnlocked', id })
  state.stages = stages
  for (const id of unlocksFor(summary)) {
    if (state.unlocked.includes(id)) continue
    state.unlocked.push(id)
    events.push({ type: 'unlocked', id })
  }
}

function levelUp(state: MetaState, events: MetaEvent[]): RejectReason | null {
  if (state.level >= GROWTH_MAX) return 'maxLevel'
  if (state.level >= growthCap(state.perks)) return 'levelCapped'
  const cost = growthCost(state.level + 1)
  if (state.gold < cost) return 'notEnoughGold'
  state.gold -= cost
  state.level += 1
  events.push({ type: 'goldChanged', delta: -cost })
  events.push({ type: 'leveledUp', level: state.level })
  return null
}

/** Breakthrough perks need the growth level of their tier's cap (10 / 20 / 30). */
export function perkRequiredLevel(id: PerkId): number {
  return GROWTH_CAPS[perkDef(id).tier - 1] ?? GROWTH_MAX
}

function buyPerk(state: MetaState, id: PerkId, events: MetaEvent[]): RejectReason | null {
  if (state.perks.includes(id)) return 'alreadyOwned'
  if (state.level < perkRequiredLevel(id)) return 'levelTooLow'
  const cost = PERK_COST[perkDef(id).tier]
  if (state.stars < cost) return 'notEnoughStars'
  state.stars -= cost
  state.perks.push(id)
  events.push({ type: 'starsChanged', delta: -cost })
  events.push({ type: 'perkBought', id })
  return null
}
