/**
 * Draw order on the endless field. Entities sort by world y (lower on screen = in front), so every fixed
 * layer sits far outside the y range a battle can reach (a few thousand px from the start at most).
 */
const BAND = 1_000_000

export const DEPTH = {
  floor: -3 * BAND,
  puddle: -2.5 * BAND,
  coin: -2 * BAND,
  projectile: 2 * BAND,
  weaponFx: 3 * BAND,
  text: 4 * BAND,
} as const

/** Depth for a player or enemy at world y, kept inside the entity band. */
export function entityDepth(y: number): number {
  return Math.max(-BAND + 1, Math.min(BAND - 1, y))
}
