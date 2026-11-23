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
export type ItemId = WeaponId | AccessoryId | 'bag-piece'
export type CharacterId = 'squire' | 'hunter'
export type StageId = 'forest' | 'crypt'
export type UpgradeKey = 'maxHp' | 'startCoins' | 'moveSpeed'
export type UnlockId = 'hunter' | 'crypt' | 'lightning-orb' | 'throwing-axe' | 'fire-charm' | 'lucky-pendant'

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

export interface RunState {
  version: 1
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
}

export type RunCommand =
  | { type: 'waveEnded'; coins: number; alive: boolean }
  | { type: 'nextWave' }
  | { type: 'bossEnded'; coins: number; win: boolean }
  /** Ends the run as lost from a wave, prep or boss phase (pause menu, or an app killed mid-wave). Pays nothing. */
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

export type RejectReason =
  | 'wrongPhase'
  | 'notEnoughCoins'
  | 'stagingFull'
  | 'emptySlot'
  | 'unknownItem'
  | 'outOfBag'
  | 'blocked'
  | 'notTouchingBag'
  | 'outOfBoard'
  | 'bagPieceNotInStaging'
  | 'maxLevel'
  | 'notEnoughStars'
  | 'invalidAmount'

export type RunEvent =
  | { type: 'phaseChanged'; phase: Phase }
  | { type: 'coinsChanged'; delta: number }
  | { type: 'bought'; uid: string; itemId: ItemId }
  | { type: 'sold'; uid: string; refund: number }
  | { type: 'rerolled'; cost: number }
  | { type: 'placed'; uid: string }
  | { type: 'merged'; uid: string; star: Star }
  | { type: 'bagExpanded'; cells: Cell[] }
  | { type: 'unplaced'; uid: string }
  | { type: 'rejected'; reason: RejectReason }

export interface MetaState {
  version: 1
  stars: number
  upgrades: Record<UpgradeKey, number>
  unlocked: UnlockId[]
  /** Best wave reached per stage: 1-5 waves, 6 = reached boss, 7 = cleared. */
  best: Record<StageId, number>
  tutorial: { firstPrep: boolean; firstAccessory: boolean }
}

export interface RunSummary {
  stageId: StageId
  won: boolean
  reached: number
  coinsEarned: number
  bestStar: Star
}

export type MetaCommand =
  | { type: 'runFinished'; summary: RunSummary }
  | { type: 'buyUpgrade'; key: UpgradeKey }
  | { type: 'tutorialSeen'; key: 'firstPrep' | 'firstAccessory' }

export type MetaEvent =
  | { type: 'starsChanged'; delta: number }
  | { type: 'unlocked'; id: UnlockId }
  | { type: 'upgraded'; key: UpgradeKey; level: number }
  | { type: 'rejected'; reason: RejectReason }

export interface Result<S, E> {
  state: S
  events: E[]
}
