import { PLAYER_FOOT_OFFSET } from '../../battle/constants'

/**
 * Placement of the original 2-head cast (`gen/originals.ts`, manual 10 §11). Every frame is the motion kit's 30×28
 * canvas: the torso and legs stand on columns 9–15 (centre 12.5) and the feet on row 24, in every frame and motion
 * (the hit frame leans the body 1 px back, the run bobs the body above the hips).
 */
export const ORIGINAL_FRAME = { width: 30, height: 28, ground: 24, bodyX: 12.5 } as const

/** Feet edge below the sprite position where the 0x72 art had it: the 16×28 hero (origin 0.5) and a 16×16 mob. */
export const ORIGINAL_FEET = { hero: PLAYER_FOOT_OFFSET, mob: 8 } as const

/**
 * Origin of an original sprite: the body centre over the sprite position and the feet `feet` px below it, so feet,
 * collision circle, ground hazards and HP bar stay where they were with the 0x72 art. Phaser flips a sprite about its
 * origin, so facing left keeps the body in place.
 */
export function originalOrigin(feet: number): readonly [number, number] {
  return [ORIGINAL_FRAME.bodyX / ORIGINAL_FRAME.width, (ORIGINAL_FRAME.ground + 1 - feet) / ORIGINAL_FRAME.height]
}

/** The hit frame shows this long after a hit (the kit's 300 ms), over the red flash. */
export const ORIGINAL_HIT_TIME = 0.3

/** Death dust (`fx_dust_poof`, same canvas): its pivot is the ground under the body, played at the feet. */
export const DUST_POOF_ORIGIN: readonly [number, number] = [ORIGINAL_FRAME.bodyX / ORIGINAL_FRAME.width, (ORIGINAL_FRAME.ground + 1) / ORIGINAL_FRAME.height]

/** World y of the feet edge of a sprite drawn on the kit canvas (any origin and scale). */
export function feetY(y: number, originY: number, displayHeight: number): number {
  return y + ((ORIGINAL_FRAME.ground + 1) / ORIGINAL_FRAME.height - originY) * displayHeight
}
