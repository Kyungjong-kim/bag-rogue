import { bagConnected, bagOrigin, checkBagPiecePlacement, checkItemPlacement, createBag, fitsInBag, footprint, isInBag, itemAt, itemCells, cellKey } from './bag/grid'
import { coinBonusOf } from './bag/loadout'
import { BOSS_REACHED, STAGING_SLOTS, STAGING_SLOTS_MAX, WAVE_COUNT } from './constants'
import { CHARACTERS } from './data/characters'
import { ITEMS, WEAPONS, isBagPiece } from './data/items'
import { BASE_START_COINS, LOCKED_ITEMS, runModsFor } from './data/meta'
import { priceOf, rerollCost, rollOffers, sellRefund } from './shop'
import type {
  AttachedPiece,
  Cell,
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
  WeaponId,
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

export interface RunOptions {
  seed: number
  characterId: CharacterId
  stageId: StageId
  meta: MetaState
  /** With the "추가 시작 무기" perk: an unlocked weapon to start with as well. */
  startWeapon?: WeaponId | null
}

export function createRun(options: RunOptions): RunState {
  const { meta } = options
  const character = CHARACTERS[options.characterId]
  const origin = bagOrigin(character.bag.w, character.bag.h)
  const bag = createBag(character.bag.w, character.bag.h, origin.x, origin.y)
  // "시작 가방 +2칸": two cells right of the top two rows.
  if (meta.perks.includes('bagCells')) bag.cells.push(cellKey(origin.x + character.bag.w, origin.y), cellKey(origin.x + character.bag.w, origin.y + 1))
  let nextUid = 1
  for (const start of character.start) {
    const def = ITEMS[start.itemId]
    const price = def.kind === 'bagPiece' ? def.basePrice : def.price
    // Start positions are relative to the bag's top-left.
    bag.items.push({ uid: `i${nextUid++}`, itemId: start.itemId, star: 1, paid: price, x: origin.x + start.x, y: origin.y + start.y, rot: start.rot })
  }
  const staging = Array<OwnedItem | null>(meta.perks.includes('stagingSlot') ? STAGING_SLOTS_MAX : STAGING_SLOTS).fill(null)
  const extra = meta.perks.includes('startWeapon') ? options.startWeapon : null
  const pool = availableItems(meta.unlocked)
  if (extra && pool.includes(extra)) {
    const owned: OwnedItem = { uid: `i${nextUid++}`, itemId: extra, star: 1, paid: WEAPONS[extra].price }
    const spot = firstFit(bag, extra)
    if (spot) bag.items.push({ ...owned, ...spot })
    else staging[0] = owned
  }
  const coins = BASE_START_COINS + (meta.perks.includes('startCoins') ? 10 : 0)
  const startItems = [...bag.items, ...staging.filter((x): x is OwnedItem => x !== null)]
  const startValue = coins + startItems.reduce((sum, item) => sum + item.paid, 0)
  return {
    version: 5,
    seed: options.seed >>> 0,
    characterId: options.characterId,
    stageId: options.stageId,
    pool,
    phase: { type: 'wave', index: 1 },
    coins,
    bag,
    staging,
    shop: { offers: [], rerolls: 0 },
    bagPiecesBought: 0,
    nextUid,
    coinsEarned: 0,
    bestStar: 1,
    mods: runModsFor(meta),
    startValue,
    pieces: [],
  }
}

/** First spot (row by row, upright then turned) where the item fits in the bag, or null. */
function firstFit(bag: RunState['bag'], itemId: ItemId): { x: number; y: number; rot: Rotation } | null {
  for (const rot of [0, 1] as Rotation[]) {
    for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) if (fitsInBag(bag, itemId, x, y, rot) && !checkItemPlacement(bag, itemId, x, y, rot)) return { x, y, rot }
  }
  return null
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
      return waveEnded(state, command.coins, command.alive, command.lastStandUsed === true, events)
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
    case 'combine':
      return combine(state, command.uid, command.targetUid, events)
    case 'unplace':
      return unplace(state, command.uid, events)
    case 'swap':
      return swap(state, command.uid, command.targetUid, command.rot, events)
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
  const total = raw + Math.floor(raw * coinBonusOf(state.bag, state.mods.accessoryPct))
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
    gold: settleGold(run, phase.type === 'won'),
  }
}

/**
 * Gold for a finished run: coins left + the price paid for kept items — all of it on a clear, the sell rate on a
 * loss (so selling first never beats losing) — minus what the run started with, never below 0. Bag pieces don't count.
 */
export function settleGold(run: RunState, won: boolean): number {
  const owned = [...run.bag.items, ...run.staging.filter((s): s is OwnedItem => s !== null)].filter((i) => !isBagPiece(i.itemId))
  const value = owned.reduce((sum, item) => sum + item.paid, 0)
  const kept = won ? value : Math.floor(value * run.mods.sellRate)
  return Math.max(0, run.coins + kept - run.startValue)
}

function waveEnded(state: RunState, coins: number, alive: boolean, lastStandUsed: boolean, events: RunEvent[]): RejectReason | null {
  if (state.phase.type !== 'wave') return 'wrongPhase'
  if (!isValidCoins(coins)) return 'invalidAmount'
  if (lastStandUsed) state.mods.lastStand = false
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
  if (state.bag.items.some((item) => !isInBag(state.bag, item))) return 'itemsOutsideBag'
  const index = state.phase.index
  // the pieces attached in this prep are fixed from now on
  state.pieces = []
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
  if (isBagPiece(itemId)) state.bagPiecesBought += 1
  state.shop.offers[slot] = null
  events.push({ type: 'bought', uid, itemId })
  return null
}

type Located = { where: 'staging'; index: number; item: OwnedItem } | { where: 'bag'; item: PlacedItem }

/** Same item, same star below 3, not a bag piece, and not itself. */
function canMerge(src: OwnedItem, target: OwnedItem): boolean {
  return target.uid !== src.uid && target.itemId === src.itemId && target.star === src.star && target.star < 3 && ITEMS[src.itemId].kind !== 'bagPiece'
}

/** The dragged item disappears; the target goes up one star and keeps the combined price. */
function mergeInto(state: RunState, found: Located, target: OwnedItem, events: RunEvent[]): void {
  remove(state, found)
  target.star = (target.star + 1) as 2 | 3
  target.paid += found.item.paid
  // bestStar feeds the "무기 ★3" unlock, so only weapons count.
  if (ITEMS[target.itemId].kind === 'weapon' && target.star > state.bestStar) state.bestStar = target.star
  events.push({ type: 'merged', uid: target.uid, star: target.star })
}

function combine(state: RunState, uid: string, targetUid: string, events: RunEvent[]): RejectReason | null {
  if (state.phase.type !== 'prep') return 'wrongPhase'
  const found = locate(state, uid)
  const target = locate(state, targetUid)
  if (!found || !target) return 'unknownItem'
  if (!canMerge(found.item, target.item)) return 'cannotCombine'
  mergeInto(state, found, target.item, events)
  return null
}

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
  const piece = attachedPiece(state, uid)
  if (piece) {
    const lifted = liftPiece(state, piece)
    if (lifted) return lifted
    state.pieces = state.pieces.filter((p) => p.uid !== uid)
    const refund = sellRefund({ ...piece, star: 1 }, state.mods.sellRate)
    addCoins(state, refund, events)
    events.push({ type: 'sold', uid, refund })
    return null
  }
  const found = locate(state, uid)
  if (!found) return 'unknownItem'
  const refund = sellRefund(found.item, state.mods.sellRate)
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

/**
 * Takes an attached piece's cells back out of the bag: only while no item sits on any of them and the rest of the bag
 * stays in one piece (a piece attached to it would be left floating). The record stays; the caller decides what follows.
 */
function liftPiece(state: RunState, piece: AttachedPiece): RejectReason | null {
  const cells = footprint(piece.itemId, piece.x, piece.y, piece.rot)
  if (cells.some((c) => itemAt(state.bag, c.x, c.y))) return 'pieceHoldsItems'
  const gone = new Set(cells.map((c) => cellKey(c.x, c.y)))
  const rest = state.bag.cells.filter((k) => !gone.has(k))
  if (!bagConnected(rest)) return 'bagWouldSplit'
  state.bag.cells = rest
  return null
}

const attachedPiece = (state: RunState, uid: string): AttachedPiece | undefined => state.pieces.find((p) => p.uid === uid)

/** Moves (or turns) a piece attached in this prep: lift it, then the same rule as attaching it from staging. */
function movePiece(state: RunState, piece: AttachedPiece, x: number, y: number, rot: Rotation, events: RunEvent[]): RejectReason | null {
  const lifted = liftPiece(state, piece)
  if (lifted) return lifted
  const reason = checkBagPiecePlacement(state.bag, x, y, rot, piece.itemId)
  if (reason) return reason
  const cells = footprint(piece.itemId, x, y, rot)
  state.bag.cells.push(...cells.map((c) => cellKey(c.x, c.y)))
  Object.assign(piece, { x, y, rot })
  events.push({ type: 'bagExpanded', cells })
  return null
}

function place(state: RunState, uid: string, x: number, y: number, rot: Rotation, events: RunEvent[]): RejectReason | null {
  if (state.phase.type !== 'prep') return 'wrongPhase'
  const piece = attachedPiece(state, uid)
  if (piece) return movePiece(state, piece, x, y, rot, events)
  const found = locate(state, uid)
  if (!found) return 'unknownItem'
  const src = found.item

  if (isBagPiece(src.itemId)) {
    if (found.where !== 'staging') return 'bagPieceNotInStaging'
    const reason = checkBagPiecePlacement(state.bag, x, y, rot, src.itemId)
    if (reason) return reason
    const cells = footprint(src.itemId, x, y, rot)
    state.bag.cells.push(...cells.map((c) => cellKey(c.x, c.y)))
    remove(state, found)
    // it stays movable until the next wave starts
    state.pieces.push({ uid: src.uid, itemId: src.itemId, paid: src.paid, x, y, rot })
    events.push({ type: 'bagExpanded', cells })
    return null
  }

  const target = itemAt(state.bag, x, y)
  if (target && canMerge(src, target)) {
    mergeInto(state, found, target, events)
    return null
  }
  // Dropped onto another item with the same footprint: trade places.
  if (target && target.uid !== uid && swapInto(state, found, { where: 'bag', item: target }, rot, events)) return null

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

function swap(state: RunState, uid: string, targetUid: string, rot: Rotation, events: RunEvent[]): RejectReason | null {
  if (state.phase.type !== 'prep') return 'wrongPhase'
  const found = locate(state, uid)
  const target = locate(state, targetUid)
  if (!found || !target) return 'unknownItem'
  return swapInto(state, found, target, rot, events) ? null : 'cannotSwap'
}

const ROTATIONS: readonly Rotation[] = [0, 1, 2, 3]

/** A rotation that lays `itemId` exactly over `cells` (anchored at their item's x, y), `prefer` first. */
function rotationOnto(itemId: ItemId, onto: PlacedItem, prefer: Rotation): Rotation | null {
  const key = (cells: Cell[]): string => cells.map((c) => cellKey(c.x, c.y)).join('|')
  const want = key(itemCells(onto))
  const order = [prefer, ...ROTATIONS.filter((r) => r !== prefer)]
  return order.find((r) => key(footprint(itemId, onto.x, onto.y, r)) === want) ?? null
}

/**
 * Trades the places of two items whose footprints match (not bag pieces, not identical copies,
 * not two staged items). Returns false and changes nothing when the swap is not allowed.
 */
function swapInto(state: RunState, found: Located, target: Located, prefer: Rotation, events: RunEvent[]): boolean {
  const src = found.item
  const dst = target.item
  if (src.uid === dst.uid || isBagPiece(src.itemId) || isBagPiece(dst.itemId)) return false
  // Identical copies (e.g. two ★3 daggers) would trade places for nothing.
  if (src.itemId === dst.itemId && src.star === dst.star) return false
  if (found.where === 'staging' && target.where === 'staging') return false
  const owned = ({ uid, itemId, star, paid }: OwnedItem): OwnedItem => ({ uid, itemId, star, paid })
  const replace = (old: PlacedItem, next: PlacedItem): void => {
    state.bag.items = state.bag.items.map((i) => (i.uid === old.uid ? next : i))
  }

  if (found.where === 'bag' && target.where === 'bag') {
    const srcRot = rotationOnto(src.itemId, target.item, prefer)
    const dstRot = rotationOnto(dst.itemId, found.item, target.item.rot)
    if (srcRot === null || dstRot === null) return false
    const a = found.item
    const b = target.item
    replace(a, { ...owned(a), x: b.x, y: b.y, rot: srcRot })
    replace(b, { ...owned(b), x: a.x, y: a.y, rot: dstRot })
  } else if (found.where === 'staging' && target.where === 'bag') {
    const rot = rotationOnto(src.itemId, target.item, prefer)
    if (rot === null) return false
    replace(target.item, { ...owned(src), x: target.item.x, y: target.item.y, rot })
    state.staging[found.index] = owned(dst)
  } else if (found.where === 'bag' && target.where === 'staging') {
    const rot = rotationOnto(dst.itemId, found.item, prefer)
    if (rot === null) return false
    replace(found.item, { ...owned(dst), x: found.item.x, y: found.item.y, rot })
    state.staging[target.index] = owned(src)
  }
  events.push({ type: 'swapped', uid: src.uid, targetUid: dst.uid })
  return true
}

function unplace(state: RunState, uid: string, events: RunEvent[]): RejectReason | null {
  if (state.phase.type !== 'prep') return 'wrongPhase'
  const piece = attachedPiece(state, uid)
  if (piece) {
    const free = state.staging.indexOf(null)
    if (free < 0) return 'stagingFull'
    const lifted = liftPiece(state, piece)
    if (lifted) return lifted
    state.pieces = state.pieces.filter((p) => p.uid !== uid)
    state.staging[free] = { uid, itemId: piece.itemId, star: 1, paid: piece.paid }
    events.push({ type: 'unplaced', uid })
    return null
  }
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
