import { SPRITES_BOG } from './custom/bog'
import { SPRITES_CAMP } from './custom/camp'
import { SPRITES_DUNGEON } from './custom/dungeon'
import { SPRITES_DUNGEON_UNITS } from './custom/dungeonUnits'
import { SPRITES_FOREST } from './custom/forest'
import { SPRITES_FORTRESS } from './custom/fortress'
import { SPRITES_FORTRESS_FX } from './custom/fortressFx'
import { SPRITES_FORTRESS_UNITS } from './custom/fortressUnits'
import { SPRITES_HELL } from './custom/hell'
import { SPRITES_HELL_UNITS } from './custom/hellUnits'
import { SPRITES_ORC_CHIEF } from './custom/orcChief'
import { SPRITES_SWAMP } from './custom/swamp'
import { SPRITES_TOWER_DAMAGE } from './custom/towerDamage'
import { SPRITES_STRUCTURE_DAMAGE } from './custom/structureDamage'
import { SPRITES_0X72 } from './gen/0x72'
import { SPRITES_FX } from './gen/fx'
import { SPRITES_ITEMS } from './gen/items'
import { SPRITES_ORIGINALS } from './gen/originals'
import type { Sprite } from './grid'

/** Every sprite in the game by texture key. Keys must not collide across sets. */
export const SPRITES: Readonly<Record<string, Sprite>> = {
  ...SPRITES_0X72, ...SPRITES_ITEMS, ...SPRITES_FX, ...SPRITES_SWAMP, ...SPRITES_FOREST, ...SPRITES_BOG, ...SPRITES_CAMP, ...SPRITES_ORC_CHIEF,
  ...SPRITES_FORTRESS, ...SPRITES_FORTRESS_UNITS, ...SPRITES_FORTRESS_FX, ...SPRITES_DUNGEON, ...SPRITES_DUNGEON_UNITS,
  ...SPRITES_HELL, ...SPRITES_HELL_UNITS, ...SPRITES_ORIGINALS, ...SPRITES_TOWER_DAMAGE, ...SPRITES_STRUCTURE_DAMAGE,
}
