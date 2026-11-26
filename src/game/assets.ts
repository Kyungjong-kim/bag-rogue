import type Phaser from 'phaser'
import { isBagPiece } from '../core/data/items'
import type { CharacterId, ItemId, WeaponId } from '../core/types'
import type { EnemyId } from '../core/data/stages'
import type { BossAttack, BossPose } from '../battle/bossAi'
import { BOULDER_CRUMBLE_FRAME } from '../battle/ogre'
import { BONE_SPIKE_FPS, BONE_HAND_FPS, SPIN_SLASH_FPS } from '../battle/skeletonKing'
import { CHEST_OPEN_TIME } from '../battle/dungeonGimmicks'
import { ANIMATIONS, IMAGES, ITEM_ICON_SOURCES } from './art/sources'

import { SPRITES } from './art'
import { FX_ANIMS } from './art/gen/fx'
import { ORIGINAL_ANIMS } from './art/gen/originals'
import { ORIGINAL_FEET, originalOrigin } from './art/originalCast'
import { CAMP_DRUM, CAMP_FIRE } from './art/custom/camp'
import { DUNGEON_CANDLES, DUNGEON_TOMBS } from './art/custom/dungeon'
import { FORTRESS_OIL, FORTRESS_SPIKES } from './art/custom/fortress'
import { DUNGEON_FX_FRAMES } from './art/custom/dungeonUnits'
import { FORTRESS_FX_FRAMES } from './art/custom/fortressFx'
import { OGRE_FEET } from '../battle/attackAnim'
import { TOWER_COLLAPSE, TOWER_HIT } from './art/custom/towerDamage'
import { STRUCTURE_COLLAPSE, STRUCTURE_DAMAGE_ART, STRUCTURE_HIT } from './art/custom/structureDamage'
import { gridToRgba, type Sprite } from './art/grid'

export { ANIMATIONS, IMAGES, ITEM_ICON_SOURCES }

const FRAMES = [0, 1, 2, 3] as const

/** First texture of an animation: `_0` for the original cast (`gen/originals.ts`), `_f0` for the 0x72 loops. */
export const firstFrame = (anim: string): string => (ORIGINAL_ANIMS[anim] ? `${anim}_0` : `${anim}_f0`)

/**
 * Original-cast extras (manuals 12, 13): the sprite origin that keeps the feet where the 0x72 art had them
 * (`originalCast.ts`) and the hit frame shown over the red flash (player only; small mobs have none). They die like the
 * 0x72 cast (`combat/death.ts`).
 */
interface OriginalArt {
  hit?: string
  origin?: readonly [number, number]
}

/** The squire is the original knight (no weapon in the sprite); the hunter keeps the 0x72 elf. */
/** `death`: the hero dies with the bodies' death look (`DEATH_POP`) and the end banner waits for it. */
export const CHARACTER_ANIMS: Readonly<Record<CharacterId, { idle: string; run: string; death?: boolean } & OriginalArt>> = {
  squire: { idle: 'orig_knight_idle', run: 'orig_knight_run', hit: 'orig_knight_hit', origin: originalOrigin('orig_knight_idle', ORIGINAL_FEET.hero), death: true },
  hunter: { idle: 'elf_m_idle_anim', run: 'elf_m_run_anim' },
}

/** An original small mob: its 16×16 walker run, no weapon, no hit frame (manual 13). */
const originalMob = (anim: string): { anim: string } & OriginalArt => ({ anim, origin: originalOrigin(anim, ORIGINAL_FEET.mob) })

/** Animation, display scale and body radius (world px) per enemy. */
/** Battle art per enemy; `color` is its dominant colour, used for the death burst. */
export const ENEMY_ART: Readonly<Record<EnemyId, { anim: string; scale: number; radius: number; color: number } & Omit<OriginalArt, 'hit'>>> = {
  slime: { anim: 'swampy_anim', scale: 1, radius: 6, color: 0x38b764 },
  imp: { anim: 'imp_run_anim', scale: 1, radius: 5, color: 0xd04648 },
  goblin: { ...originalMob('orig_goblin_run'), scale: 1, radius: 6, color: 0x6daa2c },
  orc: { anim: 'orc_warrior_run_anim', scale: 1.25, radius: 8, color: 0x7a9e3c },
  'giant-slime': { anim: 'swampy_anim', scale: 3, radius: 18, color: 0x38b764 },
  frog: { anim: 'frog_anim', scale: 1, radius: 6, color: 0x4ba747 },
  'tiny-slug': { anim: 'tiny_slug_anim', scale: 1, radius: 5, color: 0x4ba747 },
  slug: { anim: 'slug_anim', scale: 1, radius: 6, color: 0x4ba747 },
  mushroom: { anim: 'mushroom_anim', scale: 1, radius: 6, color: 0xda4e38 },
  muddy: { anim: 'muddy_anim', scale: 1.5, radius: 9, color: 0x775c55 },
  'giant-frog': { anim: 'frog_anim', scale: 3, radius: 18, color: 0x4ba747 },
  skeleton: { ...originalMob('orig_skeleton_run'), scale: 1, radius: 6, color: 0xdeeed6 },
  zombie: { anim: 'tiny_zombie_run_anim', scale: 1, radius: 5, color: 0x6daa2c },
  necromancer: { anim: 'necromancer_anim', scale: 1, radius: 6, color: 0x8a5fbf },
  'big-zombie': { anim: 'big_zombie_run_anim', scale: 1, radius: 12, color: 0x6daa2c },
  'big-demon': { anim: 'big_demon_run_anim', scale: 2, radius: 22, color: 0xd04648 },
  'orc-shaman': { anim: 'orc_shaman_run_anim', scale: 1, radius: 6, color: 0x7a9e3c },
  'masked-orc': { anim: 'masked_orc_run_anim', scale: 1.25, radius: 8, color: 0x7a9e3c },
  'orc-chief': { anim: 'orc_chief_run', scale: 3, radius: 18, color: 0x7a9e3c },
  'orc-soldier': { anim: 'orc_soldier_run', scale: 1, radius: 7, color: 0x7b8994 },
  'orc-archer': { anim: 'orc_archer_run', scale: 1, radius: 7, color: 0x7b8994 },
  // the round-3 original ogre (53×36 run): feet where the old 40×36 art had them
  ogre: { anim: 'orig_ogre_run', origin: originalOrigin('orig_ogre_run', OGRE_FEET), scale: 2, radius: 20, color: 0x7b8994 },
  // the 0x72 mimic chest's open frames loop as its hop (`createAnimations`)
  mimic: { anim: 'chest_mimic_open_anim', scale: 1, radius: 8, color: 0x8f563b },
  'skeleton-soldier': { anim: 'skeleton_soldier_run', scale: 1, radius: 7, color: 0xdeeed6 },
  'skeleton-archer': { anim: 'skeleton_archer_run', scale: 1, radius: 6, color: 0xdeeed6 },
  // 30x34 base at scale 2 (the top 6 rows are the greatsword)
  'skeleton-king': { anim: 'skeleton_king_run', scale: 2, radius: 18, color: 0xdeeed6 },
  // Hell: 0x72 chort / wogol; the brute is the darkened
  // chort at scale 1.5 (user decision 2026-11-26, against manual 10's whole-number scales).
  chort: { anim: 'chort_run_anim', scale: 1, radius: 6, color: 0xda4e38 },
  wogol: { anim: 'wogol_run_anim', scale: 1, radius: 6, color: 0xda4e38 },
  'chort-brute': { anim: 'chort_brute_run', scale: 1.5, radius: 9, color: 0x9f294e },
}

/** Frame a boss shows while its tongue is out (mouth open); it returns to its run animation afterwards. */
export const ENEMY_LASH_FRAME: Readonly<Partial<Record<EnemyId, string>>> = { 'giant-frog': 'frog_open' }

/**
 * Still frames a boss holds during its attacks (`bossPose`). Every pose is optional: no `jump` frame → it keeps its
 * `slam` frame in the air; any other missing pose → its run animation plays.
 */
type PoseFrames = Readonly<Partial<Record<BossPose, string>>>
export const ENEMY_POSE_FRAMES: Readonly<Partial<Record<EnemyId, PoseFrames>>> = {
  'orc-chief': {
    slam: 'orc_chief_slam',
    jump: 'orc_chief_run_f0',
    charge: 'orc_chief_charge_f0',
    roar: 'orc_chief_roar',
    cleave: 'orc_chief_cleave_up',
    cleaveStrike: 'orc_chief_cleave_down',
  },
  // no dedicated raised-sword frame: the run frame (sword held up) is held still for the spin warning and the stagger
  // big demon (hell): the breath frame is 48x36 on the same centre and feet row as the 32x36 run frames (default origin)
  'big-demon': {
    breath: 'big_demon_breath',
    leapCrouch: 'big_demon_leap_crouch',
    leapAir: 'big_demon_leap_air',
    summon: 'big_demon_summon',
  },
  'skeleton-king': {
    spikes: 'skeleton_king_spikes',
    summon: 'skeleton_king_summon',
    spinUp: 'skeleton_king_run_f0',
    stagger: 'skeleton_king_run_f2',
  },
}

/** Loops a boss plays during a pose instead of holding a frame (skeleton king spin: 62x34 on the same centre and feet → origin 0.5). */
export const ENEMY_POSE_ANIMS: Readonly<Partial<Record<EnemyId, Readonly<Partial<Record<BossPose, string>>>>>> = {
  'skeleton-king': { spin: 'skeleton_king_spin' },
}

/**
 * Bosses whose attacks are short animations (`src/battle/attackAnim.ts`, manual 14) instead of held pose frames: the
 * attack's frames (`steps` in `gen/originals.ts`, each on its own canvas and feet pivot), the idle loop once an attack's
 * frames have run out before it chases again, a trail drawn behind the body with given frames, and the feet distance.
 */
export const ENEMY_ATTACK_ANIMS: Readonly<Partial<Record<EnemyId, { attacks: Readonly<Partial<Record<BossAttack, string>>>; idle: string; trail: { attack: BossAttack; anim: string } | null; feet: number }>>> = {
  ogre: {
    attacks: { quake: 'orig_ogre_quake', hammerSwing: 'orig_ogre_hammerSwing', boulder: 'orig_ogre_boulder', slam: 'orig_ogre_slam' },
    idle: 'orig_ogre_idle',
    trail: { attack: 'hammerSwing', anim: 'orig_ogre_hammerSwing_trail' },
    feet: OGRE_FEET,
  },
}

/** Loop a boss plays while it rushes along a charge lane (its `charge` pose frame is held while it aims). */
export const ENEMY_RUSH_ANIM: Readonly<Partial<Record<EnemyId, { key: string; frames: number; fps: number }>>> = {
  'orc-chief': { key: 'orc_chief_charge', frames: 2, fps: 12 },
}

/** Battle sprite of each weapon (lightning orb has none: it draws chain lines). */
export const WEAPON_ART: Readonly<Record<WeaponId, string | null>> = {
  dagger: 'weapon_knife',
  longsword: 'weapon_knight_sword',
  bow: 'weapon_bow',
  spear: 'weapon_spear',
  'throwing-axe': 'weapon_throwing_axe',
  'great-hammer': 'weapon_big_hammer',
  'fire-staff': 'weapon_red_magic_staff',
  'lightning-orb': null,
}


/** Texture key for an item in the bag, shop and staging. */
export function itemTexture(itemId: ItemId): string {
  if (isBagPiece(itemId)) return 'icon-bag-piece'
  const battle = (WEAPON_ART as Readonly<Record<string, string | null>>)[itemId]
  return battle ?? `icon-${itemId}`
}

/** Tint for item art (the lightning orb reuses an orange orb icon). */
export function itemTint(itemId: ItemId): number | null {
  return itemId === 'lightning-orb' ? 0x73eff7 : null
}

/** Turns sprite grids into canvas textures under their keys (skips keys that already exist). */
export function createTextures(textures: Phaser.Textures.TextureManager, sprites: Readonly<Record<string, Sprite>> = SPRITES): void {
  for (const [key, sprite] of Object.entries(sprites)) {
    if (textures.exists(key)) continue
    const { width, height, data } = gridToRgba(sprite)
    const canvas = textures.createCanvas(key, width, height)
    const ctx = canvas?.getContext()
    if (!canvas || !ctx) throw new Error(`Cannot create texture ${key}`)
    ctx.putImageData(new ImageData(new Uint8ClampedArray(data), width, height), 0, 0)
    canvas.refresh()
  }
}

/** Fortress unit effects (hand-drawn, `${key}_${i}` frames): frame counts from the art, rates here. */
const FORTRESS_FX_ANIMS: readonly { key: string; frames: number; fps: number; repeat: number }[] = [
  { key: 'fortress_arrow_hit', frames: FORTRESS_FX_FRAMES.arrowHit, fps: 18, repeat: 0 },
  { key: 'shield_film_s', frames: FORTRESS_FX_FRAMES.shieldFilm, fps: 6, repeat: -1 },
  { key: 'shield_film_m', frames: FORTRESS_FX_FRAMES.shieldFilm, fps: 6, repeat: -1 },
  { key: 'ogre_boulder_crumble', frames: FORTRESS_FX_FRAMES.boulderCrumble, fps: 1 / BOULDER_CRUMBLE_FRAME, repeat: 0 },
  { key: 'fortress_oil_glob', frames: FORTRESS_FX_FRAMES.oilGlob, fps: 12, repeat: -1 },
  // the arrow tower's stone chips where a hit lands and its collapse into the broken tower (custom/towerDamage.ts)
  { key: 'fortress_tower_hit', frames: TOWER_HIT.frames, fps: TOWER_HIT.fps, repeat: 0 },
  { key: 'fortress_tower_collapse', frames: TOWER_COLLAPSE.frames, fps: TOWER_COLLAPSE.fps, repeat: 0 },
  // the other structures' hit chips and collapse (custom/structureDamage.ts), keyed by their first intact frame
  ...Object.keys(STRUCTURE_DAMAGE_ART).flatMap((base) => [
    { key: `${base}_hit`, frames: STRUCTURE_HIT.frames, fps: STRUCTURE_HIT.fps, repeat: 0 },
    { key: `${base}_collapse`, frames: STRUCTURE_COLLAPSE.frames, fps: STRUCTURE_COLLAPSE.fps, repeat: 0 },
  ]),
]

/**
 * Dungeon unit effects (`custom/dungeonUnits.ts`, `${key}_${i}` frames): bone arrow hit and one bone spike per cell play
 * once, the king's spin loops; bone hands claw up (0-2) once, then `bone_hand_loop` (2-3) loops; the chest gem sparkles.
 */
const DUNGEON_FX_ANIMS: readonly { key: string; frames: string[]; fps: number; repeat: number }[] = [
  { key: 'bone_arrow_hit', frames: fxFrames('bone_arrow_hit', DUNGEON_FX_FRAMES.boneArrowHit), fps: 18, repeat: 0 },
  { key: 'bone_spikes', frames: fxFrames('bone_spikes', DUNGEON_FX_FRAMES.boneSpikes), fps: BONE_SPIKE_FPS, repeat: 0 },
  { key: 'skeleton_king_spin', frames: fxFrames('skeleton_king_spin', DUNGEON_FX_FRAMES.kingSpin), fps: SPIN_SLASH_FPS, repeat: -1 },
  { key: 'bone_hand', frames: ['bone_hand_0', 'bone_hand_1', 'bone_hand_2'], fps: BONE_HAND_FPS, repeat: 0 },
  { key: 'bone_hand_loop', frames: ['bone_hand_2', 'bone_hand_3'], fps: BONE_HAND_FPS, repeat: -1 },
  { key: 'dungeon_gem_sparkle', frames: ['dungeon_gem', 'dungeon_gem', ...fxFrames('dungeon_gem_sparkle', DUNGEON_FX_FRAMES.gemSparkle)], fps: 8, repeat: -1 },
]

function fxFrames(key: string, frames: number): string[] {
  return Array.from({ length: frames }, (_, i) => `${key}_${i}`)
}

/** One looping animation per `${name}_f0..f3` texture set. */
export function createAnimations(anims: Phaser.Animations.AnimationManager): void {
  // Short `_f0..` loops first, so the 4-frame rule below skips their names.
  for (const { key, frames, fps } of Object.values(ENEMY_RUSH_ANIM)) {
    if (!anims.exists(key)) anims.create({ key, frames: Array.from({ length: frames }, (_, i) => ({ key: `${key}_f${i}` })), frameRate: fps, repeat: -1 })
  }
  // Dungeon chests (3 frames): gold and empty open once in CHEST_OPEN_TIME; the mimic's frames loop as its hop, and
  // `chest_mimic_open` plays them once when a chest turns out to be one.
  const chest = (key: string, from: string, frames: number[], repeat: number): void => {
    if (!anims.exists(key)) anims.create({ key, frames: frames.map((f) => ({ key: `${from}_f${f}` })), frameRate: frames.length / CHEST_OPEN_TIME, repeat })
  }
  chest('chest_full_open_anim', 'chest_full_open_anim', [0, 1, 2], 0)
  chest('chest_empty_open_anim', 'chest_empty_open_anim', [0, 1, 2], 0)
  chest('chest_mimic_open', 'chest_mimic_open_anim', [0, 1, 2], 0)
  chest('chest_mimic_open_anim', 'chest_mimic_open_anim', [0, 1, 2, 1], -1)
  for (const key of Object.keys(SPRITES)) {
    const name = key.endsWith('_f0') ? key.slice(0, -3) : null
    if (!name || anims.exists(name)) continue
    anims.create({ key: name, frames: FRAMES.map((f) => ({ key: `${name}_f${f}` })), frameRate: 8, repeat: -1 })
  }
  // Original cast at the manifest's timing: idle and run loop, the hit frame holds (the game swaps it back), the dust
  // plays once and holds its last frame a little longer.
  for (const [key, a] of Object.entries(ORIGINAL_ANIMS)) {
    // frames on their own canvases (boss attacks, trails) are set frame by frame by the world, not played as loops
    if (anims.exists(key) || a.steps) continue
    const frames = Array.from({ length: a.frames }, (_, i) => (i === a.frames - 1 && a.holdLast > 0 ? { key: `${key}_${i}`, duration: a.ms + a.holdLast } : { key: `${key}_${i}` }))
    anims.create({ key, frames, frameRate: 1000 / a.ms, repeat: a.loop ? -1 : 0 })
  }
  // Baked pixelfx effects play once unless `loop` is set (`${key}_${i}` never ends in `_f0`, so the loop above skips them).
  for (const [key, fx] of Object.entries(FX_ANIMS)) {
    if (anims.exists(key)) continue
    anims.create({ key, frames: Array.from({ length: fx.frames }, (_, i) => ({ key: `${key}_${i}` })), frameRate: fx.fps, repeat: fx.loop ? -1 : 0 })
  }
  // Camp and dungeon loops with their own frame counts and rates (fx-style keys): campfires, the war drum's beat shake.
  const loops: [string, number, number][] = [
    ...Object.entries(CAMP_FIRE).map(([s, f]): [string, number, number] => [`camp_fire_${s}`, f.frames, f.fps]),
    ['camp_drum_beat', CAMP_DRUM.beat.frames, CAMP_DRUM.beat.fps],
    // dungeon: living tombs' glow, lit candelabrum and ring candles' flames
    ...DUNGEON_TOMBS.kinds.map((k): [string, number, number] => [`dungeon_tomb_${k}`, DUNGEON_TOMBS.frames, DUNGEON_TOMBS.fps]),
    ['dungeon_candelabrum', DUNGEON_CANDLES.frames, DUNGEON_CANDLES.fps],
    ['dungeon_ring_candle', DUNGEON_CANDLES.frames, DUNGEON_CANDLES.fps],
  ]
  for (const [key, frames, fps] of loops) {
    if (anims.exists(key)) continue
    anims.create({ key, frames: Array.from({ length: frames }, (_, i) => ({ key: `${key}_${i}` })), frameRate: fps, repeat: -1 })
  }
  // Fortress gimmicks: the boiling-oil pool loops, its pour plays once; the spike plate's warning rattle loops.
  const fortress: { key: string; frames: string[]; fps: number; repeat: number }[] = [
    { key: 'fortress_oil', frames: Array.from({ length: FORTRESS_OIL.pool.frames }, (_, i) => `fortress_oil_${i}`), fps: FORTRESS_OIL.pool.fps, repeat: -1 },
    { key: 'fortress_oil_pour', frames: Array.from({ length: FORTRESS_OIL.pour.frames }, (_, i) => `fortress_oil_pour_${i}`), fps: FORTRESS_OIL.pour.fps, repeat: 0 },
    { key: 'fortress_spikes_rattle', frames: [...FORTRESS_SPIKES.rattle], fps: FORTRESS_SPIKES.rattleFps, repeat: -1 },
    // fortress unit effects (custom/fortressFx.ts): arrow hit and boulder crumble once, shield films and the oil glob loop
    ...FORTRESS_FX_ANIMS.map(({ key, frames, fps, repeat }) => ({ key, frames: Array.from({ length: frames }, (_, i) => `${key}_${i}`), fps, repeat })),
    ...DUNGEON_FX_ANIMS,
  ]
  for (const { key, frames, fps, repeat } of fortress) {
    if (!anims.exists(key)) anims.create({ key, frames: frames.map((k) => ({ key: k })), frameRate: fps, repeat })
  }
}
