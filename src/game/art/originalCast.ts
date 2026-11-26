import { PLAYER_FOOT_OFFSET } from '../../battle/constants'
import { ORIGINAL_ANIMS } from './gen/originals'

/** Feet edge below the sprite position where the 0x72 art had it: the 16×28 hero (origin 0.5) and a 16×16 mob. */
export const ORIGINAL_FEET = { hero: PLAYER_FOOT_OFFSET, mob: 8 } as const

/**
 * Origin of an original animation's sprite (manifest pivot = feet-centre pixel on the ground row): the feet centre
 * under the position and the feet edge `feet` px below it, where the 0x72 art had them. Phaser flips about the origin.
 */
export function originalOrigin(anim: string, feet: number): readonly [number, number] {
  const art = ORIGINAL_ANIMS[anim]
  if (!art) throw new Error(`no original animation ${anim}`)
  const [w, h] = art.size
  return [(art.pivot[0] + 0.5) / w, (art.pivot[1] + 1 - feet) / h]
}

/** The shared death dust (manual 12 §5): played with its pivot on the feet of the figure that vanished. */
export const DUST_POOF = 'fx_dust_poof'
export const DUST_POOF_ORIGIN = originalOrigin(DUST_POOF, 0)
