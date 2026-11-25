import { STAGES } from '../../core/data/stages'
import type { StageId } from '../../core/types'
import { SPRITES_FOREST } from './custom/forest'
import { SPRITES_SWAMP } from './custom/swamp'
import { SPRITES_0X72 } from './gen/0x72'
import { SPRITES_FX } from './gen/fx'
import { SPRITES_ITEMS } from './gen/items'
import type { Sprite } from './grid'
import { recolorSprite } from './recolor'

/** Every sprite in the game by texture key. Keys must not collide across sets. */
export const SPRITES: Readonly<Record<string, Sprite>> = { ...SPRITES_0X72, ...SPRITES_ITEMS, ...SPRITES_FX, ...SPRITES_SWAMP, ...SPRITES_FOREST }

/** Floor tile texture for a stage: the original tile, or its recolor for a themed stage. */
export function floorKey(n: number, stageId: StageId): string {
  return STAGES[stageId].theme.floor ? `floor_${n}@${stageId}` : `floor_${n}`
}

/** Recolored floor tiles of every themed stage. */
export function themeSprites(): Record<string, Sprite> {
  const out: Record<string, Sprite> = {}
  for (const stage of Object.values(STAGES)) {
    const tint = stage.theme.floor
    if (!tint) continue
    for (let n = 1; n <= 8; n++) {
      const base = SPRITES[`floor_${n}`]
      if (base) out[`floor_${n}@${stage.id}`] = recolorSprite(base, tint)
    }
  }
  return out
}
