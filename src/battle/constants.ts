/** Battle tuning that the core balance model does not cover. Engine-free. */
/** Seconds of invulnerability after the player takes contact damage. */
export const PLAYER_IFRAMES = 0.5
/** Player and enemy bodies are circles; contact happens when centers are closer than the sum. */
export const PLAYER_RADIUS = 6
/**
 * The player's feet are half a 0x72 hero frame (16×28, origin 0.5, feet on the bottom row) below its position; the
 * original knight's origin keeps them there (`originalOrigin` in `game/art/originalCast.ts`). Ground hazards test this point.
 */
export const PLAYER_SPRITE_HEIGHT = 28
export const PLAYER_FOOT_OFFSET = PLAYER_SPRITE_HEIGHT / 2
export const ENEMY_RADIUS = 6
/** Enemies keep at least this distance from each other (soft push). */
export const ENEMY_SEPARATION = 10
/** Enemies spawn this far outside the camera view, inside the arena. */
export const SPAWN_MARGIN = 24
export const COIN_PICKUP_RADIUS = 8
export const COIN_MAGNET_SPEED = 260
export const ENEMY_BULLET_SPEED = 110
export const ENEMY_BULLET_DAMAGE_SCALE = 1
export const NECROMANCER_FIRE_EVERY = 2.5
export const NECROMANCER_KEEP_DISTANCE = 90
/** Orc archer: a locked red aim line shows this long before each shot (fortress spec §2). */
export const ARCHER_AIM_TIME = 0.4
/** Hit cooldown per enemy for each spinning hammer: about once per turn (it spins 10 rad/s), 2 hits per spin. */
export const SPIN_HIT_COOLDOWN = 0.6
/** Extra enemies an arrow flies through after its first hit. */
export const ARROW_PIERCE = 1
export const SPIN_DURATION = 1.2
export const CHAIN_HOP_RANGE = 70
export const EXPLOSION_RADIUS = 30
export const ARC_HALF_ANGLE = Math.PI / 3
export const SPEAR_HALF_WIDTH = 8
export const PROJECTILE_SPEED = 240
export const BOOMERANG_SPEED = 200
/** Giant slime splits into this many slimes at each HP threshold. */
export const SLIME_SPLIT_COUNT = 4
export const SLIME_SPLIT_THRESHOLDS: readonly number[] = [0.5, 0.25]
export const BOSS_DAMAGE_SCALE = 1
/** World pixels are drawn at 2x so 16 px sprites read well on a phone; the view shows 180×320 world px. */
export const CAMERA_ZOOM = 2
/** Boss rounds open with a warning; the boss appears this long after the start and its clock starts then. */
export const BOSS_INTRO_SECONDS = 2
/** The boss walks in from this far above the top edge of the view. */
export const BOSS_ENTRY_MARGIN = 40
