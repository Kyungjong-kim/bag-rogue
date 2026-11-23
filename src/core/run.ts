import { checkBagPiecePlacement, checkItemPlacement, createBag, footprint, itemAt, cellKey } from './bag/grid'
import { coinBonusOf } from './bag/loadout'
import { BOSS_REACHED, STAGING_SLOTS, WAVE_COUNT } from './constants'
import { CHARACTERS } from './data/characters'
import { ITEMS } from './data/items'
import { BASE_START_COINS, LOCKED_ITEMS, UPGRADES } from './data/meta'
import { priceOf, rerollCost, rollOffers, sellRefund } from './shop'
import type {
  CharacterId,
  ItemId,
  MetaState,
  OwnedItem,
  Phase,
  PlacedItem,
  RejectReason,
  Result,
  Rotation,
  RunCommand,
  RunEvent,
  RunState,
  RunSummary,
  StageId,
  UnlockId,
} from './types'

/** Weapons and accessories the shop may offer, given the player's unlocks. */
export function availableItems(unlocked: readonly UnlockId[]): ItemId[] {
  const locked = new Set<string>(
    (Object.entries(LOCKED_ITEMS) as [UnlockId, string][])
      .filter(([unlockId]) => !unlocked.includes(unlockId))
      .map(([, itemId]) => itemId),
  )
  return (Object.keys(ITEMS) as ItemId[]).filter((id) => ITEMS[id].kind !== 'bagPiece' && !locked.has(id))
}

export function createRun(options: { seed: number; characterId: CharacterId; stageId: StageId; meta: MetaState }): RunState {
  const character = CHARACTERS[options.characterId]
  const bag = createBag(character.bag.w, character.bag.h)
  let nextUid = 1
  for (const start of character.start) {
    const def = ITEMS[start.itemId]
    const price = def.kind === 'bagPiece' ? def.basePrice : def.price
    bag.items.push({ uid: `i${nextUid++}`, itemId: start.itemId, star: 1, paid: price, x: start.x, y: start.y, rot: start.rot })
  }
  return {
    version: 1,
    seed: options.seed >>> 0,
    characterId: options.characterId,
    stageId: options.stageId,
    pool: availableItems(options.meta.unlocked),
    phase: { type: 'wave', index: 1 },
    coins: BASE_START_COINS + options.meta.upgrades.startCoins * UPGRADES.startCoins.perLevel,
    bag,
    staging: Array<OwnedItem | null>(STAGING_SLOTS).fill(null),
    shop: { offers: [], rerolls: 0 },
    bagPiecesBought: 0,
    nextUid,
    coinsEarned: 0,
    bestStar: 1,
  }
}

export function applyRun(prev: RunState, command: RunCommand): Result<RunState, RunEvent> {
  const state = structuredClone(prev)
  const events: RunEvent[] = []
  const rejection = runCommand(state, command, events)
  if (rejection) return { state: prev, events: [{ type: 'rejected', reason: rejection }] }
  return { state, events }
}

function runCommand(state: RunState, command: RunCommand, events: RunEvent[]): RejectReason | null {
  switch (command.type) {
    case 'waveEnded':
      return waveEnded(state, command.coins, command.alive, events)
    case 'nextWave':
      return nextWave(state, events)
    case 'bossEnded':
      return bossEnded(state, command.coins, command.win, events)
    case 'abandon':
      return abandon(state, events)
    case 'buy':
      return buy(state, command.slot, events)
    case 'sell':
      return sell(state, command.uid, events)
    case 'reroll':
      return reroll(state, events)
    case 'place':
      return place(state, command.uid, command.x, command.y, command.rot, events)
    case 'unplace':
      return unplace(state, command.uid, events)
  }
}

function setPhase(state: RunState, phase: Phase, events: RunEvent[]): void {
  state.phase = phase
  events.push({ type: 'phaseChanged', phase })
}

function addCoins(state: RunState, delta: number, events: RunEvent[]): void {
  if (delta === 0) return
  state.coins += delta
  events.push({ type: 'coinsChanged', delta })
}

/** Battle reports raw coins; lucky pendants add their bonus here. */
function earn(state: RunState, raw: number, events: RunEvent[]): void {
  const total = raw + Math.floor(raw * coinBonusOf(state.bag))
  state.coinsEarned += total
  addCoins(state, total, events)
}

const isValidCoins = (coins: number): boolean => Number.isInteger(coins) && coins >= 0

/** Settlement data for a finished run (won or lost); null while the run is still going. */
export function summarizeRun(run: RunState): RunSummary | null {
  const { phase } = run
  if (phase.type !== 'won' && phase.type !== 'lost') return null
  return {
    stageId: run.stageId,
    won: phase.type === 'won',
    reached: phase.type === 'won' ? BOSS_REACHED : phase.reached,
    coinsEarned: run.coinsEarned,
    bestStar: run.bestStar,
  }
}

function waveEnded(state: RunState, coins: number, alive: boolean, events: RunEvent[]): RejectReason | null {
  if (state.phase.type !== 'wave') return 'wrongPhase'
  if (!isValidCoins(coins)) return 'invalidAmount'
  const index = state.phase.index
  if (!alive) {
    setPhase(state, { type: 'lost', reached: index }, events)
    return null
  }
  earn(state, coins, events)
  setPhase(state, { type: 'prep', index }, events)
  state.shop = { offers: [], rerolls: 0 }
  state.shop.offers = rollOffers(state)
  return null
}

function nextWave(state: RunState, events: RunEvent[]): RejectReason | null {
  if (state.phase.type !== 'prep') return 'wrongPhase'
  const index = state.phase.index
  setPhase(state, index < WAVE_COUNT ? { type: 'wave', index: index + 1 } : { type: 'boss' }, events)
  return null
}

function bossEnded(state: RunState, coins: number, win: boolean, events: RunEvent[]): RejectReason | null {
  if (state.phase.type !== 'boss') return 'wrongPhase'
  if (!isValidCoins(coins)) return 'invalidAmount'
  if (win) earn(state, coins, events)
  setPhase(state, win ? { type: 'won' } : { type: 'lost', reached: BOSS_REACHED }, events)
  return null
}

function abandon(state: RunState, events: RunEvent[]): RejectReason | null {
  const { phase } = state
  if (phase.type === 'won' || phase.type === 'lost') return 'wrongPhase'
  setPhase(state, { type: 'lost', reached: phase.type === 'boss' ? BOSS_REACHED : phase.index }, events)
  return null
}

function buy(state: RunState, slot: number, events: RunEvent[]): RejectReason | null {
  if (state.phase.type !== 'prep') return 'wrongPhase'
  const itemId = state.shop.offers[slot]
  if (!itemId) return 'emptySlot'
  const price = priceOf(state, itemId)
  if (state.coins < price) return 'notEnoughCoins'
  const free = state.staging.indexOf(null)
  if (free < 0) return 'stagingFull'
  addCoins(state, -price, events)
  const uid = `i${state.nextUid++}`
  state.staging[free] = { uid, itemId, star: 1, paid: price }
  if (itemId === 'bag-piece') state.bagPiecesBought += 1
  state.shop.offers[slot] = null
  events.push({ type: 'bought', uid, itemId })
  return null
}

type Located = { where: 'staging'; index: number; item: OwnedItem } | { where: 'bag'; item: PlacedItem }

function locate(state: RunState, uid: string): Located | null {
  const index = state.staging.findIndex((item) => item?.uid === uid)
  const staged = state.staging[index]
  if (staged) return { where: 'staging', index, item: staged }
  const placed = state.bag.items.find((item) => item.uid === uid)
  return placed ? { where: 'bag', item: placed } : null
}

function remove(state: RunState, found: Located): void {
  if (found.where === 'staging') state.staging[found.index] = null
  else state.bag.items = state.bag.items.filter((item) => item.uid !== found.item.uid)
}

function sell(state: RunState, uid: string, events: RunEvent[]): RejectReason | null {
  if (state.phase.type !== 'prep') return 'wrongPhase'
  const found = locate(state, uid)
  if (!found) return 'unknownItem'
  const refund = sellRefund(found.item)
  remove(state, found)
  addCoins(state, refund, events)
  events.push({ type: 'sold', uid, refund })
  return null
}

function reroll(state: RunState, events: RunEvent[]): RejectReason | null {
  if (state.phase.type !== 'prep') return 'wrongPhase'
  const cost = rerollCost(state)
  if (state.coins < cost) return 'notEnoughCoins'
  addCoins(state, -cost, events)
  state.shop.rerolls += 1
  state.shop.offers = rollOffers(state)
  events.push({ type: 'rerolled', cost })
  return null
}

function place(state: RunState, uid: string, x: number, y: number, rot: Rotation, events: RunEvent[]): RejectReason | null {
  if (state.phase.type !== 'prep') return 'wrongPhase'
  const found = locate(state, uid)
  if (!found) return 'unknownItem'
  const src = found.item

  if (src.itemId === 'bag-piece') {
    if (found.where !== 'staging') return 'bagPieceNotInStaging'
    const reason = checkBagPiecePlacement(state.bag, x, y, rot)
    if (reason) return reason
    const cells = footprint('bag-piece', x, y, rot)
    state.bag.cells.push(...cells.map((c) => cellKey(c.x, c.y)))
    remove(state, found)
    events.push({ type: 'bagExpanded', cells })
    return null
  }

  const target = itemAt(state.bag, x, y)
  if (
    target &&
    target.uid !== uid &&
    target.itemId === src.itemId &&
    target.star === src.star &&
    target.star < 3 &&
    ITEMS[src.itemId].kind !== 'bagPiece'
  ) {
    remove(state, found)
    target.star = (target.star + 1) as 2 | 3
    target.paid += src.paid
    // bestStar feeds the "무기 ★3" unlock, so only weapons count.
    if (ITEMS[target.itemId].kind === 'weapon' && target.star > state.bestStar) state.bestStar = target.star
    events.push({ type: 'merged', uid: target.uid, star: target.star })
    return null
  }

  const reason = checkItemPlacement(state.bag, src.itemId, x, y, rot, found.where === 'bag' ? uid : undefined)
  if (reason) return reason
  if (found.where === 'bag') {
    found.item.x = x
    found.item.y = y
    found.item.rot = rot
  } else {
    remove(state, found)
    state.bag.items.push({ ...src, x, y, rot })
  }
  events.push({ type: 'placed', uid })
  return null
}

function unplace(state: RunState, uid: string, events: RunEvent[]): RejectReason | null {
  if (state.phase.type !== 'prep') return 'wrongPhase'
  const found = locate(state, uid)
  if (!found || found.where !== 'bag') return 'unknownItem'
  const free = state.staging.indexOf(null)
  if (free < 0) return 'stagingFull'
  const { itemId, star, paid } = found.item
  remove(state, found)
  state.staging[free] = { uid, itemId, star, paid }
  events.push({ type: 'unplaced', uid })
  return null
}
