import type Phaser from 'phaser'
import { isBagPiece } from '../core/data/items'
import type { AccessoryId, CharacterId, ItemId, WeaponId } from '../core/types'
import type { EnemyId } from '../core/data/stages'

const BASE = 'assets/0x72/'
const FRAMES = [0, 1, 2, 3] as const

/** 0x72 animations: texture keys are `${name}_f0..f3`, animation key is `name`. */
export const ANIMATIONS = [
  'knight_m_idle_anim', 'knight_m_run_anim', 'elf_m_idle_anim', 'elf_m_run_anim',
  'swampy_anim', 'imp_run_anim', 'goblin_run_anim', 'orc_warrior_run_anim', 'skelet_run_anim',
  'tiny_zombie_run_anim', 'necromancer_anim', 'big_zombie_run_anim', 'big_demon_run_anim', 'coin_anim',
  'slug_anim', 'tiny_slug_anim', 'muddy_anim',
] as const

export const IMAGES = [
  'weapon_knife', 'weapon_knight_sword', 'weapon_bow', 'weapon_arrow', 'weapon_spear', 'weapon_throwing_axe',
  'weapon_big_hammer', 'weapon_red_magic_staff',
  'floor_1', 'floor_2', 'floor_3', 'floor_4', 'floor_5', 'floor_6', 'floor_7', 'floor_8', 'wall_mid', 'wall_top_mid',
] as const

export const CHARACTER_ANIMS: Readonly<Record<CharacterId, { idle: string; run: string }>> = {
  squire: { idle: 'knight_m_idle_anim', run: 'knight_m_run_anim' },
  hunter: { idle: 'elf_m_idle_anim', run: 'elf_m_run_anim' },
}

/** Animation, display scale and body radius (world px) per enemy. */
/** Battle art per enemy; `color` is its dominant colour, used for the death burst. */
export const ENEMY_ART: Readonly<Record<EnemyId, { anim: string; scale: number; radius: number; color: number }>> = {
  slime: { anim: 'swampy_anim', scale: 1, radius: 6, color: 0x38b764 },
  imp: { anim: 'imp_run_anim', scale: 1, radius: 5, color: 0xd04648 },
  goblin: { anim: 'goblin_run_anim', scale: 1, radius: 6, color: 0x6daa2c },
  orc: { anim: 'orc_warrior_run_anim', scale: 1.25, radius: 8, color: 0x7a9e3c },
  'giant-slime': { anim: 'swampy_anim', scale: 3, radius: 18, color: 0x38b764 },
  skeleton: { anim: 'skelet_run_anim', scale: 1, radius: 6, color: 0xdeeed6 },
  zombie: { anim: 'tiny_zombie_run_anim', scale: 1, radius: 5, color: 0x6daa2c },
  necromancer: { anim: 'necromancer_anim', scale: 1, radius: 6, color: 0x8a5fbf },
  'big-zombie': { anim: 'big_zombie_run_anim', scale: 1, radius: 12, color: 0x6daa2c },
  'big-demon': { anim: 'big_demon_run_anim', scale: 2, radius: 22, color: 0xd04648 },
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

/**
 * Bag/shop icons from Alex's 16x16 RPG Item Pack 1 (`A1`, files `Item__NN.png`) and 2 (`A2`, `Item_NN.png`),
 * copied to `public/assets/items/<itemId>.png`. Weapons other than the lightning orb use their battle sprite.
 */
export const ITEM_ICON_SOURCES: Readonly<Record<AccessoryId | 'bag-piece' | 'lightning-orb', { pack: 'A1' | 'A2'; index: number }>> = {
  whetstone: { pack: 'A2', index: 60 },
  feather: { pack: 'A2', index: 70 },
  'fire-charm': { pack: 'A2', index: 35 },
  'leather-armor': { pack: 'A1', index: 56 },
  'life-ring': { pack: 'A1', index: 42 },
  herb: { pack: 'A2', index: 66 },
  'pull-necklace': { pack: 'A1', index: 32 },
  'lucky-pendant': { pack: 'A1', index: 33 },
  'bag-piece': { pack: 'A2', index: 32 },
  'lightning-orb': { pack: 'A1', index: 26 },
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

export function preloadAssets(load: Phaser.Loader.LoaderPlugin): void {
  for (const name of ANIMATIONS) for (const f of FRAMES) load.image(`${name}_f${f}`, `${BASE}${name}_f${f}.png`)
  for (const name of IMAGES) load.image(name, `${BASE}${name}.png`)
  for (const id of Object.keys(ITEM_ICON_SOURCES)) load.image(`icon-${id}`, `assets/items/${id}.png`)
}

export function createAnimations(anims: Phaser.Animations.AnimationManager): void {
  for (const name of ANIMATIONS) {
    if (anims.exists(name)) continue
    anims.create({ key: name, frames: FRAMES.map((f) => ({ key: `${name}_f${f}` })), frameRate: 8, repeat: -1 })
  }
}
