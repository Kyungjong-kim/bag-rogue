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

/** Origin of one frame on its own canvas (`steps` in gen/originals.ts), as `originalOrigin`: feet `feet` px below. */
export function stepOrigin(step: { size: readonly [number, number]; pivot: readonly [number, number] }, feet: number): readonly [number, number] {
  return [(step.pivot[0] + 0.5) / step.size[0], (step.pivot[1] + 1 - feet) / step.size[1]]
}

/**
 * The hero's animation at `now` (scene ms, running through hit-stop): the hit frame from the hurt until `hitUntil`,
 * then run or idle.
 */
export function heroAnim(now: number, hitUntil: number, moving: boolean, anims: { idle: string; run: string; hit?: string }): string {
  if (anims.hit && now < hitUntil) return anims.hit
  return moving ? anims.run : anims.idle
}

/** Scene ms until which the hit frame shows after a hurt at `now` (the manifest's hold; 0 without a hit frame). */
export function hitUntil(now: number, hit: string | undefined): number {
  return hit ? now + (ORIGINAL_ANIMS[hit]?.ms ?? 0) : 0
}
