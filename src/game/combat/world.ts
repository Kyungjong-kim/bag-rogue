import Phaser from 'phaser'
import { ARCHER_AIM_TIME, COIN_MAGNET_SPEED, COIN_PICKUP_RADIUS, ENEMY_BULLET_SPEED, ENEMY_RADIUS, ENEMY_SEPARATION, EXPLOSION_RADIUS, NECROMANCER_FIRE_EVERY, NECROMANCER_KEEP_DISTANCE, PLAYER_RADIUS, SLIME_SPLIT_COUNT, SPAWN_MARGIN, SLIME_SPLIT_THRESHOLDS, SPIN_HIT_COOLDOWN, ARROW_PIERCE } from '../../battle/constants'
import { coinDrop, crossedThresholds, enemyStats, roundHpMult, type EnemyStats, type Round } from '../../battle/enemies'
import { spinLayout } from '../../battle/spin'
import { TONGUE_BODY_BLOCKS, TONGUE_TIP, mouthPoint, tongueCells } from './tongue'
import { isFarFromView, pointOutside, sideAhead, type Side, type ViewRect } from '../../battle/field'
import { chainTargets, dist2, footPoint, inCone, inLine, nearestIndex, withinRadius, type Point } from '../../battle/geometry'
import { blockedBy, pushOut, type Obstacle } from '../../battle/obstacles'
import { aimLane, engageHold, flightLane, stayOutHold, type DangerLane, type DangerZone, type Kite, type Mob } from '../../battle/autopilot'
import { CLEAVE_DAMAGE, CLEAVE_RADIUS, cleaveArea, cleaveHits, CROUCH_SCALE, JUMP_HEIGHT, jumpPose, slamLockTime, BOSS_ATTACKS, TONGUE_DAMAGE, TONGUE_HALF_WIDTH, TONGUE_LENGTH, TONGUE_PULL_TIME, pullTarget, shouldPull, tongueHits, BOSS_CHARGE_SPEED, BOSS_TIMING, startSpiral, stepSpiral, type SpiralState, BOSS_ENRAGED_SPEED, BOSS_SLAM_DAMAGE, BOSS_SLAM_RADIUS, bulletAngles, createBossAi, slamHits, slamTracking, stepBossAi, type BossAiState, type BossAttack, bossPose, isCharging, telegraphTime, WARCRY_HASTE_TIME, WARCRY_RADIUS, WARCRY_SUMMONS } from '../../battle/bossAi'
import { NO_HASTE, hasteMult, type Haste, type StructureKind } from '../../battle/camp'
import { CURSE_FILM_ALPHA } from '../../battle/dungeonGimmicks'
import { STRUCTURE_FLASH, STRUCTURE_SHAKE, collapseOriginX, hintBrackets, inView, structureBar, structureBarShown, structureDamageStage, structureHintLit, structureHitPoint, structureNumberY, structureShake } from '../../battle/structureFeedback'
import { BOULDER_DAMAGE, BOULDER_EMBED_HOLD, BOULDER_FADE, BOULDER_FLIGHT, BOULDER_RADIUS, HAMMER_SWING_DAMAGE, HAMMER_SWING_KNOCK, HAMMER_SWING_RADIUS, QUAKE_BANDS, QUAKE_DAMAGE, QUAKE_SQUASH, boulderHits, boulderTilt, hammerSwingHits, quakeBand, quakeBandAt, quakeSchedule, quakeZones } from '../../battle/ogre'
import { BREATH_DAMAGE, FISSURE_BURN_TIME, FISSURE_DAMAGE, FISSURE_GROUND_BURN, FISSURE_RADIUS, IMP_FLAME_RADIUS, LEAP_DAMAGE, LEAP_KNOCK, LEAP_RADIUS, BIG_DEMON_TIMING, breathHits, breathLine, breathTicks, breathZones, type BreathLine, fissureCells, fissureSchedule, fissureZones, impPoints, inCircle } from '../../battle/bigDemon'
import { CHARGE_LEGS, CHORT_CHARGE, NO_CHARGE, WOGOL_AIM, WOGOL_BURN, WOGOL_FIREBALL_RADIUS, applyPlayerBurn, chargeLaneLength, stepCharge, stepPlayerBurn, type ChargeState, type PlayerBurn } from '../../battle/hell'
import { BONE_SPIKE_DAMAGE, BONE_SPIKE_RADIUS, LEGION_HAND_RADIUS, SPIN_SLASH_DAMAGE, SPIN_SLASH_RADIUS, SPIN_SLASH_SPEED, boneSpikeCells, boneSpikeHits, boneSpikeSchedule, boneSpikeZones, legionPoints, legionRoster, legionZones, spinSlashHits, spinSlashTicks, spinSlashZone } from '../../battle/skeletonKing'
import { SHIELD_ABSORB, SHIELD_DURATION, SHIELD_EVERY, SHIELD_RADIUS, SHIELD_TARGETS, absorb, pickShieldTargets } from '../../battle/shield'
import { POISON_TICK_DAMAGE, SPIT_DAMAGE, SPIT_FLIGHT, SPIT_POOL, addPool, poisonDamageAt, poolAlpha, spitArc, stepPoison, tickPools, type PoisonPool } from '../../battle/spit'
import { damageTier, hitStopFor, type DamageTier } from '../../battle/impact'
import { NO_KNOCK, addKnock, knockFrom, stepKnock, type Knock } from '../../battle/knockback'
import { hurt, type PlayerState } from '../../battle/player'
import { NO_BURN_NUMBER, applyBurn, tickBurn, tickBurnNumber, type Burn, type BurnNumber } from '../../battle/status'
import type { EnemyId } from '../../core/data/stages'
import type { StageId } from '../../core/types'
import { FX_ANIMS } from '../art/gen/fx'
import { DEATH_POP } from './death'
import { TOWER_HIT } from '../art/custom/towerDamage'
import { STRUCTURE_DAMAGE_ART, STRUCTURE_HIT } from '../art/custom/structureDamage'
import { ENEMY_ART, ENEMY_ATTACK_ANIMS, ENEMY_LASH_FRAME, ENEMY_POSE_ANIMS, ENEMY_POSE_FRAMES, ENEMY_RUSH_ANIM, firstFrame } from '../assets'
import { OGRE_ATTACK_ANIMS, attackClock, attackStarts, attackStep, rockReleasePoint } from '../../battle/attackAnim'
import { ORIGINAL_ANIMS } from '../art/gen/originals'
import { stepOrigin } from '../art/originalCast'
import { COLORS } from '../view'
import { DEPTH, entityDepth } from '../depth'

export interface Enemy {
  sprite: Phaser.GameObjects.Sprite
  stats: EnemyStats
  hp: number
  burn: Burn | null
  /** Burn damage gathered for the next fire-coloured number. */
  burnNumber: BurnNumber
  /** Red see-through copy of the sprite laid over it while burning (a tint only darkens green enemies). */
  burnGlow: Phaser.GameObjects.Sprite | null
  /** Purple see-through copy while a cursed candle ring cuts the damage it takes (dungeon). */
  curseGlow: Phaser.GameObjects.Sprite | null
  radius: number
  fireTimer: number
  knock: Knock
  /** Art scale; the sprite's own scale changes while it squashes. */
  baseScale: number
  squashing: boolean
  /** Bosses only: attack rhythm, the locked target of the current attack and its warning graphic. */
  ai: BossAiState | null
  aim: Point | null
  telegraph: Phaser.GameObjects.Graphics | null
  /** Where the warned attack will land, as circles (for the dev bot). */
  zones: DangerZone[]
  /** Spiral volleys still to fire. */
  spiral: SpiralState | null
  /** The slam mark has stopped following the player. */
  slamLocked: boolean
  /** Where the warned tongue lane starts (the mouth), so drawing, hit test and pull share one lane. */
  tongueFrom: Point | null
  /** Where the warned mud spit will land (locked when the warning starts). */
  spitAt: Point | null
  /** A slam in the air: from/to are sprite centres; the shadow stays on the ground. */
  jump: { from: Point; to: Point; shadow: Phaser.GameObjects.Ellipse } | null
  /** The sprite's scale is being driven by a crouch or jump (restore it afterwards). */
  posed: boolean
  /** Boss pose frame (ENEMY_POSE_FRAMES) or rush loop (ENEMY_RUSH_ANIM) on show instead of the run animation, or null. */
  pose: string | null
  /** Speed buffs (warcry, war drum) and when they run out. */
  haste: Haste
  /** Charging bosses: seconds until the next dust puff at their feet. */
  dustTimer: number
  /** Camp tents, war drums and other structures: static targets (no movement, no contact damage, not counted as enemies). */
  structure: StructureLook | null
  /** Shaman shield left to soak damage (0 = none), and its looping shield film (`shield_film_s/m`) centred on the body. */
  shield: number
  /** World time (s) when the shield fades. */
  shieldUntil: number
  shieldGlow: Phaser.GameObjects.Sprite | null
  /** Ogre quake after it fired: centre, seconds since, bands already detonated, and the pending bands' drawing. */
  quake: { center: Point; t: number; done: number; g: Phaser.GameObjects.Graphics } | null
  /** Ogre boulder: landing spot locked when the warning starts. */
  boulderAt: Point | null
  /** Aimed shooters (orc archer): the locked direction, seconds until the shot, and the aim line. */
  aimShot: AimShot | null
  /** Skeleton king skill state (created on its first warning), null for everyone else. */
  king: KingState | null
  /** Chort / chort brute charge (hell), null for everyone else. */
  charge: ChargeState | null
  /** Big demon skill state (created on its first warning), null for everyone else. */
  demon: DemonState | null
}

/** Big demon: what is locked between warning and fire (breath circle, fissure line, landing spot, imp points) and the running breath and fissure. */
interface DemonState {
  breathAt: BreathLine | null
  /** He faces this way from the breath warning to the end of the jet (the mouth side was picked by it). */
  breathFlip: boolean
  breath: { line: BreathLine; t: number; ticks: number; g: Phaser.GameObjects.Graphics; fx: Phaser.GameObjects.Sprite | null } | null
  fissureCells: Point[] | null
  fissure: { cells: Point[]; t: number; done: number; hit: boolean; g: Phaser.GameObjects.Graphics } | null
  leapAt: Point | null
  impAt: Point[] | null
}

interface KingState {
  /** Bone spikes: the cell line locked at the warning, then the eruption under way (pending cells drawn on `g`). */
  spikeCells: Point[] | null
  spikes: { cells: Point[]; t: number; done: number; hit: boolean; g: Phaser.GameObjects.Graphics } | null
  /** Spin slash under way: seconds since it fired, hit checks done, and the ring drawn round the moving king. */
  spin: { t: number; ticks: number; ring: Phaser.GameObjects.Graphics } | null
  /** Legion: summon points locked at the warning, the bone hands clawing up there, and casts so far. */
  legionAt: Point[] | null
  hands: Phaser.GameObjects.Sprite[]
  legionCasts: number
}

/**
 * A structure with damage art (`custom/structureDamage.ts`): its first intact frame key (`base` of its damage keys), the
 * loop it plays (null when still), the damage frame shown (0 intact, 1 below 60 % HP, 2 below 30 %) and hits taken.
 */
interface StructureDamageLook {
  base: string
  anim: string | null
  stage: 0 | 1 | 2
  hits: number
}

/** A new structure's damage look, found from the intact frame its sprite starts on; null for art without one. */
function damageLook(sprite: Phaser.GameObjects.Sprite): StructureDamageLook | null {
  const key = sprite.texture.key
  const base = Object.keys(STRUCTURE_DAMAGE_ART).find((b) => STRUCTURE_DAMAGE_ART[b]?.frames.includes(key))
  return base ? { base, anim: sprite.anims.currentAnim?.key ?? null, stage: 0, hits: 0 } : null
}

/** Texture/animation suffix per damage stage. */
const DAMAGE_SUFFIX = ['', '_d60', '_d30'] as const

/** A structure's kind and owner key, plus its hit look: shake time left, its standing x, its damage art if any. */
interface StructureLook {
  kind: StructureKind
  key: string
  shake: number
  baseX: number
  damage: StructureDamageLook | null
  /** Seconds into its one-time hint; -1 = no hint (kind already seen); null = not seen in view yet. */
  hint: number | null
}

interface AimShot {
  dir: Point
  left: number
  line: Phaser.GameObjects.Graphics
}

/** How a hit looks: spark colour and count, where it came from (knockback direction) and how hard it pushes. */
export interface HitStyle {
  color?: number
  /** Sparks for this hit; area weapons pass 0 because their own effect already shows the hit. */
  sparks?: number
  from?: Point
  knock?: number
}

export type ProjectileKind = 'arrow' | 'axe' | 'fireball' | 'bullet'

export interface Projectile {
  sprite: Phaser.GameObjects.Image | Phaser.GameObjects.Sprite | Phaser.GameObjects.Arc
  kind: ProjectileKind
  vx: number
  vy: number
  damage: number
  burn: { dps: number; duration: number } | null
  traveled: number
  range: number
  returning: boolean
  hit: Set<Enemy>
  /** Spark colour for its hits. */
  color?: number
  /** Baked effect played where an enemy bullet hits the player. */
  hitFx?: string
  /** An enemy bullet hits the player within this distance (default ENEMY_BULLET_HIT_RADIUS). */
  hitRadius?: number
}

interface Coin {
  sprite: Phaser.GameObjects.Sprite
  value: number
}

interface Spin {
  start: number
  until: number
  damage: number
  range: number
  burn: { dps: number; duration: number } | null
  hammer: Phaser.GameObjects.Image
  /** When each enemy was last hit by this hammer (copies hit independently). */
  lastHit?: Map<Enemy, number>
}

const MAX_DAMAGE_TEXTS = 40
/** Spawn retries when the point falls inside an obstacle, and the enemy radius assumed for it. */
const SPAWN_RETRIES = 4
const SPAWN_CLEARANCE = 8
/** Enraged bosses keep this tint. */
const ENRAGED_TINT = 0xff9a7a
/** Giant frog tongue in 0x72 colours: #222222 outline, pink body, light-pink highlight. */
const TONGUE_COLORS = { outline: 0x222222, body: 0xdc4a7b, light: 0xf78697 } as const
/** Burning enemies wear a see-through red-orange film of their own shape until the burn runs out. */
const BURN_GLOW = { color: 0xff4a2a, alpha: 0.35 }
/** Enemies in a lit cursed candle ring wear a faint purple film (dungeon spec §3). */
const CURSE_GLOW = { color: 0x8a4fbf, alpha: CURSE_FILM_ALPHA }
/** Enemy damage numbers by tier: bigger and warmer for big hits; the top tier pops in. */
const NUMBER_STYLE: Readonly<Record<DamageTier, { size: number; color: string; pop: boolean }>> = {
  0: { size: 8, color: '#ffffff', pop: false },
  1: { size: 10, color: '#ffcd75', pop: false },
  2: { size: 12, color: '#ef7d57', pop: true },
}
/** Separation push on a mob overlapping a charging boss (normal neighbours push with 8), so the lane clears. */
const CHARGE_SHOVE = 40
/** Bosses that kick up dust while charging: a puff (`fx_death_poof`) behind their feet every CHARGE_DUST_GAP s. */
const CHARGE_DUST: ReadonlySet<EnemyStats['id']> = new Set<EnemyStats['id']>(['orc-chief'])

/** A creature table's entry for a body; structures (`stats.id` 'structure') have none. */
function of<T>(table: Readonly<Partial<Record<EnemyId, T>>>, e: { stats: EnemyStats }): T | undefined {
  return e.stats.id === 'structure' ? undefined : table[e.stats.id]
}

/** A creature's battle art. Only creature code calls it: a structure here is a bug, so it throws. */
function artOf(e: { stats: EnemyStats }): (typeof ENEMY_ART)[EnemyId] {
  if (e.stats.id === 'structure') throw new Error('a structure has no creature art')
  return ENEMY_ART[e.stats.id]
}
const CHARGE_DUST_GAP = 0.06
/** Imp summon ring colours (the big demon's warning and the altar's summon mark). */
const IMP_RING = { fill: 0xf77622, rim: 0xfeae34 } as const
/** Default hit sparks per hit, and at most this many new sparks per frame so crowds stay readable. */
const SPARKS_PER_HIT = 3
/** Burn damage numbers: fire orange, lighter than the big-hit orange, so a burn reads apart from hits. */
const BURN_NUMBER_STYLE = { size: 8, color: '#ffa94d' }
const MAX_SPARKS_PER_FRAME = 18
/** Death effects: bosses get a big particle burst, others the baked poof; at most this many per frame. */
const BOSS_DEATH_PARTICLES = 48
const MAX_DEATH_BURSTS_PER_FRAME = 5
/** Baked pixel effects alive at once; new ones are skipped beyond this so mass deaths stay cheap. */
const MAX_LIVE_FX = 40
/** Warcry: the chief swells this much while warning; summoned goblins stand this far out from his body. */
const WARCRY_SWELL = 0.15
const WARCRY_SUMMON_GAP = 14
/** Enemies whose bullets are a baked effect (flying loop turned to its heading, burst on hitting the player) instead of the plain bolt. */
const ENEMY_BULLET_FX: Readonly<Partial<Record<EnemyId, { fly: string; hit: string }>>> = {
  'orc-shaman': { fly: 'fx_shaman_fireball', hit: 'fx_shaman_fireball_hit' },
}
/** Hand-drawn one-shot effects (`${key}_${i}` frames, not in FX_ANIMS): their origin in the frame (bone spike: pivot 11, 25 of 22×30). */
const GRID_FX_ORIGIN: Readonly<Record<string, readonly [number, number]>> = {
  fortress_arrow_hit: [0.5, 0.5],
  bone_arrow_hit: [0.5, 0.5],
  bone_spikes: [11 / 22, 25 / 30],
  fortress_tower_hit: [TOWER_HIT.pivot[0] / TOWER_HIT.size[0], TOWER_HIT.pivot[1] / TOWER_HIT.size[1]],
  // every structure's hit chips (`${base}_hit`), pivot = the hit point
  ...Object.fromEntries(Object.keys(STRUCTURE_DAMAGE_ART).map((base) => [`${base}_hit`, [STRUCTURE_HIT.pivot[0] / STRUCTURE_HIT.size[0], STRUCTURE_HIT.pivot[1] / STRUCTURE_HIT.size[1]] as const])),
}
/**
 * Shooters that aim first (a locked red line for ARCHER_AIM_TIME s, then an arrow along it): their shooting frame, the
 * arrow (faces +x, turned to its heading) and its spark where it hits the player.
 */
interface AimedShotLook {
  /** Shooting frame held while aiming (none: it keeps running its animation). */
  frame?: string
  /** A still arrow image, or `fireball` for a looping fly / hit fx (the shaman's fireball art). */
  arrow?: string
  fireball?: { fly: string; hit: string }
  hitFx?: string
  /** Aim time (default ARCHER_AIM_TIME), hit radius against the player (default ENEMY_BULLET_HIT_RADIUS), burn on a hit. */
  aim?: number
  hitRadius?: number
  burn?: { dps: number; duration: number }
}
const ENEMY_AIMED_SHOT: Readonly<Partial<Record<EnemyId, AimedShotLook>>> = {
  'orc-archer': { frame: 'orc_archer_shoot', arrow: 'fortress_arrow', hitFx: 'fortress_arrow_hit' },
  'skeleton-archer': { frame: 'skeleton_archer_shoot', arrow: 'bone_arrow', hitFx: 'bone_arrow_hit' },
  // hell spec §0: a fireball (the shaman's art until the wogol's own is drawn) that sets the player alight
  wogol: { fireball: { fly: 'fx_shaman_fireball', hit: 'fx_shaman_fireball_hit' }, aim: WOGOL_AIM, hitRadius: PLAYER_RADIUS + WOGOL_FIREBALL_RADIUS, burn: WOGOL_BURN },
}
/** Bone hands (18×22, pivot 9, 19) stand this far below a legion point, so the soldier raised there has its feet on them. */
const BONE_HAND = { origin: [9 / 18, 19 / 22], drop: 10 } as const
/** Skeleton king stagger after the spin: the body rocks this many degrees at this rate (rad/s of the recover timer). */
const STAGGER_WOBBLE = { deg: 6, rate: 28 } as const
/** Aim line length (world px) and how long the shooting frame stays after the shot. */
const AIM_LINE_LENGTH = 200
/** Damage numbers on screen fade out this fast when the boss falls. */
const BOSS_NUMBER_FADE_MS = 200
/** An enemy bullet hits the player within this distance (player radius + bullet 3 px). */
const ENEMY_BULLET_HIT_RADIUS = PLAYER_RADIUS + 3
/** How far an enemy bullet or arrow flies (world px). */
const ENEMY_SHOT_RANGE = 400
const SHOOT_FRAME_HOLD = 0.15
/** Shield film loops by body size class (`custom/fortressFx.ts`): small 16×16 bodies get the 20×20 film, taller ones the 20×27. */
const SHIELD_FILM = { small: 'shield_film_s', medium: 'shield_film_m', smallHeight: 16 } as const
/** The shaman's cast line and flash to a shielded ally. */
const SHIELD_LINE = 0x73eff7
/** A shaman with nobody to shield looks again after this many seconds. */
const SHIELD_RETRY = 0.25
/**
 * Ogre boulder (`custom/fortressFx.ts`) at the ogre's scale 2. `liftY`: rock centre row in the `ogre_lift` pose (about 70
 * world px above the feet), where the throw starts. In flight `tilt_0..4` (centred on the rock), turned toward the throw;
 * landed, `embedded` (then the crumble frames on the same canvas) with its crater centre `pivot` on the landing point.
 * The flight's ground shadow grows from `shadow.from` to full size at the landing point.
 */
const BOULDER_ART = {
  tilt: 'ogre_boulder_tilt', embedded: 'ogre_boulder_embedded', crumble: 'ogre_boulder_crumble', scale: 2, liftY: 9,
  pivot: [19, 26], size: [36, 32],
  shadow: { w: 40, h: 14, dy: 10, color: 0x222222, alpha: 0.4, from: 0.25 },
} as const
/** Ogre quake: the baked burst of each band (inside → out), played at the quake centre when that band detonates. */
const QUAKE_BAND_FX = ['fx_quake_band_1', 'fx_quake_band_2', 'fx_quake_band_3'] as const

/**
 * Everything that lives on the battlefield except the player sprite: enemies, projectiles, coins, spins.
 * Movement and collisions are plain distance checks (no physics engine) so behaviour is easy to reason about.
 */
export class BattleWorld {
  readonly enemies: Enemy[] = []
  private readonly projectiles: Projectile[] = []
  /** HP bars over the structures, redrawn every frame. */
  private structureBars: Phaser.GameObjects.Graphics | null = null
  /** Damage numbers still floating (faded at once when the boss falls). */
  private readonly liveNumbers = new Set<Phaser.GameObjects.Text>()
  /** The run's hint set was checked (and cleared at wave 1) this round. */
  private hintsReset = false
  private readonly coins: Coin[] = []
  private readonly spins: Spin[] = []
  /** Poison pools the giant frog spat, with one sprite each (same order). */
  private pools: PoisonPool[] = []
  /** Seconds the player has stood in poison since the last tick. */
  private poisonTimer = 0
  private readonly poolSprites: Phaser.GameObjects.Sprite[] = []
  /** Poison globs in flight. */
  private readonly globs: { sprite: Phaser.GameObjects.Image; tween: Phaser.Tweens.Tween }[] = []
  /** Landed ogre boulders (pictures only: stuck in the crater, shattering, fading), destroyed when done or on clear. */
  private readonly rubble = new Set<Phaser.GameObjects.Sprite>()
  /** Boulders in the air: sprite, flight tween, the landing mark kept drawn, its growing shadow, and its bot zone. */
  private readonly flights: { sprite: Phaser.GameObjects.Image; tween: Phaser.Tweens.Tween; mark: Phaser.GameObjects.Graphics; shadow: Phaser.GameObjects.Graphics; zone: DangerZone }[] = []
  /** Short-lived drawings (shield cast lines, swing shockwaves, quake bursts), destroyed by their tweens or on clear. */
  private readonly flashes = new Set<Phaser.GameObjects.Graphics>()
  /** HP multiplier of this round's non-boss enemies (shaman shield absorb). */
  private readonly hpMult: number
  private damageTexts = 0
  /** Baked pixel effects that are playing right now. */
  private readonly fxSprites = new Set<Phaser.GameObjects.Sprite>()
  /** Attack trails drawn behind a boss (the ogre's hammer swing), one sprite per boss while it shows. */
  private readonly trails = new Map<Enemy, Phaser.GameObjects.Image>()
  private sparks: Phaser.GameObjects.Particles.ParticleEmitter
  private sparksThisFrame = 0
  private deaths: Phaser.GameObjects.Particles.ParticleEmitter
  private deathsThisFrame = 0
  /** Player position from the last update: the default knockback source. */
  private lastPlayer: Point = { x: 0, y: 0 }
  /** Raw coins picked up this round. */
  collected = 0
  bossDefeated = false
  /** Where the boss fell (the stage gate opens there). */
  bossFellAt: Point | null = null
  /** Stage gate: every coin on the field flies to the player. */
  magnetAll = false
  /** The player is on fire (wogol fireball, fissure ground): ticks through `hurt`. */
  private playerBurn: PlayerBurn | null = null
  /** Big demon's fissure cells after they erupt: burning ground for a while (feet inside set the player alight). */
  private burningGround: { at: Point; left: number }[] = []
  private burningGroundG: Phaser.GameObjects.Graphics | null = null

  private readonly scene: Phaser.Scene
  private readonly stageId: StageId
  private readonly round: Round
  private readonly rand: () => number
  private readonly player: PlayerState
  private readonly magnetRadius: number
  /** Called with the damage actually taken (after armor; i-frame blocks are skipped) and where it came from. */
  private readonly onPlayerHit: (damage: number, from: Point) => void
  private readonly onPlayerPull: (to: Point) => void
  private readonly onPlayerKnock: (knock: Knock) => void
  private readonly onImpact: (seconds: number, force: boolean) => void
  private readonly bossDamagePct: number
  private readonly onDamage: (amount: number) => void
  /** A tent or war drum was destroyed (it has left `enemies`; the owner swaps its sprite for the wreck). */
  private readonly onStructureBroken: (structure: Enemy) => Phaser.GameObjects.Image | null | void
  private readonly onStructureHit: (structure: Enemy, from: Point) => void
  /** Multiplier on the damage an enemy takes before its shield (dungeon cursed candles); 1 elsewhere. */
  private readonly damageTakenMult: (enemy: Enemy) => number
  /** Round clock from the last update (buff expiry). */
  private now = 0
  /** Prop colliders within a range of a point (layered floors); null on stages without obstacles. */
  private readonly obstacles: ((x: number, y: number, range: number) => readonly Obstacle[]) | null

  constructor(options: {
    scene: Phaser.Scene
    stageId: StageId
    round: Round
    rand: () => number
    player: PlayerState
    magnetRadius: number
    onPlayerHit?: (damage: number, from: Point) => void
    /** The boss's tongue caught the player: pull them to `to` (the scene animates it). */
    onPlayerPull?: (to: Point) => void
    /** A hit pushes the player (the ogre's hammer swing); the scene moves them along it. */
    onPlayerKnock?: (knock: Knock) => void
    /** Asks for a short freeze (hit-stop); `force` skips the cooldown. */
    onImpact?: (seconds: number, force: boolean) => void
    /** Extra damage against the boss (%), from the "보스 사냥꾼" perk. */
    bossDamagePct?: number
    /** Called with the HP each hit actually removed (dev training DPS meter). */
    onDamage?: (amount: number) => void
    /** Where obstacles stand (layered floors). */
    obstacles?: (x: number, y: number, range: number) => readonly Obstacle[]
    /** The owner swaps in the wreck; returning it lets a structure with damage art fall into it first. */
    onStructureBroken?: (structure: Enemy) => Phaser.GameObjects.Image | null | void
    /** A structure took a hit with feedback, coming from `from` (its owner shows hit art). */
    onStructureHit?: (structure: Enemy, from: Point) => void
    damageTakenMult?: (enemy: Enemy) => number
  }) {
    this.onStructureBroken = options.onStructureBroken ?? (() => undefined)
    this.onStructureHit = options.onStructureHit ?? (() => undefined)
    this.damageTakenMult = options.damageTakenMult ?? (() => 1)
    this.obstacles = options.obstacles ?? null
    this.scene = options.scene
    this.stageId = options.stageId
    this.round = options.round
    this.rand = options.rand
    this.player = options.player
    this.magnetRadius = options.magnetRadius
    this.onPlayerHit = options.onPlayerHit ?? (() => undefined)
    this.onPlayerPull = options.onPlayerPull ?? (() => undefined)
    this.onPlayerKnock = options.onPlayerKnock ?? (() => undefined)
    this.hpMult = roundHpMult(options.stageId, options.round)
    this.onImpact = options.onImpact ?? (() => undefined)
    this.bossDamagePct = options.bossDamagePct ?? 0
    this.onDamage = options.onDamage ?? (() => undefined)
    if (!this.scene.textures.exists('spark')) {
      const g = this.scene.make.graphics({}, false)
      g.fillStyle(0xffffff).fillRect(0, 0, 2, 2).generateTexture('spark', 2, 2)
      g.destroy()
    }
    this.sparks = this.scene.add
      .particles(0, 0, 'spark', { speed: { min: 50, max: 130 }, lifespan: 260, scale: { start: 1.5, end: 0 }, emitting: false, maxParticles: 500 })
      .setDepth(DEPTH.weaponFx)
    this.deaths = this.scene.add
      .particles(0, 0, 'spark', { speed: { min: 25, max: 110 }, lifespan: 380, scale: { start: 2, end: 0 }, emitting: false, maxParticles: 600 })
      .setDepth(DEPTH.weaponFx)
  }

  // --- spawning -------------------------------------------------------------

  spawnEnemy(enemyId: EnemyId, x: number, y: number): Enemy {
    const stats = enemyStats(this.stageId, this.round, enemyId)
    const art = ENEMY_ART[enemyId]
    const sprite = this.scene.add.sprite(x, y, firstFrame(art.anim)).setScale(art.scale).play(art.anim).setDepth(entityDepth(y))
    if (art.origin) sprite.setOrigin(art.origin[0], art.origin[1])
    const enemy: Enemy = {
      sprite, stats, hp: stats.maxHp, burn: null, burnNumber: NO_BURN_NUMBER, burnGlow: null, curseGlow: null, radius: art.radius, fireTimer: 1 + this.rand(),
      knock: NO_KNOCK, baseScale: art.scale, squashing: false,
      ai: stats.boss ? createBossAi() : null, aim: null, telegraph: null, zones: [], spiral: null, slamLocked: false, tongueFrom: null, spitAt: null, jump: null, posed: false, pose: null, dustTimer: 0,
      haste: NO_HASTE, structure: null, shield: 0, shieldUntil: 0, shieldGlow: null, quake: null, boulderAt: null, aimShot: null, king: null, demon: null, charge: CHARGE_LEGS[enemyId] ? NO_CHARGE : null,
    }
    this.enemies.push(enemy)
    return enemy
  }

  /**
   * A camp tent or war drum as a static target: `sprite` is already placed (the caller owns its art); weapons pick it
   * like an enemy. It drops `coins` when destroyed. Its `stats.id` is 'structure' (no creature entry; dev tallies by id).
   */
  addStructure(kind: StructureKind, key: string, sprite: Phaser.GameObjects.Sprite, hp: number, maxHp: number, radius: number, coins: number): Enemy {
    const stats: EnemyStats = { id: 'structure', maxHp, speed: 0, damage: 0, coinChance: 1, coinAmount: coins, ranged: false, boss: false, elite: false }
    const enemy: Enemy = {
      sprite, stats, hp, burn: null, burnNumber: NO_BURN_NUMBER, burnGlow: null, curseGlow: null, radius, fireTimer: 0,
      knock: NO_KNOCK, baseScale: sprite.scaleX, squashing: false,
      ai: null, aim: null, telegraph: null, zones: [], spiral: null, slamLocked: false, tongueFrom: null, spitAt: null, jump: null, posed: false, pose: null, dustTimer: 0,
      haste: NO_HASTE, structure: { kind, key, shake: 0, baseX: sprite.x, damage: damageLook(sprite), hint: null }, shield: 0, shieldUntil: 0, shieldGlow: null, quake: null, boulderAt: null, aimShot: null, king: null, demon: null, charge: null,
    }
    this.enemies.push(enemy)
    return enemy
  }

  /** Takes an enemy off the field without rewards (a structure scrolled out of range); its sprite is destroyed. */
  removeEnemy(enemy: Enemy): void {
    const index = this.enemies.indexOf(enemy)
    if (index < 0) return
    this.enemies.splice(index, 1)
    this.dropTelegraph(enemy)
    this.dropFilms(enemy)
    this.dropTrail(enemy)
    this.scene.tweens.killTweensOf(enemy.sprite)
    enemy.sprite.destroy()
  }

  /** Enemies within `radius` of `center` move faster until `until` (the same kind refreshes; warcry and drum multiply). */
  hasteAround(center: Point, radius: number, kind: keyof Haste, until: number): void {
    for (const e of this.enemies) {
      if (e.structure || dist2(e.sprite, center) > radius * radius) continue
      e.haste = { ...e.haste, [kind]: until }
    }
  }

  /** Enemies that move and fight (tents and drums left out): spawn caps, the dev bot. */
  mobCount(): number {
    return this.enemies.reduce((n, e) => (e.structure ? n : n + 1), 0)
  }

  /** Mob centres and body radii, bosses flagged (structures left out). */
  mobPositions(): Mob[] {
    return this.enemies.filter((e) => !e.structure).map((e) => ({ x: e.sprite.x, y: e.sprite.y, r: e.radius, boss: e.stats.boss }))
  }

  /**
   * Living bosses for the dev bot: safe while chasing or recovering with no warning zones up (then it closes to its
   * shortest weapon's `reach`), otherwise it stays out.
   */
  bossKites(reach: number): Kite[] {
    return this.enemies
      .filter((e) => e.stats.boss && e.hp > 0 && !e.structure)
      .map((e) => ({
        x: e.sprite.x, y: e.sprite.y, r: e.radius, hold: engageHold(e.radius, reach), out: stayOutHold(e.radius),
        safe: !!e.ai && (e.ai.mode === 'chase' || e.ai.mode === 'recover') && e.zones.length === 0 && !e.jump,
      }))
  }

  /** Boss HP taken off this round (dev overlay). */
  bossDamageDealt = 0

  /** A point just outside the camera view, on the given side or a random one (the field has no edges). */
  spawnPoint(view: ViewRect, side: Side | null = null): Point {
    let p = pointOutside(view, side ?? (Math.floor(this.rand() * 4) as Side), this.rand(), SPAWN_MARGIN)
    // a few retries so nobody spawns inside a tree or rock
    for (let i = 0; i < SPAWN_RETRIES && blockedBy(p, SPAWN_CLEARANCE, this.obstaclesNear(p.x, p.y, SPAWN_CLEARANCE)); i++) {
      p = pointOutside(view, side ?? (Math.floor(this.rand() * 4) as Side), this.rand(), SPAWN_MARGIN)
    }
    return p
  }

  // --- queries used by weapons ----------------------------------------------

  coinPositions(): Point[] {
    return this.coins.map((c) => ({ x: c.sprite.x, y: c.sprite.y }))
  }

  /** Poison pools on the ground (damage over time; the bot steers around them). */
  poisonPools(): readonly PoisonPool[] {
    return this.pools
  }

  /** Active boss warning zones and burning ground (the dev bot steps out of them). */
  dangerZones(): DangerZone[] {
    return this.enemies
      .flatMap((e) => e.zones)
      .concat(this.flights.map((f) => f.zone), this.burningGround.map((c) => ({ x: c.at.x, y: c.at.y, r: FISSURE_RADIUS + PLAYER_RADIUS })))
  }

  /** Enemy bullets and arrows in flight and locked aim lines with the time left to aim (the dev bot dodges the ones about to hit). */
  dangerLanes(): DangerLane[] {
    const lanes: DangerLane[] = []
    for (const p of this.projectiles) if (p.kind === 'bullet') lanes.push(flightLane(p.sprite, p.vx, p.vy, p.range - p.traveled, p.hitRadius ?? ENEMY_BULLET_HIT_RADIUS))
    for (const e of this.enemies) {
      if (!e.aimShot || e.hp <= 0) continue
      lanes.push(aimLane(e.sprite, e.aimShot.dir, ENEMY_SHOT_RANGE, ENEMY_BULLET_SPEED, e.aimShot.left, of(ENEMY_AIMED_SHOT, e)?.hitRadius ?? ENEMY_BULLET_HIT_RADIUS))
    }
    return lanes
  }

  /** Floor props near a point. */
  private obstaclesNear(x: number, y: number, range: number): readonly Obstacle[] {
    return this.obstacles?.(x, y, range) ?? []
  }

  positions(): Point[] {
    return this.enemies.map((e) => ({ x: e.sprite.x, y: e.sprite.y }))
  }

  nearest(origin: Point, range: number): Enemy | null {
    return this.enemies[nearestIndex(origin, this.positions(), range)] ?? null
  }

  inCone(origin: Point, angle: number, halfAngle: number, range: number): Enemy[] {
    return this.pick(inCone(origin, angle, halfAngle, range, this.positions()))
  }

  inLine(origin: Point, angle: number, length: number, halfWidth: number): Enemy[] {
    return this.pick(inLine(origin, angle, length, halfWidth, this.positions()))
  }

  within(center: Point, radius: number): Enemy[] {
    return this.pick(withinRadius(center, this.positions(), radius))
  }

  chain(origin: Point, range: number, hop: number, max: number): Enemy[] {
    return this.pick(chainTargets(origin, this.positions(), range, hop, max))
  }

  private pick(indices: number[]): Enemy[] {
    return indices.map((i) => this.enemies[i]).filter((e): e is Enemy => e !== undefined)
  }

  // --- damage ---------------------------------------------------------------

  damage(enemy: Enemy, amount: number, burn: { dps: number; duration: number } | null, feedback = true, style: HitStyle = {}): void {
    if (enemy.hp <= 0) return
    if (enemy.stats.boss) amount *= 1 + this.bossDamagePct / 100
    amount *= this.damageTakenMult(enemy)
    const before = enemy.hp / enemy.stats.maxHp
    // a shaman's shield soaks the hit first; the number still shows the whole hit, the DPS meter only the HP lost
    let lost = amount
    if (enemy.shield > 0) {
      const soak = absorb(enemy.shield, amount)
      enemy.shield = soak.shield
      lost = soak.rest
    }
    this.onDamage(Math.min(lost, enemy.hp))
    if (enemy.stats.boss) this.bossDamageDealt += Math.max(0, Math.min(lost, enemy.hp))
    enemy.hp -= lost
    if (burn) enemy.burn = applyBurn(enemy.burn, burn.dps, burn.duration)
    if (feedback) {
      this.flash(enemy)
      const top = enemy.structure ? structureNumberY(enemy.sprite.y - enemy.sprite.displayHeight / 2) : enemy.sprite.y - 10 * enemy.baseScale
      this.floatNumber(enemy.sprite.x, top, amount, NUMBER_STYLE[damageTier(amount)])
      this.spark(enemy.sprite.x, enemy.sprite.y, style.color ?? COLORS.white, style.sparks ?? SPARKS_PER_HIT)
      if (enemy.structure) {
        const from = style.from ?? this.lastPlayer
        if (enemy.structure.damage) this.structureChips(enemy, enemy.structure.damage, from)
        this.onStructureHit(enemy, from)
      }
      else {
        enemy.knock = addKnock(enemy.knock, knockFrom(style.from ?? this.lastPlayer, enemy.sprite, style.knock ?? 1, enemy.stats.boss))
        this.squash(enemy)
      }
    }
    if (enemy.stats.boss && enemy.stats.id === 'giant-slime') {
      const splits = crossedThresholds(before, Math.max(0, enemy.hp) / enemy.stats.maxHp, SLIME_SPLIT_THRESHOLDS)
      for (let s = 0; s < splits * SLIME_SPLIT_COUNT; s++) {
        const a = this.rand() * Math.PI * 2
        this.spawnEnemy('slime', enemy.sprite.x + Math.cos(a) * 20, enemy.sprite.y + Math.sin(a) * 20)
      }
    }
    const killed = enemy.hp <= 0
    if (feedback || killed) {
      const stop = hitStopFor({ damage: amount, killed, boss: enemy.stats.boss, elite: enemy.stats.elite })
      if (stop > 0) this.onImpact(stop, killed && enemy.stats.boss)
    }
    if (killed) this.kill(enemy)
  }

  private kill(enemy: Enemy): void {
    // Burn gathered since the last number would otherwise vanish with a quickly killed enemy.
    this.dropFilms(enemy)
    if (enemy.burnNumber.pending >= 0.5) this.floatNumber(enemy.sprite.x, enemy.sprite.y - 10 * enemy.baseScale - 8, enemy.burnNumber.pending, BURN_NUMBER_STYLE)
    const index = this.enemies.indexOf(enemy)
    if (index >= 0) this.enemies.splice(index, 1)
    const coins = coinDrop(enemy.stats, this.rand())
    if (coins > 0) this.dropCoin(enemy.sprite.x, enemy.sprite.y, coins)
    if (enemy.stats.boss) {
      this.bossDefeated = true
      this.fadeNumbers(BOSS_NUMBER_FADE_MS)
      this.bossFellAt = { x: enemy.sprite.x, y: enemy.sprite.y }
    }
    if (enemy.structure) {
      // the wreck stays: the owner swaps the art (and destroys the sprite); structures with damage art fall into it
      this.dropTelegraph(enemy)
      const s = enemy.sprite
      s.clearTint()
      const at = { x: s.x, y: s.y }
      const pivot = { x: enemy.structure.baseX, y: s.y + (1 - s.originY) * s.displayHeight }
      const damage = enemy.structure.damage
      const wreck = this.onStructureBroken(enemy)
      if (damage && wreck) this.collapse(damage.base, pivot, wreck)
      else this.playFx('fx_death_poof', at.x, at.y, DEPTH.weaponFx)
      return
    }
    this.deathEffect(enemy)
  }

  /** The body flashes white and pops (scale up, fade) while a burst in its colour flies out. */
  private deathEffect(enemy: Enemy): void {
    this.dropTelegraph(enemy)
    this.dropTrail(enemy)
    const s = enemy.sprite
    const boss = enemy.stats.boss
    this.scene.tweens.killTweensOf(s)
    s.stop()
    s.setScale(enemy.baseScale).setTintFill(0xffffff)
    if (boss || this.deathsThisFrame < MAX_DEATH_BURSTS_PER_FRAME) {
      this.deathsThisFrame += 1
      if (boss) {
        this.deaths.particleTint = artOf(enemy).color
        this.deaths.emitParticleAt(s.x, s.y, BOSS_DEATH_PARTICLES)
      } else {
        // on the position, as for the 0x72 cast: the originals' origin keeps it the same height over the feet
        this.playFx(DEATH_POP.fx, s.x, s.y, DEPTH.weaponFx)
      }
    }
    if (boss) this.scene.cameras.main.shake(350, 0.01)
    this.scene.tweens.add({
      targets: s,
      scale: enemy.baseScale * (boss ? 1.6 : DEATH_POP.scale),
      alpha: 0,
      duration: boss ? 450 : DEATH_POP.ms,
      onComplete: () => s.destroy(),
    })
  }

  /**
   * Plays a one-shot effect at (x, y), its pivot on that point, then removes it: a baked pixelfx effect (`FX_ANIMS`) or a
   * hand-drawn one in `GRID_FX_ORIGIN`. Skipped when too many are alive; returns the sprite when it plays.
   */
  playFx(key: string, x: number, y: number, depth: number, scale = 1): Phaser.GameObjects.Sprite | null {
    const fx = FX_ANIMS[key]
    const origin = fx ? [fx.pivot[0] / fx.size[0], fx.pivot[1] / fx.size[1]] : GRID_FX_ORIGIN[key]
    if (!origin || this.fxSprites.size >= MAX_LIVE_FX) return null
    const sprite = this.scene.add.sprite(x, y, `${key}_0`).setOrigin(origin[0], origin[1]).setScale(scale).setDepth(depth)
    this.fxSprites.add(sprite)
    sprite.once('animationcomplete', () => {
      this.fxSprites.delete(sprite)
      sprite.destroy()
    })
    sprite.play(key)
    return sprite
  }

  private spark(x: number, y: number, color: number, count: number): void {
    if (count <= 0 || this.sparksThisFrame >= MAX_SPARKS_PER_FRAME) return
    this.sparksThisFrame += count
    this.sparks.particleTint = color
    this.sparks.emitParticleAt(x, y, count)
  }

  /** A quick squash-and-stretch on hit (bosses only wobble). Skipped while one is already running. */
  private squash(enemy: Enemy): void {
    if (enemy.squashing || enemy.posed || enemy.jump) return
    enemy.squashing = true
    const k = enemy.stats.boss ? 0.06 : 0.22
    this.scene.tweens.add({
      targets: enemy.sprite,
      scaleX: enemy.baseScale * (1 + k),
      scaleY: enemy.baseScale * (1 - k),
      duration: 55,
      yoyo: true,
      onComplete: () => {
        enemy.squashing = false
        if (enemy.sprite.active) enemy.sprite.setScale(enemy.baseScale)
      },
    })
  }

  private flash(enemy: Enemy): void {
    // structures flash white and shake (the breakable look); creatures flash red
    if (enemy.structure) {
      enemy.sprite.setTintFill(0xffffff)
      enemy.structure.shake = STRUCTURE_SHAKE.time
    } else enemy.sprite.setTint(0xff6b6b)
    this.scene.time.delayedCall(enemy.structure ? STRUCTURE_FLASH * 1000 : 60, () => {
      if (!enemy.sprite.active || enemy.hp <= 0) return
      this.restTint(enemy)
    })
  }

  /**
   * Damage art: the 60 % / 30 % frames (an animated structure plays the same loop on them); a still structure that an
   * owner's loop reset (the war drum's beat) goes back to its damage frame.
   */
  private showDamage(e: Enemy, d: StructureDamageLook): void {
    const s = e.sprite
    const stage = structureDamageStage(e.hp, e.stats.maxHp)
    if (d.anim && stage !== d.stage) {
      const frame = Math.max(0, (s.anims.currentFrame?.index ?? 1) - 1)
      s.play({ key: this.damageAnim(d.anim, DAMAGE_SUFFIX[stage]), startFrame: frame })
    }
    d.stage = stage
    const want = `${d.base}${DAMAGE_SUFFIX[stage]}`
    if (!d.anim && !s.anims.isPlaying && s.texture.key !== want) s.setTexture(want)
  }

  /** The loop `anim` on damage frames (`_d60` / `_d30` of each of its frames), made on first use. */
  private damageAnim(anim: string, suffix: string): string {
    if (!suffix) return anim
    const key = `${anim}${suffix}`
    const base = this.scene.anims.get(anim)
    if (!this.scene.anims.exists(key) && base) {
      this.scene.anims.create({ key, frames: base.frames.map((f) => ({ key: `${f.textureKey}${suffix}` })), frameRate: base.frameRate, repeat: base.repeat })
    }
    return key
  }

  /** A hit on a structure: its material's chips on the side facing `from`, at a height that moves hit after hit. */
  private structureChips(e: Enemy, d: StructureDamageLook, from: Point): void {
    const s = e.sprite
    const art = { x: e.structure?.baseX ?? s.x, bottom: s.y + (1 - s.originY) * s.displayHeight, w: s.displayWidth, h: s.displayHeight }
    const p = structureHitPoint(art, from, d.hits++)
    this.playFx(`${d.base}_hit`, p.x, p.y, s.depth + 1)
  }

  /** The structure falls (`${base}_collapse`, on its pivot), then its wreck shows; a wreck dropped meanwhile stays gone. */
  private collapse(base: string, pivot: Point, wreck: Phaser.GameObjects.Image): void {
    const first = `${base}_collapse_0`
    if (!this.scene.textures.exists(first)) return
    const w = this.scene.textures.get(first).getSourceImage().width
    wreck.setVisible(false)
    const c = this.scene.add.sprite(pivot.x, pivot.y, first).setOrigin(collapseOriginX(w, wreck.width), 1).setDepth(wreck.depth)
    c.once('animationcomplete', () => {
      c.destroy()
      if (wreck.active) wreck.setVisible(true)
    })
    c.play(`${base}_collapse`)
  }

  /** The tint an enemy shows between hit flashes: enraged boss red, otherwise none. */
  private restTint(enemy: Enemy): void {
    if (enemy.ai?.enraged) enemy.sprite.setTint(ENRAGED_TINT)
    else enemy.sprite.clearTint()
  }

  /** Shows the burn film while burning and the shield film while shielded (following the sprite), dropping each after. */
  private syncFilms(enemy: Enemy): void {
    if (enemy.shield > 0 && this.now >= enemy.shieldUntil) enemy.shield = 0
    enemy.burnGlow = this.film(enemy, enemy.burnGlow, enemy.burn !== null, BURN_GLOW, 0.001)
    enemy.curseGlow = this.film(enemy, enemy.curseGlow, !enemy.structure && this.damageTakenMult(enemy) < 1, CURSE_GLOW, 0.0015)
    enemy.shieldGlow = this.shieldFilm(enemy, enemy.shieldGlow)
  }

  /** The looping shield film, centred on the body at the enemy's scale (size class from its frame height), or null. */
  private shieldFilm(enemy: Enemy, film: Phaser.GameObjects.Sprite | null): Phaser.GameObjects.Sprite | null {
    const s = enemy.sprite
    if (enemy.shield <= 0 || enemy.hp <= 0 || !s.active) {
      film?.destroy()
      return null
    }
    let f = film
    if (!f) {
      const key = s.frame.height > SHIELD_FILM.smallHeight ? SHIELD_FILM.medium : SHIELD_FILM.small
      f = this.scene.add.sprite(s.x, s.y, `${key}_0`).play(key)
    }
    const cx = s.x + (0.5 - s.originX) * s.displayWidth
    const cy = s.y + (0.5 - s.originY) * s.displayHeight
    return f.setPosition(cx, cy).setScale(enemy.baseScale).setDepth(s.depth + 0.002)
  }

  /** A see-through tint-filled copy of the sprite (its texture, frame, flip and squash), or null when `on` is false. */
  private film(enemy: Enemy, glow: Phaser.GameObjects.Sprite | null, on: boolean, look: { color: number; alpha: number }, lift: number): Phaser.GameObjects.Sprite | null {
    const s = enemy.sprite
    if (!on || enemy.hp <= 0 || !s.active) {
      glow?.destroy()
      return null
    }
    const g = glow ?? this.scene.add.sprite(s.x, s.y, s.texture.key).setTintFill(look.color).setAlpha(look.alpha)
    if (g.texture.key !== s.texture.key) g.setTexture(s.texture.key)
    g.setFrame(s.frame.name).setPosition(s.x, s.y).setOrigin(s.originX, s.originY).setScale(s.scaleX, s.scaleY).setFlipX(s.flipX).setDepth(s.depth + lift)
    return g
  }

  private dropFilms(enemy: Enemy): void {
    enemy.burnGlow?.destroy()
    enemy.burnGlow = null
    enemy.curseGlow?.destroy()
    enemy.curseGlow = null
    enemy.shieldGlow?.destroy()
    enemy.shieldGlow = null
    if (enemy.structure) enemy.sprite.x = enemy.structure.baseX
  }

  /** A rising damage number. Player hits pass `force` so they always show, even when the cap is reached. */
  floatNumber(x: number, y: number, amount: number, style: { color?: string; size?: number; prefix?: string; force?: boolean; pop?: boolean; label?: string } = {}): void {
    if (this.damageTexts >= MAX_DAMAGE_TEXTS && !style.force) return
    // once the boss is down, hits that land later (the same frame's other weapons, burn, structures) show no number (QA result 14)
    if (this.bossDefeated && !style.force) return
    this.damageTexts += 1
    const text = this.scene.add
      .text(x, y, style.label ?? `${style.prefix ?? ''}${Math.round(amount)}`, {
        fontFamily: 'GalmuriMono7',
        fontSize: `${style.size ?? 8}px`,
        color: style.color ?? '#ffffff',
        stroke: '#1a1c2c',
        strokeThickness: 2,
      })
      .setOrigin(0.5)
      .setDepth(DEPTH.text)
    if (style.pop) {
      text.setScale(1.8)
      this.scene.tweens.add({ targets: text, scale: 1, duration: 120, ease: 'Back.easeOut' })
    }
    this.scene.tweens.add({
      targets: text,
      y: y - 10,
      alpha: 0,
      delay: style.pop ? 120 : 0,
      duration: 450,
      onComplete: () => {
        text.destroy()
        this.damageTexts -= 1
        this.liveNumbers.delete(text)
      },
    })
    this.liveNumbers.add(text)
  }

  /** Numbers still floating when the boss falls fade out over `ms` (QA result 17: they hung over the kill). */
  private fadeNumbers(ms: number): void {
    for (const text of this.liveNumbers) {
      this.scene.tweens.killTweensOf(text)
      this.scene.tweens.add({
        targets: text,
        alpha: 0,
        duration: ms,
        onComplete: () => {
          text.destroy()
          this.damageTexts -= 1
        },
      })
    }
    this.liveNumbers.clear()
  }

  // --- projectiles, spins, effects -------------------------------------------

  addProjectile(p: Omit<Projectile, 'traveled' | 'returning' | 'hit'>): void {
    this.projectiles.push({ ...p, traveled: 0, returning: false, hit: new Set() })
  }

  addSpin(spin: Spin): void {
    this.spins.push(spin)
  }

  explode(x: number, y: number, damage: number, burn: { dps: number; duration: number } | null): void {
    for (const e of this.within({ x, y }, EXPLOSION_RADIUS)) this.damage(e, damage, burn, true, { color: COLORS.fire, from: { x, y }, knock: 1.3, sparks: 0 })
    this.playFx('fx_fire_burst', x, y, DEPTH.weaponFx)
  }

  private dropCoin(x: number, y: number, value: number): void {
    const sprite = this.scene.add.sprite(x, y, 'coin_anim_f0').play('coin_anim').setDepth(DEPTH.coin)
    this.coins.push({ sprite, value })
  }

  /**
   * A pickup worth `value` coins at (x, y), picked up and pulled in like a coin (dungeon chests): a spinning coin, or
   * a still image of `texture` (the chest's gem). Returns its sprite for extra show (a twinkle tween is killed on pickup).
   */
  dropLoot(x: number, y: number, value: number, texture: string | null = null): Phaser.GameObjects.Sprite {
    if (!texture) {
      this.dropCoin(x, y, value)
      const last = this.coins[this.coins.length - 1]
      if (!last) throw new Error('coin not dropped')
      return last.sprite
    }
    const sprite = this.scene.add.sprite(x, y, texture).setDepth(DEPTH.coin)
    this.coins.push({ sprite, value })
    return sprite
  }

  /** Picks up every coin left on the field (end of a cleared round). */
  collectAll(): void {
    for (const c of this.coins) {
      this.collected += c.value
      this.scene.tweens.killTweensOf(c.sprite)
      c.sprite.destroy()
    }
    this.coins.length = 0
  }

  /** Stage gate: every remaining mob (structures stay) vanishes in a puff without rewards, and enemy shots go. */
  vanishMobs(): void {
    for (const e of [...this.enemies]) {
      if (e.structure) continue
      this.dropAim(e)
      this.playFx('fx_death_poof', e.sprite.x, e.sprite.y, DEPTH.weaponFx)
      this.removeEnemy(e)
    }
    for (const p of [...this.projectiles]) if (p.kind === 'bullet') this.removeProjectile(p)
    // and whatever the boss's attacks left on the field (QA result 16): globs, poison pools, boulders, burning ground
    this.clearBossHazards()
  }

  /** Spit globs and their marks, poison pools, embedded boulders, the big demon's burning ground. */
  private clearBossHazards(): void {
    this.burningGround = []
    this.burningGroundG?.clear()
    for (const gl of this.globs) {
      gl.tween.stop()
      gl.sprite.destroy()
    }
    this.globs.length = 0
    for (const sp of this.poolSprites) sp.destroy()
    this.poolSprites.length = 0
    this.pools = []
    for (const f of this.flights) {
      f.tween.stop()
      f.sprite.destroy()
      f.mark.destroy()
      f.shadow.destroy()
    }
    this.flights.length = 0
    for (const r of this.rubble) {
      this.scene.tweens.killTweensOf(r)
      r.destroy()
    }
    this.rubble.clear()
  }

  /** Removes every enemy and projectile without rewards (round over). */
  clear(): void {
    for (const g of this.trails.values()) g.destroy()
    this.trails.clear()
    this.structureBars?.clear()
    this.playerBurn = null
    this.clearBossHazards()
    for (const e of this.enemies) {
      this.dropTelegraph(e)
      this.dropFilms(e)
      e.sprite.destroy()
    }
    this.enemies.length = 0
    for (const p of this.projectiles) p.sprite.destroy()
    this.projectiles.length = 0
    for (const s of this.spins) s.hammer.destroy()
    this.spins.length = 0
    for (const g of this.flashes) g.destroy()
    this.flashes.clear()
    for (const fx of this.fxSprites) fx.destroy()
    this.fxSprites.clear()
  }

  // --- per-frame update -------------------------------------------------------

  /** `view` is the camera's world view; `heading` the player's move vector (enemies left behind reappear ahead). */
  update(dt: number, now: number, player: Point, view: ViewRect, heading: Point): void {
    this.lastPlayer = { x: player.x, y: player.y }
    this.now = now
    this.updatePools(dt)
    this.sparksThisFrame = 0
    this.deathsThisFrame = 0
    this.relocateStragglers(view, heading)
    this.tickBosses(dt, player)
    this.tickChargers(dt, player)
    this.moveEnemies(dt, player)
    this.tickEnemyStatus(dt, player)
    this.moveProjectiles(dt, player)
    this.updateSpins(now, player)
    this.updateCoins(dt, player)
    this.tickStructures(dt, player, view)
    this.tickFire(dt, player)
  }

  /** Sets the player alight (no stacking: the stronger burn, the longer time). */
  burnPlayer(dps: number, duration: number): void {
    this.playerBurn = applyPlayerBurn(this.playerBurn, dps, duration)
  }

  /** The player's burn ticks (an orange spark each), and the burning ground left by the big demon's fissure. */
  private tickFire(dt: number, player: Point): void {
    const feet = footPoint(player)
    this.burningGround = this.burningGround.filter((c) => (c.left -= dt) > 0)
    for (const c of this.burningGround) if (Math.hypot(feet.x - c.at.x, feet.y - c.at.y) <= FISSURE_RADIUS) this.burnPlayer(FISSURE_GROUND_BURN.dps, FISSURE_GROUND_BURN.duration)
    if (this.burningGround.length > 0 || this.burningGroundG) {
      this.burningGroundG ??= this.scene.add.graphics().setDepth(DEPTH.coin - 1)
      const g = this.burningGroundG.clear()
      for (const c of this.burningGround) {
        const a = Math.min(1, c.left / 0.5) * (0.35 + 0.15 * Math.sin(this.now * 18 + c.at.x))
        g.fillStyle(0xf77622, a).fillCircle(c.at.x, c.at.y, FISSURE_RADIUS).lineStyle(1, 0xfeae34, a).strokeCircle(c.at.x, c.at.y, FISSURE_RADIUS)
      }
    }
    const step = stepPlayerBurn(this.playerBurn, dt)
    this.playerBurn = step.burn
    if (step.damage <= 0) return
    this.spark(player.x, player.y, 0xf77622, 2)
    const taken = hurt(this.player, step.damage)
    if (taken > 0) this.onPlayerHit(taken, { x: player.x, y: player.y })
  }

  /** Structure kinds already hinted this run (game registry, so it outlives the round's scene; a new run clears it at wave 1). */
  private hintsSeen(): Set<StructureKind> {
    const key = 'structureHintsSeen'
    let seen = this.scene.registry.get(key) as Set<StructureKind> | undefined
    if (!seen || (!this.hintsReset && this.round.kind === 'wave' && this.round.index === 1)) {
      seen = new Set()
      this.scene.registry.set(key, seen)
    }
    this.hintsReset = true
    return seen
  }

  /** Structures: hit shake, cracks below half HP, and the HP bar above each (near the player or once damaged). */
  private tickStructures(dt: number, player: Point, view: ViewRect): void {
    this.structureBars ??= this.scene.add.graphics().setDepth(DEPTH.text - 1)
    const g = this.structureBars.clear()
    for (const e of this.enemies) {
      const look = e.structure
      if (!look || e.hp <= 0 || !e.sprite.active) continue
      const s = e.sprite
      if (look.shake > 0) look.shake = Math.max(0, look.shake - dt)
      s.x = look.baseX + structureShake(look.shake)
      if (look.damage) this.showDamage(e, look.damage)
      // the first structure of each kind seen in a run gets the blinking brackets once
      if (look.hint === null && inView(s, view)) {
        const seen = this.hintsSeen()
        look.hint = seen.has(look.kind) ? -1 : 0
        seen.add(look.kind)
      }
      if (look.hint !== null && look.hint >= 0) {
        if (structureHintLit(look.hint)) {
          g.lineStyle(1, 0xffffff, 1)
          for (const line of hintBrackets({ x: look.baseX, y: s.y }, s.displayWidth, s.displayHeight)) g.strokePoints(line)
        }
        look.hint += dt
      }
      if (!structureBarShown(e.hp, e.stats.maxHp, s, player)) continue
      const bar = structureBar(look.baseX, s.y - s.displayHeight / 2, s.displayWidth, e.hp, e.stats.maxHp)
      g.fillStyle(0x222222, 1).fillRect(bar.x - 1, bar.y - 1, bar.w + 2, bar.h + 2)
      g.fillStyle(0x5a5a5a, 1).fillRect(bar.x, bar.y, bar.w, bar.h)
      g.fillStyle(0xff5b5b, 1).fillRect(bar.x, bar.y, bar.fill, 1)
      g.fillStyle(0xe43b44, 1).fillRect(bar.x, bar.y + 1, bar.fill, bar.h - 1)
    }
  }

  private relocateStragglers(view: ViewRect, heading: Point): void {
    for (const e of this.enemies) {
      if (!isFarFromView(e.sprite, view)) continue
      if (e.telegraph || e.structure) continue // its warning is drawn where it stands; structures stay put
      const p = this.spawnPoint(view, sideAhead(heading))
      e.sprite.setPosition(p.x, p.y)
    }
  }

  private moveEnemies(dt: number, player: Point): void {
    const cell = 16
    const buckets = new Map<string, Enemy[]>()
    const key = (x: number, y: number) => `${Math.floor(x / cell)},${Math.floor(y / cell)}`
    const mobs = this.enemies.filter((e) => !e.structure)
    for (const e of mobs) {
      const k = key(e.sprite.x, e.sprite.y)
      const list = buckets.get(k)
      if (list) list.push(e)
      else buckets.set(k, [e])
    }
    for (const e of mobs) {
      const s = e.sprite
      let dx = player.x - s.x
      let dy = player.y - s.y
      const d = Math.hypot(dx, dy) || 1
      let dir = 1
      if ((e.stats.ranged || e.stats.support) && d < NECROMANCER_KEEP_DISTANCE) dir = -0.6
      // chort charge (hell): it stands while warning and rushes along its locked lane
      const rush = e.charge?.mode === 'rush' ? e.charge.dir : null
      const charging = (!!e.ai && isCharging(e.ai) && !!e.aim) || !!rush
      // warcry and war drum haste; a charge keeps its warned lane length
      let speed = e.stats.speed * (charging ? 1 : hasteMult(e.haste, this.now))
      if (e.charge?.mode === 'warn') speed = 0
      else if (rush) {
        dx = rush.x
        dy = rush.y
        speed = CHORT_CHARGE.speed
      }
      if (e.ai) {
        // Bosses stand still while warning and recovering (and breathing fire), rush during a charge, and move faster when enraged.
        if (e.ai.mode === 'telegraph' || e.ai.mode === 'recover' || (e.ai.mode === 'act' && e.ai.attack === 'flameBreath')) speed = 0
        else if (spinning(e)) speed = SPIN_SLASH_SPEED
        else if (charging && e.aim) {
          dx = e.aim.x
          dy = e.aim.y
          speed = BOSS_CHARGE_SPEED
        }
        if (e.ai.enraged) speed *= BOSS_ENRAGED_SPEED
      }
      const len = charging ? 1 : d
      dx = (dx / len) * speed * dir
      dy = (dy / len) * speed * dir
      const planted = (!!e.ai && (e.ai.mode === 'telegraph' || e.ai.mode === 'recover')) || e.charge?.mode === 'warn'
      // soft separation from neighbours in the 3x3 bucket block; a charging boss ploughs through
      // (it is never pushed back) and mobs in its lane are shoved aside harder
      const cx = Math.floor(s.x / cell)
      const cy = Math.floor(s.y / cell)
      for (let ox = -1; ox <= 1; ox++) {
        for (let oy = -1; oy <= 1; oy++) {
          for (const o of buckets.get(`${cx + ox},${cy + oy}`) ?? []) {
            if (o === e || planted || charging) continue
            const sx = s.x - o.sprite.x
            const sy = s.y - o.sprite.y
            const sd = Math.hypot(sx, sy)
            const min = ENEMY_SEPARATION * Math.max(1, (e.radius + o.radius) / (2 * ENEMY_RADIUS))
            if (sd > 0 && sd < min) {
              const shove = o.ai && isCharging(o.ai) ? CHARGE_SHOVE : 8
              dx += (sx / sd) * (min - sd) * shove
              dy += (sy / sd) * (min - sd) * shove
            }
          }
        }
      }
      const pushed = planted ? { knock: NO_KNOCK, dx: 0, dy: 0 } : stepKnock(e.knock, dt)
      e.knock = pushed.knock
      s.x += dx * dt + pushed.dx
      s.y += dy * dt + pushed.dy
      // props block everyone, bosses too (a charge slides along the edge instead of passing through); not mid-jump
      if (!e.jump) {
        const near = this.obstaclesNear(s.x, s.y, e.radius)
        if (near.length > 0) {
          const out = pushOut(s, e.radius, near)
          s.setPosition(out.x, out.y)
        }
      }
      // a charging boss faces its lane (it may run past the player); a cleaving one faces its locked circle
      const cleaving = !!e.ai && e.ai.attack === 'cleave' && e.ai.mode !== 'chase' && !!e.aim
      // the skeleton king faces his locked spike line; the spin frames turn on their own (never mirrored)
      const spiking = !!e.ai && e.ai.attack === 'boneSpikes' && e.ai.mode !== 'chase' && !!e.aim
      // the big demon faces the side of his mouth from the breath warning to the end of the jet
      const breathing = !!e.ai && e.ai.attack === 'flameBreath' && e.ai.mode !== 'chase' && !!e.demon
      if (spinning(e)) s.setFlipX(false)
      else if (breathing) s.setFlipX(e.demon?.breathFlip ?? false)
      else if (rush || e.charge?.mode === 'warn') s.setFlipX((e.charge?.dir?.x ?? 0) < 0)
      else s.setFlipX((charging || spiking) && e.aim ? e.aim.x < 0 : cleaving && e.aim ? e.aim.x < s.x : player.x < s.x)
      // bosses are drawn big around their centre: sort them by their feet, like props sort by their base
      s.setDepth(entityDepth(e.jump ? e.jump.shadow.y : s.y + (e.stats.boss ? e.radius : 0)))
      if (charging && e.aim && CHARGE_DUST.has(e.stats.id)) {
        e.dustTimer -= dt
        if (e.dustTimer <= 0) {
          e.dustTimer = CHARGE_DUST_GAP
          this.playFx('fx_death_poof', s.x - e.aim.x * e.radius * 0.8, s.y + e.radius - e.aim.y * e.radius * 0.8, DEPTH.coin - 2)
        }
      } else e.dustTimer = 0
      if (!e.jump && dist2(s, player) < (PLAYER_RADIUS + e.radius) ** 2) {
        const taken = hurt(this.player, e.stats.damage)
        if (taken > 0) this.onPlayerHit(taken, { x: s.x, y: s.y })
      }
    }
  }

  /**
   * Chort chargers (hell spec §0): within range they warn (body flashes red, the lane drawn and a bot danger lane), rush
   * along it, then cool down. The lane and zones go when the rush ends.
   */
  private tickChargers(dt: number, player: Point): void {
    for (const e of this.enemies) {
      if (!e.charge || e.hp <= 0) continue
      const s = e.sprite
      const before = e.charge.mode
      const step = stepCharge(e.charge, dt, { x: player.x - s.x, y: player.y - s.y }, CHARGE_LEGS[e.stats.id] ?? 1)
      e.charge = step.state
      const dir = e.charge.dir
      if (step.warned && dir) {
        this.dropTelegraph(e)
        const len = chargeLaneLength(e.radius)
        const g = this.scene.add.graphics().setDepth(DEPTH.coin - 1)
        g.lineStyle(e.radius * 1.6, 0xe43b44, 0.3).lineBetween(s.x, s.y, s.x + dir.x * len, s.y + dir.y * len)
        e.telegraph = g
        const steps = Math.ceil(len / e.radius)
        for (let i = 0; i <= steps; i++) e.zones.push({ x: s.x + (dir.x * len * i) / steps, y: s.y + (dir.y * len * i) / steps, r: e.radius + PLAYER_RADIUS })
      }
      if (e.charge.mode === 'warn') {
        if (Math.floor(this.now * 12) % 2 === 0) s.setTint(0xff5b5b)
        else this.restTint(e)
      } else if (before === 'warn') this.restTint(e)
      if (before === 'rush' && e.charge.mode !== 'rush' && e.charge.mode !== 'warn') this.dropTelegraph(e)
    }
  }

  private tickEnemyStatus(dt: number, player: Point): void {
    for (const e of [...this.enemies]) {
      if (e.burn) {
        const r = tickBurn(e.burn, dt)
        e.burn = r.burn
        const n = tickBurnNumber(e.burnNumber, r.damage, dt, r.burn !== null)
        e.burnNumber = n.ticker
        if (n.show !== null && n.show >= 0.5) {
          this.floatNumber(e.sprite.x, e.sprite.y - 10 * e.baseScale, n.show, BURN_NUMBER_STYLE)
          this.spark(e.sprite.x, e.sprite.y, COLORS.fire, 2)
        }
        if (r.damage > 0) this.damage(e, r.damage, null, false)
        if (e.hp <= 0) continue
      }
      this.syncFilms(e)
      if (e.stats.support) {
        this.castShield(e, dt)
        continue
      }
      if (!e.stats.ranged) continue
      if (e.aimShot) {
        this.tickAim(e, e.aimShot, dt)
        continue
      }
      e.fireTimer -= dt
      if (e.fireTimer > 0) continue
      e.fireTimer = NECROMANCER_FIRE_EVERY
      const d = Math.hypot(player.x - e.sprite.x, player.y - e.sprite.y) || 1
      const ux = (player.x - e.sprite.x) / d
      const uy = (player.y - e.sprite.y) / d
      if (of(ENEMY_AIMED_SHOT, e)) this.startAim(e, ux, uy)
      else this.enemyBullet(e, ux, uy)
    }
  }

  /** Support shaman: every SHIELD_EVERY s it shields the nearest unshielded allies around it (waits while nobody is in reach). */
  private castShield(e: Enemy, dt: number): void {
    e.fireTimer -= dt
    if (e.fireTimer > 0) return
    const mobs = this.enemies.filter((o) => !o.structure && o.hp > 0)
    const cands = mobs.map((o) => ({ x: o.sprite.x, y: o.sprite.y, shielded: o.shield > 0, boss: o.stats.boss }))
    const self = cands[mobs.indexOf(e)]
    const picks = self ? pickShieldTargets(self, cands, SHIELD_TARGETS, SHIELD_RADIUS) : []
    if (picks.length === 0) {
      e.fireTimer = SHIELD_RETRY
      return
    }
    e.fireTimer = SHIELD_EVERY
    const amount = SHIELD_ABSORB * this.hpMult
    for (const i of picks) {
      const t = mobs[i]
      if (!t) continue
      t.shield = amount
      t.shieldUntil = this.now + SHIELD_DURATION
      this.shieldLine(e.sprite, t.sprite)
    }
  }

  /** A short cyan line and flash from the shaman to a shielded ally. */
  private shieldLine(from: Point, to: Point): void {
    const g = this.scene.add.graphics().setDepth(DEPTH.weaponFx)
    g.lineStyle(1, SHIELD_LINE, 0.9).lineBetween(from.x, from.y, to.x, to.y).fillStyle(SHIELD_LINE, 0.6).fillCircle(to.x, to.y, 5)
    this.fadeOut(g, 220)
  }

  /** An imp's summon ring flashing at `p` and fading over `ms` (the big demon's summon mark, on the floor). */
  summonMark(p: Point, ms: number): void {
    const g = this.scene.add.graphics().setDepth(DEPTH.coin - 1)
    g.fillStyle(IMP_RING.fill, 0.55).fillCircle(p.x, p.y, IMP_FLAME_RADIUS).lineStyle(1, IMP_RING.rim, 1).strokeCircle(p.x, p.y, IMP_FLAME_RADIUS)
    this.fadeOut(g, ms)
  }

  /** Fades a short-lived drawing out over `ms` and destroys it. */
  private fadeOut(g: Phaser.GameObjects.Graphics, ms: number): void {
    this.flashes.add(g)
    this.scene.tweens.add({
      targets: g,
      alpha: 0,
      duration: ms,
      onComplete: () => {
        this.flashes.delete(g)
        g.destroy()
      },
    })
  }

  /** Aimed shot: the shooting frame and a thin red line along the locked direction. */
  private startAim(e: Enemy, ux: number, uy: number): void {
    const aim: AimShot = { dir: { x: ux, y: uy }, left: of(ENEMY_AIMED_SHOT, e)?.aim ?? ARCHER_AIM_TIME, line: this.scene.add.graphics().setDepth(DEPTH.coin - 1) }
    e.aimShot = aim
    const frame = of(ENEMY_AIMED_SHOT, e)?.frame
    if (frame && this.scene.textures.exists(frame)) e.sprite.stop().setTexture(frame)
    this.drawAim(e, aim)
  }

  private drawAim(e: Enemy, aim: AimShot): void {
    const s = e.sprite
    aim.line.clear().lineStyle(1, 0xe43b44, 0.85).lineBetween(s.x, s.y, s.x + aim.dir.x * AIM_LINE_LENGTH, s.y + aim.dir.y * AIM_LINE_LENGTH)
  }

  /** The line follows the shooter (direction locked); when the aim runs out the arrow flies along it. */
  private tickAim(e: Enemy, aim: AimShot, dt: number): void {
    aim.left -= dt
    if (aim.left > 0) {
      this.drawAim(e, aim)
      return
    }
    this.dropAim(e)
    this.enemyArrow(e, aim.dir.x, aim.dir.y)
    this.scene.time.delayedCall(SHOOT_FRAME_HOLD * 1000, () => {
      if (e.sprite.active && e.hp > 0 && !e.aimShot) e.sprite.play(artOf(e).anim)
    })
  }

  private dropAim(e: Enemy): void {
    e.aimShot?.line.destroy()
    e.aimShot = null
  }

  // --- boss attacks ------------------------------------------------------------

  private tickBosses(dt: number, player: Point): void {
    for (const e of this.enemies) {
      if (!e.ai) continue
      const step = stepBossAi(e.ai, dt, Math.max(0, e.hp) / e.stats.maxHp, of(BOSS_ATTACKS, e) ?? [])
      e.ai = step.state
      if (e.spiral) {
        const sp = stepSpiral(e.spiral, dt)
        e.spiral = sp.state
        if (sp.fire !== null) for (const a of bulletAngles('spiral', 0, sp.fire)) this.enemyBullet(e, Math.cos(a), Math.sin(a))
      }
      if (e.quake) this.stepQuake(e, e.quake, dt, player)
      if (e.king?.spikes) this.stepSpikes(e, e.king, e.king.spikes, dt, player)
      if (e.king?.spin) this.stepSpin(e, e.king, e.king.spin, dt, player)
      if (e.demon?.breath) this.stepBreath(e, e.demon, e.demon.breath, dt, player)
      if (e.demon?.fissure) this.stepFissure(e, e.demon, e.demon.fissure, dt, player)
      if (step.enraged) this.enrage(e)
      if (step.warn) this.warn(e, step.warn, player)
      else if (e.ai.mode === 'telegraph' && e.ai.attack === 'slam') {
        this.trackSlam(e, player)
        this.poseSlam(e)
      } else if (e.ai.mode === 'telegraph' && e.ai.attack === 'warcry') this.poseWarcry(e)
      else if (e.ai.mode === 'telegraph' && e.ai.attack === 'leap') this.poseLeap(e)
      if (step.fire) this.fire(e, step.fire, player)
      this.syncPose(e)
    }
  }

  /** Holds the boss's pose frame for its attack state (slam, jump, charge, roar, cleave), back to the run animation after. */
  private syncPose(e: Enemy): void {
    if (this.syncAttackAnim(e)) return
    const frames = of(ENEMY_POSE_FRAMES, e)
    if (!frames || !e.ai || e.hp <= 0 || !e.sprite.active) return
    const pose = bossPose(e.ai)
    // the skeleton king rocks while he staggers after the spin
    const angle = pose === 'stagger' ? Math.sin(e.ai.timer * STAGGER_WOBBLE.rate) * STAGGER_WOBBLE.deg : 0
    if (e.sprite.angle !== angle) e.sprite.setAngle(angle)
    // while it rushes along the lane a boss with a rush loop plays it; while it aims it holds the charge frame. Pose
    // loops (the king's spin) play the same way, on the default origin.
    const rush = (pose === 'charge' && isCharging(e.ai) ? of(ENEMY_RUSH_ANIM, e)?.key : undefined) ?? (pose ? of(ENEMY_POSE_ANIMS, e)?.[pose] : undefined)
    const frame = rush ?? (pose ? (frames[pose] ?? (pose === 'jump' ? frames.slam : null) ?? null) : null)
    if (frame === e.pose) return
    e.pose = frame
    const origin = artOf(e).origin ?? [0.5, 0.5]
    if (rush) e.sprite.play(rush)
    else if (frame) e.sprite.stop().setTexture(frame)
    else e.sprite.play(artOf(e).anim)
    e.sprite.setOrigin(origin[0], origin[1])
  }

  /**
   * A boss whose attacks are short animations (ENEMY_ATTACK_ANIMS): through an attack, the frame `attackStep` gives for
   * the time since its warning started, on that frame's own canvas and feet pivot, with its trail behind; once the frames
   * have run out the idle loop until it chases, then the run. Returns false for other bosses.
   */
  private syncAttackAnim(e: Enemy): boolean {
    const table = of(ENEMY_ATTACK_ANIMS, e)
    if (!table || !e.ai || e.hp <= 0 || !e.sprite.active) return Boolean(table)
    const ai = e.ai
    const s = e.sprite
    const key = ai.mode !== 'chase' && ai.attack ? table.attacks[ai.attack] : undefined
    const steps = key ? ORIGINAL_ANIMS[key]?.steps : undefined
    const spec = ai.attack ? OGRE_ATTACK_ANIMS[ai.attack] : undefined
    let step = -1
    if (key && steps && spec) {
      const clock = attackClock(ai)
      step = attackStep(steps, attackStarts(steps, spec, clock), clock.t)
    }
    const frame = key && step >= 0 ? `${key}_${step}` : ai.mode === 'chase' ? null : table.idle
    this.syncTrail(e, table.trail && ai.attack === table.trail.attack && ai.mode !== 'chase' ? table.trail.anim : null, step, table.feet)
    if (frame === e.pose) return true
    e.pose = frame
    const at = key && step >= 0 ? steps?.[step] : undefined
    if (at && frame) {
      const origin = stepOrigin(at, table.feet)
      s.stop().setTexture(frame).setOrigin(origin[0], origin[1])
      return true
    }
    s.play(frame ?? artOf(e).anim)
    const origin = artOf(e).origin ?? [0.5, 0.5]
    s.setOrigin(origin[0], origin[1])
    return true
  }

  /** The trail frame tied to body frame `step` (behind the body, on its own canvas and feet pivot), else none. */
  private syncTrail(e: Enemy, anim: string | null, step: number, feet: number): void {
    const steps = anim ? ORIGINAL_ANIMS[anim]?.steps : undefined
    const j = steps ? steps.findIndex((t) => t.with === step) : -1
    const at = j >= 0 ? steps?.[j] : undefined
    const s = e.sprite
    let g = this.trails.get(e)
    if (!at || !anim) {
      g?.setVisible(false)
      return
    }
    const key = `${anim}_${j}`
    if (!g) {
      g = this.scene.add.image(s.x, s.y, key)
      this.trails.set(e, g)
    }
    const origin = stepOrigin(at, feet)
    g.setTexture(key).setOrigin(origin[0], origin[1]).setPosition(s.x, s.y).setScale(s.scaleX, s.scaleY).setFlipX(s.flipX).setDepth(s.depth - 0.01).setVisible(true)
  }

  private dropTrail(e: Enemy): void {
    this.trails.get(e)?.destroy()
    this.trails.delete(e)
  }

  /** Slam warning: the mark follows the player, then locks in place with a stronger look. */
  private trackSlam(e: Enemy, player: Point): void {
    const g = e.telegraph
    if (!g || !e.ai) return
    if (slamTracking(e.ai)) {
      g.setPosition(player.x, player.y)
      e.aim = { x: player.x, y: player.y }
      e.zones = [{ x: player.x, y: player.y, r: BOSS_SLAM_RADIUS + PLAYER_RADIUS }]
    } else if (!e.slamLocked) {
      this.markSlam(e, g, { x: g.x, y: g.y }, true)
    }
  }

  /** Crouch while the mark tracks, then arc through the air to the marked spot until the slam fires. */
  private poseSlam(e: Enemy): void {
    const ai = e.ai
    if (!ai || ai.attack !== 'slam') return
    const s = e.sprite
    if (slamTracking(ai)) {
      const c = Math.min(1, Math.max(0, 1 - (ai.timer - slamLockTime(ai.enraged)) / BOSS_TIMING.slamTrack))
      const k = c * c
      e.posed = true
      s.setScale(e.baseScale * (1 + (CROUCH_SCALE.x - 1) * k), e.baseScale * (1 + (CROUCH_SCALE.y - 1) * k))
      return
    }
    if (!e.slamLocked || !e.aim) return
    const to = { x: e.aim.x, y: e.aim.y - e.radius }
    if (!e.jump) {
      const shadow = this.scene.add.ellipse(s.x, s.y + e.radius, e.radius * 2, e.radius * 0.7, 0x000000, 0.35).setDepth(DEPTH.coin - 1)
      e.jump = { from: { x: s.x, y: s.y }, to, shadow }
    }
    const lock = slamLockTime(ai.enraged)
    const t = 1 - ai.timer / lock
    const pose = jumpPose(e.jump.from, to, t, JUMP_HEIGHT)
    s.setPosition(pose.x, pose.y - pose.lift)
    // Starts from the crouch, stretches while rising and settles back by the landing.
    const crouch = Math.max(0, 1 - t * 4)
    const stretch = 0.12 * Math.sin(Math.PI * Math.min(1, Math.max(0, t))) * (t < 0.5 ? 1 : 0.5)
    const sy = 1 + stretch + (CROUCH_SCALE.y - 1) * crouch
    const sx = 1 - stretch * 0.7 + (CROUCH_SCALE.x - 1) * crouch
    s.setScale(e.baseScale * sx, e.baseScale * sy)
    e.jump.shadow.setPosition(pose.x, pose.y + e.radius).setScale(pose.shadowScale)
    s.setDepth(entityDepth(pose.y + e.radius))
  }

  /** Warcry warning: the chief swells up (back to size when it fires, via endPose). */
  private poseWarcry(e: Enemy): void {
    const ai = e.ai
    if (!ai || e.jump) return
    const k = Math.min(1, Math.max(0, 1 - ai.timer / telegraphTime('warcry', ai.enraged)))
    e.posed = true
    e.sprite.setScale(e.baseScale * (1 + WARCRY_SWELL * k))
  }

  private endPose(e: Enemy): void {
    if (e.jump) {
      e.jump.shadow.destroy()
      e.jump = null
    }
    if (e.posed) {
      e.posed = false
      if (e.sprite.active && !e.squashing) e.sprite.setScale(e.baseScale)
    }
  }

  private markSlam(e: Enemy, g: Phaser.GameObjects.Graphics, at: Point, locked: boolean): void {
    e.aim = { x: at.x, y: at.y }
    e.zones = [{ x: at.x, y: at.y, r: BOSS_SLAM_RADIUS + PLAYER_RADIUS }]
    e.slamLocked = locked
    g.clear()
    if (locked) g.fillStyle(0xe43b44, 0.4).fillCircle(0, 0, BOSS_SLAM_RADIUS).lineStyle(3, 0xff5b5b, 1).strokeCircle(0, 0, BOSS_SLAM_RADIUS)
    else g.fillStyle(0xe43b44, 0.15).fillCircle(0, 0, BOSS_SLAM_RADIUS).lineStyle(1, 0xe43b44, 0.6).strokeCircle(0, 0, BOSS_SLAM_RADIUS)
  }

  private dropTelegraph(e: Enemy): void {
    e.zones = []
    this.endPose(e)
    this.dropAim(e)
    if (e.quake) {
      e.quake.g.destroy()
      e.quake = null
    }
    if (e.king) this.dropKingFx(e.king)
    if (e.demon) this.dropDemonFx(e.demon)
    if (!e.telegraph) return
    this.scene.tweens.killTweensOf(e.telegraph)
    e.telegraph.destroy()
    e.telegraph = null
  }

  private enrage(e: Enemy): void {
    e.sprite.setTint(ENRAGED_TINT)
    this.floatNumber(e.sprite.x, e.sprite.y - 20 * e.baseScale, 0, { label: '광폭화!', color: '#ef7d57', size: 14, force: true, pop: true })
    this.scene.cameras.main.shake(300, 0.008)
  }

  /** Locks the target and draws the warning on the ground (or a glow around the boss for bullet attacks). */
  private warn(e: Enemy, attack: BossAttack, player: Point): void {
    this.dropTelegraph(e)
    const g = this.scene.add.graphics().setDepth(DEPTH.coin - 1)
    const s = e.sprite
    if (attack === 'charge' || attack === 'chargeChain') {
      // a chained charge re-aims at the player before every leg, each with its own lane
      const d = Math.hypot(player.x - s.x, player.y - s.y) || 1
      e.aim = { x: (player.x - s.x) / d, y: (player.y - s.y) / d }
      const len = BOSS_CHARGE_SPEED * (e.ai?.enraged ? BOSS_ENRAGED_SPEED : 1) * BOSS_TIMING.charge + e.radius
      g.lineStyle(e.radius * 1.6, 0xe43b44, 0.3).lineBetween(s.x, s.y, s.x + e.aim.x * len, s.y + e.aim.y * len)
      const steps = Math.ceil(len / e.radius)
      for (let i = 0; i <= steps; i++) e.zones.push({ x: s.x + e.aim.x * (len * i) / steps, y: s.y + e.aim.y * (len * i) / steps, r: e.radius + PLAYER_RADIUS })
    } else if (attack === 'slam') {
      // Drawn around (0, 0) so the mark can follow the player until it locks (see trackSlam).
      g.setPosition(player.x, player.y)
      this.markSlam(e, g, player, false)
    } else if (attack === 'tongue') {
      // The lane starts at the mouth and aims from there; the boss stands still until it fires, so it stays valid.
      const m = mouthPoint(s, Math.round(e.baseScale), s.flipX)
      const d = Math.hypot(player.x - m.x, player.y - m.y) || 1
      e.aim = { x: (player.x - m.x) / d, y: (player.y - m.y) / d }
      e.tongueFrom = m
      g.lineStyle(TONGUE_HALF_WIDTH * 2, 0xe43b44, 0.3).lineBetween(m.x, m.y, m.x + e.aim.x * TONGUE_LENGTH, m.y + e.aim.y * TONGUE_LENGTH)
      const steps = Math.ceil(TONGUE_LENGTH / 10)
      for (let i = 0; i <= steps; i++) e.zones.push({ x: m.x + (e.aim.x * TONGUE_LENGTH * i) / steps, y: m.y + (e.aim.y * TONGUE_LENGTH * i) / steps, r: TONGUE_HALF_WIDTH + PLAYER_RADIUS })
    } else if (attack === 'spit') {
      // The target is locked to where the player stands now; the mark is drawn around (0, 0) at that spot.
      e.spitAt = { x: player.x, y: player.y }
      e.aim = null
      g.setPosition(player.x, player.y)
      g.fillStyle(0x3e5442, 0.3).fillEllipse(0, 0, SPIT_POOL.rx * 2, SPIT_POOL.ry * 2).lineStyle(2, 0x97da3f, 0.9).strokeEllipse(0, 0, SPIT_POOL.rx * 2, SPIT_POOL.ry * 2)
      e.zones.push({ x: player.x, y: player.y, r: SPIT_POOL.rx + PLAYER_RADIUS })
    } else if (attack === 'cleave') {
      // a circle in front of the chief, locked toward the player now; drawn like the locked slam mark
      const d = Math.hypot(player.x - s.x, player.y - s.y) || 1
      const area = cleaveArea(s, { x: (player.x - s.x) / d, y: (player.y - s.y) / d })
      e.aim = { x: area.x, y: area.y }
      g.fillStyle(0xe43b44, 0.4).fillCircle(area.x, area.y, area.r).lineStyle(3, 0xff5b5b, 1).strokeCircle(area.x, area.y, area.r)
      e.zones.push({ x: area.x, y: area.y, r: area.r + PLAYER_RADIUS })
    } else if (attack === 'warcry') {
      // ring warning around the chief, drawn like the slam mark
      e.aim = null
      g.fillStyle(0xe43b44, 0.15).fillCircle(s.x, s.y, WARCRY_RADIUS).lineStyle(2, 0xe43b44, 0.8).strokeCircle(s.x, s.y, WARCRY_RADIUS)
      e.zones.push({ x: s.x, y: s.y, r: WARCRY_RADIUS })
    } else if (attack === 'quake') {
      // three faint ground bands around the ogre's feet; they go off inside → out once it fires (stepQuake)
      e.aim = { x: s.x, y: s.y + e.radius }
      this.drawQuake(g, e.aim, 0, 0.12, 0.6)
      e.zones = quakeZones(e.aim, 0, PLAYER_RADIUS)
    } else if (attack === 'hammerSwing') {
      // the circle the hammer sweeps round the ogre's feet
      e.aim = { x: s.x, y: s.y + e.radius }
      g.fillStyle(0xe43b44, 0.25).fillCircle(e.aim.x, e.aim.y, HAMMER_SWING_RADIUS).lineStyle(2, 0xff5b5b, 0.9).strokeCircle(e.aim.x, e.aim.y, HAMMER_SWING_RADIUS)
      e.zones.push({ x: e.aim.x, y: e.aim.y, r: HAMMER_SWING_RADIUS + PLAYER_RADIUS })
    } else if (attack === 'boulder') {
      // the landing circle is locked on the player now
      e.aim = null
      e.boulderAt = { x: player.x, y: player.y }
      this.markBoulder(g, e.boulderAt)
      e.zones.push({ x: player.x, y: player.y, r: BOULDER_RADIUS + PLAYER_RADIUS })
    } else if (attack === 'boneSpikes') {
      // a line of cells from the king toward the player (direction locked now), drawn on the ground
      const d = Math.hypot(player.x - s.x, player.y - s.y) || 1
      e.aim = { x: (player.x - s.x) / d, y: (player.y - s.y) / d }
      const cells = boneSpikeCells(s, e.aim)
      this.kingOf(e).spikeCells = cells
      this.drawSpikeCells(g, cells, 0, 0.25, 0.9)
      e.zones = boneSpikeZones(cells, 0, PLAYER_RADIUS)
    } else if (attack === 'spinSlash') {
      // the circle the spinning blade sweeps, round the king (it follows him once he spins)
      e.aim = null
      g.fillStyle(0xe43b44, 0.2).fillCircle(s.x, s.y, SPIN_SLASH_RADIUS).lineStyle(2, 0xff5b5b, 0.9).strokeCircle(s.x, s.y, SPIN_SLASH_RADIUS)
      e.zones = [spinSlashZone(s, PLAYER_RADIUS)]
    } else if (attack === 'flameBreath') {
      // a straight jet from the mouth, locked toward the player now (the side he faces picks the mouth)
      const demon = this.demonOf(e)
      demon.breathFlip = player.x < s.x
      const line = breathLine(s, demon.breathFlip, player)
      demon.breathAt = line
      e.aim = line.dir
      this.drawBreathLine(g, line, 0xe43b44, 0.3, 0xff5b5b)
      e.zones = breathZones(line, PLAYER_RADIUS)
    } else if (attack === 'lavaFissure') {
      // a line of cells from the demon toward the player (direction locked now)
      const d = Math.hypot(player.x - s.x, player.y - s.y) || 1
      e.aim = { x: (player.x - s.x) / d, y: (player.y - s.y) / d }
      const cells = fissureCells(s, e.aim)
      this.demonOf(e).fissureCells = cells
      for (const c of cells) g.fillStyle(0xe43b44, 0.25).fillCircle(c.x, c.y, FISSURE_RADIUS).lineStyle(1, 0xff5b5b, 0.9).strokeCircle(c.x, c.y, FISSURE_RADIUS)
      e.zones = fissureZones(cells, 0, PLAYER_RADIUS)
    } else if (attack === 'leap') {
      // the landing circle is locked on the player now; he crouches, then jumps there (poseLeap)
      e.aim = { x: player.x, y: player.y }
      this.demonOf(e).leapAt = { x: player.x, y: player.y }
      g.fillStyle(0xe43b44, 0.3).fillCircle(player.x, player.y, LEAP_RADIUS).lineStyle(3, 0xff5b5b, 1).strokeCircle(player.x, player.y, LEAP_RADIUS)
      e.zones = [{ x: player.x, y: player.y, r: LEAP_RADIUS + PLAYER_RADIUS }]
    } else if (attack === 'impSummon') {
      // flame circles round the demon; imps stand up there when it fires
      e.aim = null
      const at = impPoints(s, this.rand() * Math.PI * 2)
      this.demonOf(e).impAt = at
      for (const p of at) g.fillStyle(IMP_RING.fill, 0.35).fillCircle(p.x, p.y, IMP_FLAME_RADIUS).lineStyle(1, IMP_RING.rim, 0.9).strokeCircle(p.x, p.y, IMP_FLAME_RADIUS)
      e.zones = at.map((p) => ({ x: p.x, y: p.y, r: IMP_FLAME_RADIUS + PLAYER_RADIUS }))
    } else if (attack === 'legion') {
      // bone hands claw up at the summon points round the king; soldiers stand there when it fires
      e.aim = null
      const king = this.kingOf(e)
      const at = legionPoints(s, this.rand() * Math.PI * 2)
      king.legionAt = at
      for (const p of at) {
        const y = p.y + BONE_HAND.drop
        g.fillStyle(0xe43b44, 0.2).fillCircle(p.x, y, LEGION_HAND_RADIUS)
        const hand = this.scene.add.sprite(p.x, y, 'bone_hand_0').setOrigin(BONE_HAND.origin[0], BONE_HAND.origin[1]).setDepth(entityDepth(y)).play('bone_hand')
        hand.chain('bone_hand_loop')
        king.hands.push(hand)
      }
      e.zones = legionZones(at, PLAYER_RADIUS)
    } else {
      e.aim = null
      g.fillStyle(0xffcd75, 0.25).fillCircle(s.x, s.y, e.radius * 1.6)
    }
    this.scene.tweens.add({ targets: g, alpha: 0.5, duration: 160, yoyo: true, repeat: -1 })
    e.telegraph = g
  }

  /** The tongue shoots out along its lane at once and draws back over TONGUE_PULL_TIME. */
  /** Shows the boss's open-mouth frame for as long as the tongue is out, then resumes its run animation. */
  private openMouth(e: Enemy, seconds = TONGUE_PULL_TIME): void {
    const frame = of(ENEMY_LASH_FRAME, e)
    if (!frame || !this.scene.textures.exists(frame)) return
    e.sprite.anims.stop()
    e.sprite.setTexture(frame)
    this.scene.time.delayedCall(seconds * 1000, () => {
      if (e.sprite.active && e.hp > 0) e.sprite.play(artOf(e).anim)
    })
  }

  private lashTongue(e: Enemy, mouth: Point, dir: Point): void {
    // Drawn in the frog's own pixel size (its art is scaled up), from the lane's start at its mouth.
    const cell = Math.max(1, Math.round(e.baseScale))
    // Aimed upward it would cross the frog's own face: draw it just behind the frog then, in front otherwise.
    const g = this.scene.add.graphics().setDepth(e.sprite.depth + (dir.y < 0 ? -0.5 : 0.5))
    const block = (x: number, y: number, w: number, h: number, color: number) => g.fillStyle(color, 1).fillRect(x, y, w * cell, h * cell)
    const draw = (len: number) => {
      g.clear()
      const cells = tongueCells(mouth, dir, len, cell)
      const tip = cells[cells.length - 1] ?? mouth
      const half = (TONGUE_TIP.length - 1) / 2 + 0.5
      const tipAt = (ch: string, color: number) =>
        TONGUE_TIP.forEach((row, ty) => [...row].forEach((c, tx) => c === ch && block(tip.x + (tx - half) * cell, tip.y + (ty - half) * cell, 1, 1, color)))
      // Outline first, then the body and highlight on top, so neighbouring blocks never cover each other's colour.
      const b = TONGUE_BODY_BLOCKS / 2
      for (const c of cells) block(c.x - (b + 1) * cell, c.y - (b + 1) * cell, TONGUE_BODY_BLOCKS + 2, TONGUE_BODY_BLOCKS + 2, TONGUE_COLORS.outline)
      tipAt('a', TONGUE_COLORS.outline)
      for (const c of cells) block(c.x - b * cell, c.y - b * cell, TONGUE_BODY_BLOCKS, TONGUE_BODY_BLOCKS, TONGUE_COLORS.body)
      for (const c of cells) block(c.x - b * cell, c.y - b * cell, 1, 1, TONGUE_COLORS.light)
      tipAt('r', TONGUE_COLORS.body)
      tipAt('l', TONGUE_COLORS.light)
    }
    draw(TONGUE_LENGTH)
    this.scene.tweens.addCounter({ from: TONGUE_LENGTH, to: 0, duration: TONGUE_PULL_TIME * 1000, ease: 'Quad.easeIn', onUpdate: (t) => draw(t.getValue() ?? 0), onComplete: () => g.destroy() })
  }

  private fire(e: Enemy, attack: BossAttack, player: Point): void {
    this.dropTelegraph(e)
    const s = e.sprite
    if (attack === 'slam' && e.aim) {
      const center = e.aim
      s.setPosition(center.x, center.y - e.radius) // already there after the jump; this only makes it exact
      this.playFx('fx_slam_land', center.x, center.y, DEPTH.coin - 2)
      this.scene.cameras.main.shake(180, 0.01)
      if (slamHits(center, player, PLAYER_RADIUS)) {
        const taken = hurt(this.player, e.stats.damage * BOSS_SLAM_DAMAGE)
        if (taken > 0) this.onPlayerHit(taken, center)
      }
      return
    }
    if (attack === 'tongue' && e.aim) {
      const from = e.tongueFrom ?? { x: s.x, y: s.y }
      e.tongueFrom = null
      this.lashTongue(e, from, e.aim)
      this.openMouth(e)
      if (tongueHits(from, e.aim, player, PLAYER_RADIUS)) {
        const taken = hurt(this.player, e.stats.damage * TONGUE_DAMAGE)
        if (taken > 0) this.onPlayerHit(taken, { x: s.x, y: s.y })
        if (shouldPull(from, e.aim, player, e.radius)) this.onPlayerPull(pullTarget(from, e.aim, e.radius))
      }
      return
    }
    if (attack === 'spit' && e.spitAt) {
      const target = e.spitAt
      e.spitAt = null
      this.spitPoison(e, target)
      return
    }
    if (attack === 'warcry') {
      this.warcry(e)
      return
    }
    if (attack === 'cleave' && e.aim) {
      const area = { x: e.aim.x, y: e.aim.y, r: CLEAVE_RADIUS }
      this.playFx('fx_slam_land', area.x, area.y, DEPTH.coin - 2)
      this.scene.cameras.main.shake(160, 0.01)
      if (cleaveHits(area, player, PLAYER_RADIUS)) {
        const taken = hurt(this.player, e.stats.damage * CLEAVE_DAMAGE)
        if (taken > 0) this.onPlayerHit(taken, { x: s.x, y: s.y })
      }
      return
    }
    if (attack === 'quake' && e.aim) {
      e.quake = { center: e.aim, t: 0, done: 0, g: this.scene.add.graphics().setDepth(DEPTH.coin - 1) }
      this.stepQuake(e, e.quake, 0, player)
      return
    }
    if (attack === 'hammerSwing' && e.aim) {
      const c = e.aim
      this.playFx('fx_hammer_swing', c.x, c.y, DEPTH.coin - 2)
      this.scene.cameras.main.shake(140, 0.01)
      if (hammerSwingHits(c, player, PLAYER_RADIUS)) {
        const taken = hurt(this.player, e.stats.damage * HAMMER_SWING_DAMAGE)
        if (taken > 0) this.onPlayerHit(taken, c)
        this.onPlayerKnock(knockFrom(c, player, HAMMER_SWING_KNOCK, false))
      }
      return
    }
    if (attack === 'boulder' && e.boulderAt) {
      const at = e.boulderAt
      e.boulderAt = null
      this.throwBoulder(e, at)
      return
    }
    if (attack === 'boneSpikes' && e.king?.spikeCells) {
      const cells = e.king.spikeCells
      e.king.spikeCells = null
      e.king.spikes = { cells, t: 0, done: 0, hit: false, g: this.scene.add.graphics().setDepth(DEPTH.coin - 1) }
      this.stepSpikes(e, e.king, e.king.spikes, 0, player)
      return
    }
    if (attack === 'spinSlash') {
      const king = this.kingOf(e)
      king.spin = { t: 0, ticks: 0, ring: this.scene.add.graphics().setDepth(DEPTH.coin - 1) }
      this.stepSpin(e, king, king.spin, 0, player)
      return
    }
    if (attack === 'flameBreath' && e.demon?.breathAt) {
      const line = e.demon.breathAt
      e.demon.breathAt = null
      // the approved pixelfx jet (`fx_flame_breath`, faces +x, pivot = the mouth), turned to the locked direction
      const fx = FX_ANIMS.fx_flame_breath
      const jet = fx
        ? this.scene.add.sprite(line.from.x, line.from.y, 'fx_flame_breath_0').setOrigin(fx.pivot[0] / fx.size[0], fx.pivot[1] / fx.size[1]).setRotation(Math.atan2(line.dir.y, line.dir.x)).setDepth(DEPTH.projectile - 1).play('fx_flame_breath')
        : null
      e.demon.breath = { line, t: 0, ticks: 0, g: this.scene.add.graphics().setDepth(DEPTH.coin - 1), fx: jet }
      this.stepBreath(e, e.demon, e.demon.breath, 0, player)
      return
    }
    if (attack === 'lavaFissure' && e.demon?.fissureCells) {
      const cells = e.demon.fissureCells
      e.demon.fissureCells = null
      e.demon.fissure = { cells, t: 0, done: 0, hit: false, g: this.scene.add.graphics().setDepth(DEPTH.coin - 1) }
      this.stepFissure(e, e.demon, e.demon.fissure, 0, player)
      return
    }
    if (attack === 'leap' && e.demon?.leapAt) {
      const at = e.demon.leapAt
      e.demon.leapAt = null
      s.setPosition(at.x, at.y - e.radius)
      this.playFx('fx_slam_land', at.x, at.y, DEPTH.coin - 2)
      this.scene.cameras.main.shake(220, 0.012)
      if (inCircle({ x: at.x, y: at.y, r: LEAP_RADIUS }, player, PLAYER_RADIUS)) {
        const taken = hurt(this.player, e.stats.damage * LEAP_DAMAGE)
        if (taken > 0) this.onPlayerHit(taken, at)
        this.onPlayerKnock(knockFrom(at, player, LEAP_KNOCK, false))
      }
      return
    }
    if (attack === 'impSummon' && e.demon?.impAt) {
      for (const p of e.demon.impAt) {
        this.playFx('fx_fire_burst', p.x, p.y, DEPTH.weaponFx)
        this.spawnEnemy('imp', p.x, p.y)
      }
      e.demon.impAt = null
      this.scene.cameras.main.shake(160, 0.006)
      return
    }
    if (attack === 'legion' && e.king?.legionAt) {
      this.raiseLegion(e.king, e.king.legionAt)
      e.king.legionAt = null
      return
    }
    if (attack === 'ring') for (const a of bulletAngles('ring', 0)) this.enemyBullet(e, Math.cos(a), Math.sin(a))
    else if (attack === 'fan') {
      const aim = Math.atan2(player.y - s.y, player.x - s.x)
      for (const a of bulletAngles('fan', aim)) this.enemyBullet(e, Math.cos(a), Math.sin(a))
    } else if (attack === 'spiral') {
      for (const a of bulletAngles('spiral', 0, 0)) this.enemyBullet(e, Math.cos(a), Math.sin(a))
      e.spiral = startSpiral()
    }
  }

  /** Warcry: goblins step out around the chief, then every enemy inside the ring (the new goblins too) speeds up. */
  private warcry(e: Enemy): void {
    const s = e.sprite
    const r = e.radius + WARCRY_SUMMON_GAP
    const turn = this.rand() * Math.PI * 2
    for (let i = 0; i < WARCRY_SUMMONS; i++) {
      const a = turn + (i / WARCRY_SUMMONS) * Math.PI * 2
      this.spawnEnemy('goblin', s.x + Math.cos(a) * r, s.y + Math.sin(a) * r)
    }
    this.hasteAround(s, WARCRY_RADIUS, 'warcry', this.now + WARCRY_HASTE_TIME)
    this.playFx('fx_warcry_shout', s.x, s.y, DEPTH.coin - 2)
    this.scene.cameras.main.shake(220, 0.008)
  }

  /** Quake bands from `from` outward as ground ellipse rings (filled, outer edge stroked). */
  private drawQuake(g: Phaser.GameObjects.Graphics, c: Point, from: number, fill: number, line: number): void {
    for (let i = from; i < QUAKE_BANDS.length; i++) {
      const { inner, outer } = quakeBand(i)
      g.fillStyle(0xe43b44, fill)
      this.fillBand(g, c, inner, outer)
      g.lineStyle(1, 0xe43b44, line).strokeEllipse(c.x, c.y, outer * 2, outer * 2 * QUAKE_SQUASH)
    }
  }

  /** Fills the ground ring between two radii (an ellipse when `inner` is 0). */
  private fillBand(g: Phaser.GameObjects.Graphics, c: Point, inner: number, outer: number): void {
    if (inner <= 0) {
      g.fillEllipse(c.x, c.y, outer * 2, outer * 2 * QUAKE_SQUASH)
      return
    }
    const n = 32
    const ring = (r: number, k: number) => ({ x: c.x + Math.cos((k / n) * Math.PI * 2) * r, y: c.y + Math.sin((k / n) * Math.PI * 2) * r * QUAKE_SQUASH })
    const points = [...Array.from({ length: n + 1 }, (_, k) => ring(outer, k)), ...Array.from({ length: n + 1 }, (_, k) => ring(inner, n - k))]
    g.fillPoints(points, true)
  }

  /** Detonates the quake's bands as they come due (a player inside a detonating band is hit), then redraws the rest. */
  private stepQuake(e: Enemy, q: NonNullable<Enemy['quake']>, dt: number, player: Point): void {
    q.t += dt
    const due = quakeSchedule(q.t)
    if (q.done >= due) return
    for (; q.done < due; q.done++) {
      const i = q.done
      this.playFx(QUAKE_BAND_FX[i] ?? '', q.center.x, q.center.y, DEPTH.coin - 2)
      this.scene.cameras.main.shake(110, 0.007)
      if (quakeBandAt(q.center, player) === i) {
        const taken = hurt(this.player, e.stats.damage * QUAKE_DAMAGE)
        if (taken > 0) this.onPlayerHit(taken, q.center)
      }
    }
    q.g.clear()
    this.drawQuake(q.g, q.center, q.done, 0.2, 0.8)
    e.zones = quakeZones(q.center, q.done, PLAYER_RADIUS)
    if (q.done >= QUAKE_BANDS.length) {
      q.g.destroy()
      e.quake = null
      e.zones = []
    }
  }

  // --- big demon ---------------------------------------------------------------

  private demonOf(e: Enemy): DemonState {
    e.demon ??= { breathAt: null, breathFlip: false, breath: null, fissureCells: null, fissure: null, leapAt: null, impAt: null }
    return e.demon
  }

  /** Ends the demon's running drawings (breath, fissure line); locked targets stay for `fire`. */
  private dropDemonFx(demon: DemonState): void {
    demon.breath?.g.destroy()
    demon.breath?.fx?.destroy()
    demon.breath = null
    demon.fissure?.g.destroy()
    demon.fissure = null
  }

  /** Flame breath while the demon stands (its `act`): a flickering fire circle, a hit check every BREATH_TICK s. */
  private stepBreath(e: Enemy, demon: DemonState, br: NonNullable<DemonState['breath']>, dt: number, player: Point): void {
    if (!e.ai || e.ai.mode !== 'act' || e.ai.attack !== 'flameBreath') {
      br.g.destroy()
      br.fx?.destroy()
      demon.breath = null
      e.zones = []
      return
    }
    br.t += dt
    const due = breathTicks(br.t)
    const l = br.line
    for (; br.ticks < due; br.ticks++) {
      if (!breathHits(l, player, PLAYER_RADIUS)) continue
      const taken = hurt(this.player, e.stats.damage * BREATH_DAMAGE)
      if (taken > 0) this.onPlayerHit(taken, l.from)
    }
    // a faint scorched band under the jet (the jet itself is the fx sprite; without it, a flickering orange band)
    if (br.fx) this.drawBreathLine(br.g.clear(), l, 0xe43b44, 0.12, 0xe43b44)
    else this.drawBreathLine(br.g.clear(), l, 0xf77622, 0.35 + 0.1 * Math.sin(br.t * 30), 0xfeae34)
    e.zones = breathZones(l, PLAYER_RADIUS)
  }

  /** The breath's band: filled `color` at `alpha`, rimmed with `rim`. */
  private drawBreathLine(g: Phaser.GameObjects.Graphics, l: BreathLine, color: number, alpha: number, rim: number): void {
    const to = { x: l.from.x + l.dir.x * l.length, y: l.from.y + l.dir.y * l.length }
    const n = { x: -l.dir.y * l.halfWidth, y: l.dir.x * l.halfWidth }
    const pts = [
      { x: l.from.x + n.x, y: l.from.y + n.y },
      { x: to.x + n.x, y: to.y + n.y },
      { x: to.x - n.x, y: to.y - n.y },
      { x: l.from.x - n.x, y: l.from.y - n.y },
    ]
    g.fillStyle(color, alpha).fillPoints(pts, true).lineStyle(1, rim, 0.9).strokePoints(pts, true)
  }

  /** Lava fissure: cells erupt nearest first (the cast hits at most once); each erupted cell burns on for FISSURE_BURN_TIME s. */
  private stepFissure(e: Enemy, demon: DemonState, fi: NonNullable<DemonState['fissure']>, dt: number, player: Point): void {
    fi.t += dt
    const due = fissureSchedule(fi.t)
    if (fi.done >= due) return
    for (; fi.done < due; fi.done++) {
      const c = fi.cells[fi.done]
      if (!c) continue
      this.playFx('fx_fire_burst', c.x, c.y, DEPTH.weaponFx)
      this.burningGround.push({ at: c, left: FISSURE_BURN_TIME })
      if (!fi.hit && inCircle({ x: c.x, y: c.y, r: FISSURE_RADIUS }, player, PLAYER_RADIUS)) {
        fi.hit = true
        const taken = hurt(this.player, e.stats.damage * FISSURE_DAMAGE)
        if (taken > 0) this.onPlayerHit(taken, c)
      }
    }
    this.scene.cameras.main.shake(60, 0.004)
    fi.g.clear()
    for (const c of fi.cells.slice(fi.done)) fi.g.fillStyle(0xe43b44, 0.35).fillCircle(c.x, c.y, FISSURE_RADIUS).lineStyle(1, 0xff5b5b, 1).strokeCircle(c.x, c.y, FISSURE_RADIUS)
    e.zones = fissureZones(fi.cells, fi.done, PLAYER_RADIUS)
    if (fi.done >= fi.cells.length) {
      fi.g.destroy()
      demon.fissure = null
      e.zones = []
    }
  }

  /** Leap warning: a crouch, then the jump arc onto the locked circle over the last `leapAir` s (no contact damage in the air). */
  private poseLeap(e: Enemy): void {
    const ai = e.ai
    const at = e.demon?.leapAt
    if (!ai || !at) return
    const s = e.sprite
    const air = BIG_DEMON_TIMING.leapAir
    // the crouch is its own pose frame (`leapCrouch`); the jump arc starts for the last `leapAir` s
    if (ai.timer > air) return
    const to = { x: at.x, y: at.y - e.radius }
    if (!e.jump) {
      const shadow = this.scene.add.ellipse(s.x, s.y + e.radius, e.radius * 2, e.radius * 0.7, 0x000000, 0.35).setDepth(DEPTH.coin - 1)
      e.jump = { from: { x: s.x, y: s.y }, to, shadow }
    }
    const t = 1 - ai.timer / air
    const pose = jumpPose(e.jump.from, to, t, JUMP_HEIGHT)
    s.setPosition(pose.x, pose.y - pose.lift)
    s.setScale(e.baseScale)
    e.jump.shadow.setPosition(pose.x, pose.y + e.radius).setScale(pose.shadowScale)
    s.setDepth(entityDepth(pose.y + e.radius))
  }

  // --- skeleton king -----------------------------------------------------------

  private kingOf(e: Enemy): KingState {
    e.king ??= { spikeCells: null, spikes: null, spin: null, legionAt: null, hands: [], legionCasts: 0 }
    return e.king
  }

  /** Ends the king's running skill drawings (spike line, spin ring, bone hands); locked targets stay for `fire`. */
  private dropKingFx(king: KingState): void {
    king.spikes?.g.destroy()
    king.spikes = null
    king.spin?.ring.destroy()
    king.spin = null
    for (const h of king.hands) h.destroy()
    king.hands = []
  }

  /** The spike cells from `from` on: filled circles with a stroked rim. */
  private drawSpikeCells(g: Phaser.GameObjects.Graphics, cells: readonly Point[], from: number, fill: number, line: number): void {
    for (const c of cells.slice(from)) g.fillStyle(0xe43b44, fill).fillCircle(c.x, c.y, BONE_SPIKE_RADIUS).lineStyle(1, 0xff5b5b, line).strokeCircle(c.x, c.y, BONE_SPIKE_RADIUS)
  }

  /** Erupts the spike cells as they come due, nearest first (one spear each; the cast hits at most once), then redraws the rest. */
  private stepSpikes(e: Enemy, king: KingState, sp: NonNullable<KingState['spikes']>, dt: number, player: Point): void {
    sp.t += dt
    const due = boneSpikeSchedule(sp.t)
    if (sp.done >= due) return
    for (; sp.done < due; sp.done++) {
      const c = sp.cells[sp.done]
      if (!c) continue
      this.playFx('bone_spikes', c.x, c.y, entityDepth(c.y))
      if (!sp.hit && boneSpikeHits(c, player, PLAYER_RADIUS)) {
        sp.hit = true
        const taken = hurt(this.player, e.stats.damage * BONE_SPIKE_DAMAGE)
        if (taken > 0) this.onPlayerHit(taken, c)
      }
    }
    this.scene.cameras.main.shake(60, 0.004)
    sp.g.clear()
    this.drawSpikeCells(sp.g, sp.cells, sp.done, 0.35, 1)
    e.zones = boneSpikeZones(sp.cells, sp.done, PLAYER_RADIUS)
    if (sp.done >= sp.cells.length) {
      sp.g.destroy()
      king.spikes = null
      e.zones = []
    }
  }

  /** While the king spins (moving at the player, `moveEnemies`): a hit check every SPIN_SLASH_TICK s, the ring follows him. */
  private stepSpin(e: Enemy, king: KingState, spin: NonNullable<KingState['spin']>, dt: number, player: Point): void {
    if (!spinning(e)) {
      spin.ring.destroy()
      king.spin = null
      e.zones = []
      return
    }
    const s = e.sprite
    spin.t += dt
    const due = spinSlashTicks(spin.t)
    for (; spin.ticks < due; spin.ticks++) {
      if (!spinSlashHits(s, player, PLAYER_RADIUS)) continue
      const taken = hurt(this.player, e.stats.damage * SPIN_SLASH_DAMAGE)
      if (taken > 0) this.onPlayerHit(taken, { x: s.x, y: s.y })
    }
    spin.ring.clear().fillStyle(0xe43b44, 0.12).fillCircle(s.x, s.y, SPIN_SLASH_RADIUS).lineStyle(1, 0xff5b5b, 0.7).strokeCircle(s.x, s.y, SPIN_SLASH_RADIUS)
    e.zones = [spinSlashZone(s, PLAYER_RADIUS)]
  }

  /** Legion: a skeleton soldier stands at every point (the round's minion HP); from the second cast some are archers. */
  private raiseLegion(king: KingState, at: readonly Point[]): void {
    const roster = legionRoster(king.legionCasts)
    king.legionCasts += 1
    at.forEach((p, i) => {
      this.playFx('fx_death_poof', p.x, p.y, DEPTH.weaponFx)
      this.spawnEnemy(roster[i] ?? 'skeleton-soldier', p.x, p.y)
    })
    this.scene.cameras.main.shake(180, 0.006)
  }

  private markBoulder(g: Phaser.GameObjects.Graphics, at: Point): void {
    g.fillStyle(0xe43b44, 0.4).fillCircle(at.x, at.y, BOULDER_RADIUS).lineStyle(3, 0xff5b5b, 1).strokeCircle(at.x, at.y, BOULDER_RADIUS)
  }

  /**
   * The boulder flies in a straight line from where the `ogre_lift` pose holds it above the head to its locked circle (kept
   * drawn) in BOULDER_FLIGHT s, on the tilt frame nearest its flight angle (mirrored when thrown left), its shadow growing on
   * the landing point, then lands.
   */
  private throwBoulder(e: Enemy, at: Point): void {
    const s = e.sprite
    // the rock leaves the ogre's hands on its release frame: OGRE_ROCK_RELEASE from the feet pivot, mirrored when it faces left
    const table = of(ENEMY_ATTACK_ANIMS, e)
    const from = table ? rockReleasePoint(s, s.flipX, e.baseScale, table.feet) : { x: s.x, y: s.y + (BOULDER_ART.liftY - s.frame.height * s.originY) * s.scaleY }
    const mark = this.scene.add.graphics().setDepth(DEPTH.coin - 1)
    this.markBoulder(mark, at)
    const { shadow: sh } = BOULDER_ART
    const shadow = this.scene.add.graphics().setDepth(DEPTH.coin - 1).setPosition(at.x, at.y + sh.dy).setScale(sh.from)
    shadow.fillStyle(sh.color, sh.alpha).fillEllipse(0, 0, sh.w, sh.h)
    const tilt = boulderTilt(at.x - from.x, at.y - from.y)
    const sprite = this.scene.add.image(from.x, from.y, `${BOULDER_ART.tilt}_${tilt.frame}`)
      .setScale(BOULDER_ART.scale).setFlipX(tilt.flipX).setDepth(DEPTH.projectile)
    // the tween is assigned right below; its onComplete needs the record (same pattern as the spit glob)
    const flight = { sprite, mark, shadow, zone: { x: at.x, y: at.y, r: BOULDER_RADIUS + PLAYER_RADIUS }, tween: null as unknown as Phaser.Tweens.Tween }
    flight.tween = this.scene.tweens.addCounter({
      from: 0,
      to: 1,
      duration: BOULDER_FLIGHT * 1000,
      onUpdate: (t) => {
        const k = t.getValue() ?? 0
        sprite.setPosition(from.x + (at.x - from.x) * k, from.y + (at.y - from.y) * k)
        shadow.setScale(sh.from + (1 - sh.from) * k)
      },
      onComplete: () => {
        sprite.destroy()
        mark.destroy()
        shadow.destroy()
        this.flights.splice(this.flights.indexOf(flight), 1)
        this.landBoulder(e, at)
      },
    })
    this.flights.push(flight)
  }

  /**
   * Landing: impact, a hit on a player inside the circle, and the boulder sticks in its crater for BOULDER_EMBED_HOLD s,
   * shatters (`ogre_boulder_crumble` once) and fades out. It never blocks anything.
   */
  private landBoulder(e: Enemy, at: Point): void {
    const { pivot, size } = BOULDER_ART
    const rock = this.scene.add.sprite(at.x, at.y, BOULDER_ART.embedded)
      .setOrigin(pivot[0] / size[0], pivot[1] / size[1]).setScale(BOULDER_ART.scale).setDepth(entityDepth(at.y))
    this.rubble.add(rock)
    const done = (): void => {
      this.rubble.delete(rock)
      rock.destroy()
    }
    rock.once('animationcomplete', () => {
      this.scene.tweens.add({ targets: rock, alpha: 0, duration: BOULDER_FADE * 1000, onComplete: done })
    })
    this.scene.time.delayedCall(BOULDER_EMBED_HOLD * 1000, () => {
      if (rock.active) rock.play(BOULDER_ART.crumble)
    })
    this.playFx('fx_boulder_impact', at.x, at.y, DEPTH.coin - 2)
    this.scene.cameras.main.shake(150, 0.01)
    if (boulderHits(at, this.lastPlayer, PLAYER_RADIUS)) {
      const taken = hurt(this.player, e.stats.damage * BOULDER_DAMAGE)
      if (taken > 0) this.onPlayerHit(taken, at)
    }
  }

  /** The glob flies from the open mouth to `target` in SPIT_FLIGHT s, then lands as a pool (and hurts a player standing in it). */
  private spitPoison(e: Enemy, target: Point): void {
    const s = e.sprite
    const mouth = mouthPoint(s, Math.round(e.baseScale), s.flipX)
    this.openMouth(e, SPIT_FLIGHT)
    const sprite = this.scene.add.image(mouth.x, mouth.y, 'poison_glob').setScale(2).setDepth(DEPTH.projectile)
    const glob = { sprite, tween: null as unknown as Phaser.Tweens.Tween }
    glob.tween = this.scene.tweens.addCounter({
      from: 0,
      to: 1,
      duration: SPIT_FLIGHT * 1000,
      onUpdate: (t) => {
        const at = spitArc(mouth, target, t.getValue() ?? 0)
        sprite.setPosition(at.x, at.y)
      },
      onComplete: () => {
        sprite.destroy()
        this.globs.splice(this.globs.indexOf(glob), 1)
        this.landPoison(e, target)
      },
    })
    this.globs.push(glob)
  }

  private landPoison(e: Enemy, target: Point): void {
    this.pools = addPool(this.pools, target, e.stats.damage * POISON_TICK_DAMAGE)
    const pool = FX_ANIMS['fx_poison_pool']
    if (pool) {
      const sprite = this.scene.add.sprite(target.x, target.y, 'fx_poison_pool_0').setOrigin(pool.pivot[0] / pool.size[0], pool.pivot[1] / pool.size[1]).setDepth(DEPTH.puddle)
      sprite.play({ key: 'fx_poison_pool', startFrame: this.pools.length % pool.frames })
      this.poolSprites.push(sprite)
    }
    this.trimPoolSprites()
    this.playFx('fx_poison_splash', target.x, target.y, DEPTH.coin - 2)
    const feet = footPoint(this.lastPlayer)
    const inside = ((feet.x - target.x) / SPIT_POOL.rx) ** 2 + ((feet.y - target.y) / SPIT_POOL.ry) ** 2 <= 1
    if (inside) {
      const taken = hurt(this.player, e.stats.damage * SPIT_DAMAGE)
      if (taken > 0) this.onPlayerHit(taken, target)
    }
  }

  private trimPoolSprites(): void {
    while (this.poolSprites.length > this.pools.length) this.poolSprites.shift()?.destroy()
  }

  /** Ages the pools: fade over the last second, remove when expired. */
  private updatePools(dt: number): void {
    if (this.pools.length === 0) {
      this.poisonTimer = 0
      return
    }
    this.pools = tickPools(this.pools, dt)
    this.trimPoolSprites()
    this.poisonTick(dt)
    this.pools.forEach((p, i) => this.poolSprites[i]?.setAlpha(poolAlpha(p)))
  }

  /** Poison damage over time: one tick per POISON_TICK s inside any pool (the strongest one), through the normal hit path. */
  private poisonTick(dt: number): void {
    const dmg = poisonDamageAt(footPoint(this.lastPlayer), this.pools)
    const step = stepPoison(this.poisonTimer, dt, dmg > 0)
    this.poisonTimer = step.timer
    for (let i = 0; i < step.ticks; i++) {
      const taken = hurt(this.player, dmg)
      if (taken > 0) this.onPlayerHit(taken, this.lastPlayer)
    }
  }

  private enemyBullet(from: Enemy, ux: number, uy: number): void {
    const look = of(ENEMY_BULLET_FX, from)
    const fx = look ? FX_ANIMS[look.fly] : undefined
    const sprite = look && fx
      ? this.scene.add.sprite(from.sprite.x, from.sprite.y, `${look.fly}_0`).setOrigin(fx.pivot[0] / fx.size[0], fx.pivot[1] / fx.size[1]).setRotation(Math.atan2(uy, ux)).setDepth(DEPTH.projectile).play(look.fly)
      : this.scene.add.circle(from.sprite.x, from.sprite.y, 3, 0xb13e53).setStrokeStyle(1, 0x1a1c2c).setDepth(DEPTH.projectile)
    this.projectiles.push({
      sprite, kind: 'bullet', vx: ux * ENEMY_BULLET_SPEED, vy: uy * ENEMY_BULLET_SPEED, damage: from.stats.damage,
      burn: null, traveled: 0, range: ENEMY_SHOT_RANGE, returning: false, hit: new Set(), hitFx: look?.hit,
    })
  }

  /** An aimed enemy arrow (orc archer, skeleton archer): an enemy bullet with its arrow look, turned to its heading. */
  private enemyArrow(from: Enemy, ux: number, uy: number): void {
    const look = of(ENEMY_AIMED_SHOT, from)
    if (!look) return
    const fx = look.fireball ? FX_ANIMS[look.fireball.fly] : undefined
    const angle = Math.atan2(uy, ux)
    const sprite = look.fireball && fx
      ? this.scene.add.sprite(from.sprite.x, from.sprite.y, `${look.fireball.fly}_0`).setOrigin(fx.pivot[0] / fx.size[0], fx.pivot[1] / fx.size[1]).setRotation(angle).setDepth(DEPTH.projectile).play(look.fireball.fly)
      : this.scene.add.image(from.sprite.x, from.sprite.y, look.arrow ?? 'fortress_arrow').setRotation(angle).setDepth(DEPTH.projectile)
    this.projectiles.push({
      sprite, kind: 'bullet', vx: ux * ENEMY_BULLET_SPEED, vy: uy * ENEMY_BULLET_SPEED, damage: from.stats.damage,
      burn: look.burn ?? null, traveled: 0, range: ENEMY_SHOT_RANGE, returning: false, hit: new Set(), hitFx: look.fireball?.hit ?? look.hitFx, hitRadius: look.hitRadius,
    })
  }

  private moveProjectiles(dt: number, player: Point): void {
    for (const p of [...this.projectiles]) {
      if (p.kind === 'axe' && p.returning) {
        const d = Math.hypot(player.x - p.sprite.x, player.y - p.sprite.y) || 1
        const speed = Math.hypot(p.vx, p.vy)
        p.vx = ((player.x - p.sprite.x) / d) * speed
        p.vy = ((player.y - p.sprite.y) / d) * speed
        if (d < 8) {
          this.removeProjectile(p)
          continue
        }
      }
      const step = Math.hypot(p.vx, p.vy) * dt
      p.sprite.x += p.vx * dt
      p.sprite.y += p.vy * dt
      p.traveled += step
      if (p.kind === 'axe') p.sprite.rotation += 12 * dt
      if (p.kind === 'bullet') {
        if (dist2(p.sprite, player) < (p.hitRadius ?? ENEMY_BULLET_HIT_RADIUS) ** 2) {
          const taken = hurt(this.player, p.damage)
          if (taken > 0) this.onPlayerHit(taken, { x: p.sprite.x, y: p.sprite.y })
          // an enemy shot's `burn` sets the player alight (wogol fireball)
          if (taken > 0 && p.burn) this.burnPlayer(p.burn.dps, p.burn.duration)
          if (p.hitFx) this.playFx(p.hitFx, p.sprite.x, p.sprite.y, DEPTH.weaponFx)
          this.removeProjectile(p)
        } else if (p.traveled >= p.range) this.removeProjectile(p)
        continue
      }
      const target = this.enemies.find((e) => !p.hit.has(e) && dist2(p.sprite, e.sprite) < (e.radius + 4) ** 2)
      if (target) {
        if (p.kind === 'fireball') {
          this.explode(p.sprite.x, p.sprite.y, p.damage, p.burn)
          this.removeProjectile(p)
          continue
        }
        p.hit.add(target)
        this.damage(target, p.damage, p.burn, true, { color: p.color, from: { x: p.sprite.x - p.vx, y: p.sprite.y - p.vy }, knock: 0.8 })
        if (p.kind === 'arrow' && p.hit.size > ARROW_PIERCE) {
          this.removeProjectile(p)
          continue
        }
      }
      if (p.traveled >= p.range) {
        if (p.kind === 'axe' && !p.returning) {
          p.returning = true
          p.hit.clear()
        } else if (p.kind === 'fireball') {
          this.explode(p.sprite.x, p.sprite.y, p.damage, p.burn)
          this.removeProjectile(p)
        } else if (p.kind !== 'axe') this.removeProjectile(p)
      }
    }
  }

  private removeProjectile(p: Projectile): void {
    const i = this.projectiles.indexOf(p)
    if (i >= 0) this.projectiles.splice(i, 1)
    p.sprite.destroy()
  }

  private updateSpins(now: number, player: Point): void {
    for (const spin of [...this.spins]) {
      if (now < spin.until) continue
      spin.hammer.destroy()
      this.spins.splice(this.spins.indexOf(spin), 1)
    }
    const layout = spinLayout(this.spins.map((s) => s.start))
    this.spins.forEach((spin, i) => {
      const { angle, delay } = layout[i] ?? { angle: 0, delay: 0 }
      const a = now * 10 + angle
      spin.hammer.setPosition(player.x + Math.cos(a) * spin.range * 0.7, player.y + Math.sin(a) * spin.range * 0.7).setRotation(a + Math.PI / 2)
      if (now < spin.start + delay) return
      const lastHit = (spin.lastHit ??= new Map())
      for (const e of this.within(player, spin.range)) {
        if (now - (lastHit.get(e) ?? -Infinity) < SPIN_HIT_COOLDOWN) continue
        lastHit.set(e, now)
        this.damage(e, spin.damage, spin.burn, true, { knock: 1.4, sparks: 0 })
      }
    })
  }

  private updateCoins(dt: number, player: Point): void {
    for (const c of [...this.coins]) {
      const d2 = dist2(c.sprite, player)
      if (d2 <= COIN_PICKUP_RADIUS ** 2) {
        this.collected += c.value
        this.scene.tweens.killTweensOf(c.sprite)
        c.sprite.destroy()
        this.coins.splice(this.coins.indexOf(c), 1)
      } else if (this.magnetAll || d2 <= this.magnetRadius ** 2) {
        const d = Math.sqrt(d2)
        c.sprite.x += ((player.x - c.sprite.x) / d) * COIN_MAGNET_SPEED * dt
        c.sprite.y += ((player.y - c.sprite.y) / d) * COIN_MAGNET_SPEED * dt
      }
    }
  }
}

/** The skeleton king is spinning (the act phase of his spin slash). */
function spinning(e: Enemy): boolean {
  return !!e.ai && e.ai.mode === 'act' && e.ai.attack === 'spinSlash'
}
