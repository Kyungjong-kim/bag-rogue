import { SPRITES_SWAMP } from './custom/swamp'
import { SPRITES_0X72 } from './gen/0x72'
import { SPRITES_ITEMS } from './gen/items'
import type { Sprite } from './grid'

/** Every sprite in the game by texture key. Keys must not collide across sets. */
export const SPRITES: Readonly<Record<string, Sprite>> = { ...SPRITES_0X72, ...SPRITES_ITEMS, ...SPRITES_SWAMP }
