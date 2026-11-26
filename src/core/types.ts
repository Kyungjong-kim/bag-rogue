export type Rotation = 0 | 1 | 2 | 3
export type Star = 1 | 2 | 3

export type WeaponId =
  | 'dagger'
  | 'longsword'
  | 'bow'
  | 'spear'
  | 'throwing-axe'
  | 'great-hammer'
  | 'fire-staff'
  | 'lightning-orb'
export type AccessoryId =
  | 'whetstone'
  | 'feather'
  | 'fire-charm'
  | 'leather-armor'
  | 'life-ring'
  | 'herb'
  | 'pull-necklace'
  | 'lucky-pendant'
/** Bag pieces: 2-cell bar (the original), single cell, L of 3 (turn it for ㄱ/ㄴ), 4-cell bar (a centred bag has one free row/column around it). */
export type BagPieceId = 'bag-piece' | 'bag-piece-1' | 'bag-piece-l' | 'bag-piece-4'
export type ItemId = WeaponId | AccessoryId | BagPieceId
export type CharacterId = 'squire' | 'hunter'
/** Theme id (the seven themes, in unlock order: see `STAGE_ORDER`). Only some have content (`STAGES`). */
export type StageId = 'forest' | 'swamp' | 'camp' | 'fortress' | 'dungeon' | 'hell' | 'abyss'
export type PerkId =
  | 'startWeapon'
  | 'stagingSlot'
  | 'startCoins'
  | 'bagCells'
  | 'freeReroll'
  | 'bossDamage'
  | 'lastStand'
  | 'accessoryBoost'
  | 'sellRate'

/** Meta progress applied to one run, fixed at run start (growth level stats and breakthrough perks). */
export interface RunMods {
  damagePct: number
  attackSpeedPct: number
  maxHp: number
  armor: number
  /** Extra % on every accessory effect. */
  accessoryPct: number
  bossDamagePct: number
  /** The first reroll of each prep is free. */
  freeReroll: boolean
  /** Fraction of the paid price returned when selling. */
  sellRate: number
  /** "한 번 버티기" still available this run. */
  lastStand: boolean
}
/** Character and item unlocks (stage unlocks are computed in `core/unlocks.ts`). */
export type UnlockId = 'hunter' | 'lightning-orb' | 'throwing-axe' | 'fire-charm' | 'lucky-pendant'

export interface Cell {
  x: number
  y: number
}

/** An item the player owns, in the staging area or in the bag. */
export interface OwnedItem {
  uid: string
  itemId: ItemId
  star: Star
  /** Total coins spent on this item, including merged copies. Sell refund is half of this. */
  paid: number
}

export interface PlacedItem extends OwnedItem {
  x: number
  y: number
  rot: Rotation
}

export interface BagState {
  /** Unlocked bag cells as "x,y" keys inside the 6x5 board. */
  cells: string[]
  items: PlacedItem[]
}

export interface ShopState {
  /** null = already bought this prep. */
  offers: (ItemId | null)[]
  rerolls: number
}

export type Phase =
  | { type: 'wave'; index: number }
  | { type: 'prep'; index: number }
  | { type: 'boss' }
  | { type: 'won' }
  | { type: 'lost'; reached: number }

/** A bag piece attached during the current prep: it can still be turned, moved or taken back until the next wave starts. */
export interface AttachedPiece {
  uid: string
  itemId: BagPieceId
  paid: number
  x: number
  y: number
  rot: Rotation
}

export interface RunState {
  version: 5
  seed: number
  characterId: CharacterId
  stageId: StageId
  /** Items that can appear in the shop this run (decided by meta unlocks at run start). */
  pool: ItemId[]
  phase: Phase
  coins: number
  bag: BagState
  staging: (OwnedItem | null)[]
  shop: ShopState
  bagPiecesBought: number
  nextUid: number
  coinsEarned: number
  bestStar: Star
  mods: RunMods
  /** Start coins + the price of the starting items: subtracted at settlement so only what the run gained pays gold. */
  startValue: number
  /** Bag pieces attached in this prep (their cells are in `bag.cells`); fixed (emptied) when the next wave starts. */
  pieces: AttachedPiece[]
}

export type RunCommand =
  /** `lastStandUsed`: the battle spent the run's one "한 번 버티기". */
  | { type: 'waveEnded'; coins: number; alive: boolean; lastStandUsed?: boolean }
  | { type: 'nextWave' }
  | { type: 'bossEnded'; coins: number; win: boolean }
  /** Ends the run as lost from a wave, prep or boss phase (pause menu, or an app killed mid-wave). Pays no coins for the round (gold is still settled). */
  | { type: 'abandon' }
  | { type: 'buy'; slot: number }
  | { type: 'sell'; uid: string }
  | { type: 'reroll' }
  /**
   * Moves an item (staging or bag) onto the bag. For normal placement `(x, y)` is the item's
   * top-left anchor cell. When dropped on an equal weapon, `(x, y)` is the target cell that
   * triggers the merge.
   */
  | { type: 'place'; uid: string; x: number; y: number; rot: Rotation }
  | { type: 'unplace'; uid: string }
  /** Merges `uid` into `targetUid` (equal item and star) wherever either sits — staging or bag. */
  | { type: 'combine'; uid: string; targetUid: string }
  /**
   * Swaps two items with the same footprint, at least one of them on the board: each takes the
   * other's spot (bag cells or staging slot). `rot` is the dragged item's preferred rotation.
   */
  | { type: 'swap'; uid: string; targetUid: string; rot: Rotation }

export type RejectReason =
  | 'wrongPhase'
  | 'notEnoughCoins'
  | 'stagingFull'
  | 'emptySlot'
  | 'unknownItem'
  | 'itemsOutsideBag'
  | 'blocked'
  | 'notTouchingBag'
  | 'outOfBoard'
  | 'bagPieceNotInStaging'
  | 'cannotCombine'
  | 'cannotSwap'
  | 'maxLevel'
  | 'notEnoughStars'
  | 'invalidAmount'
  | 'notEnoughGold'
  | 'levelCapped'
  | 'levelTooLow'
  | 'alreadyOwned'
  | 'pieceHoldsItems'
  | 'bagWouldSplit'

export type RunEvent =
  | { type: 'phaseChanged'; phase: Phase }
  | { type: 'coinsChanged'; delta: number }
  | { type: 'bought'; uid: string; itemId: ItemId }
  | { type: 'sold'; uid: string; refund: number }
  | { type: 'rerolled'; cost: number }
  | { type: 'placed'; uid: string }
  | { type: 'merged'; uid: string; star: Star }
  | { type: 'swapped'; uid: string; targetUid: string }
  | { type: 'bagExpanded'; cells: Cell[] }
  | { type: 'unplaced'; uid: string }
  | { type: 'rejected'; reason: RejectReason }

export interface MetaState {
  version: 5
  stars: number
  gold: number
  /** Growth level 0..GROWTH_MAX, bought with gold. */
  level: number
  /** Breakthrough perks bought with stars. */
  perks: PerkId[]
  unlocked: UnlockId[]
  /** Best wave reached per stage: 1-5 waves, 6 = reached boss, 7 = cleared. Missing = never played. */
  best: Partial<Record<StageId, number>>
  /** Every stage ever unlocked, in `STAGE_ORDER` order; persisted so nothing re-locks when the theme order changes. */
  stages: StageId[]
  tutorial: { firstPrep: boolean; firstAccessory: boolean }
}

export interface RunSummary {
  stageId: StageId
  won: boolean
  reached: number
  coinsEarned: number
  bestStar: Star
  /** Gold settled at the end: coins left + item value (full on a clear, half on a loss). */
  gold: number
}

export type MetaCommand =
  | { type: 'runFinished'; summary: RunSummary }
  | { type: 'levelUp' }
  | { type: 'buyPerk'; id: PerkId }
  | { type: 'tutorialSeen'; key: 'firstPrep' | 'firstAccessory' }

export type MetaEvent =
  | { type: 'starsChanged'; delta: number }
  | { type: 'unlocked'; id: UnlockId }
  | { type: 'stageUnlocked'; id: StageId }
  | { type: 'goldChanged'; delta: number }
  | { type: 'leveledUp'; level: number }
  | { type: 'perkBought'; id: PerkId }
  | { type: 'rejected'; reason: RejectReason }

export interface Result<S, E> {
  state: S
  events: E[]
}
