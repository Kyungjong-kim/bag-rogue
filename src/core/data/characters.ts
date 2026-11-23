import type { CharacterId, ItemId, Rotation, UnlockId } from '../types'

export interface CharacterDef {
  id: CharacterId
  name: string
  bag: { w: number; h: number }
  start: { itemId: ItemId; x: number; y: number; rot: Rotation }[]
  maxHp: number
  /** Percent of BASE_MOVE_SPEED. */
  speedPct: number
  unlock: UnlockId | null
}

export const CHARACTERS: Readonly<Record<CharacterId, CharacterDef>> = {
  squire: { id: 'squire', name: '견습 기사', bag: { w: 4, h: 3 }, start: [{ itemId: 'longsword', x: 0, y: 0, rot: 0 }], maxHp: 100, speedPct: 100, unlock: null },
  hunter: {
    id: 'hunter',
    name: '사냥꾼',
    bag: { w: 3, h: 4 },
    start: [
      { itemId: 'bow', x: 0, y: 0, rot: 0 },
      { itemId: 'feather', x: 1, y: 0, rot: 0 },
    ],
    maxHp: 80,
    speedPct: 110,
    unlock: 'hunter',
  },
}
