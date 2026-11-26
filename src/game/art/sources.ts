/** Source lists of the PNGs that `scripts/png-to-grid.ts` converts into the code grids in `./gen`. */
import type { AccessoryId } from '../../core/types'

/** 0x72 animations: texture keys are `${name}_f0..f3` (the chests `_f0..f2`), animation key is `name`. */
export const ANIMATIONS = [
  // the squire, goblin and skeleton use the original cast (ORIGINAL_SOURCES)
  'elf_m_idle_anim', 'elf_m_run_anim',
  'swampy_anim', 'imp_run_anim', 'orc_warrior_run_anim',
  'tiny_zombie_run_anim', 'necromancer_anim', 'big_zombie_run_anim', 'big_demon_run_anim', 'coin_anim',
  'slug_anim', 'tiny_slug_anim', 'muddy_anim', 'orc_shaman_run_anim', 'masked_orc_run_anim',
  // dungeon chests (3 frames each, `_f0..f2`): gold, empty, mimic
  'chest_full_open_anim', 'chest_empty_open_anim', 'chest_mimic_open_anim',
  // hell: charger and caster
  'chort_run_anim', 'wogol_run_anim',
] as const

export const IMAGES = [
  'weapon_knife', 'weapon_knight_sword', 'weapon_bow', 'weapon_arrow', 'weapon_spear', 'weapon_throwing_axe',
  'weapon_big_hammer', 'weapon_red_magic_staff',
  'floor_1', 'floor_2', 'floor_3', 'floor_4', 'floor_5', 'floor_6', 'floor_7', 'floor_8', 'wall_mid', 'wall_top_mid',
] as const

/**
 * Bag/shop icons from Alex's 16x16 RPG Item Pack 1 (`A1`, files `Item__NN.png`) and 2 (`A2`, `Item_NN.png`),
 * converted to `src/game/art/gen/items.ts` by `scripts/png-to-grid.ts`. Weapons other than the lightning orb use their battle sprite.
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

/**
 * Baked pixelfx effects (top-down, 0x72 palette), read from `<pixelfx>/records/bagrogue/<name>/<name>.png + .json`.
 * Texture keys are `${key}_${i}`, animation key is `key` (see `gen/fx.ts`).
 */
export const FX_SOURCES = [
  { name: 'slam-land', key: 'fx_slam_land' },
  { name: 'death-poof', key: 'fx_death_poof' },
  { name: 'fire-burst', key: 'fx_fire_burst' },
  { name: 'mud-splash', key: 'fx_poison_splash' },
  { name: 'mud-s', key: 'fx_mud_s' },
  { name: 'mud-m', key: 'fx_mud_m' },
  { name: 'mud-l', key: 'fx_mud_l' },
  { name: 'poison-pool', key: 'fx_poison_pool' },
  { name: 'shaman-fireball', key: 'fx_shaman_fireball' },
  { name: 'shaman-fireball-hit', key: 'fx_shaman_fireball_hit' },
  { name: 'warcry-shout', key: 'fx_warcry_shout' },
  { name: 'drum-beat', key: 'fx_drum_beat' },
  { name: 'quake-band-1', key: 'fx_quake_band_1' },
  { name: 'quake-band-2', key: 'fx_quake_band_2' },
  { name: 'quake-band-3', key: 'fx_quake_band_3' },
  { name: 'hammer-swing', key: 'fx_hammer_swing' },
  { name: 'boulder-impact', key: 'fx_boulder_impact' },
  { name: 'flame-breath', key: 'fx_flame_breath' },
  // stage gates (user-approved 2026-11-26): one per next theme (+ the standing frames that rise alone), floor cracks per theme, debris
  { name: 'gate-vines', key: 'fx_gate_vines' },
  { name: 'gate-palisade', key: 'fx_gate_palisade' },
  { name: 'gate-portcullis', key: 'fx_gate_portcullis' },
  { name: 'gate-stairs', key: 'fx_gate_stairs' },
  { name: 'gate-stairs-frame', key: 'fx_gate_stairs_frame' },
  { name: 'gate-hole', key: 'fx_gate_hole' },
  { name: 'gate-hole-frame', key: 'fx_gate_hole_frame' },
  { name: 'gate-rift', key: 'fx_gate_rift' },
  { name: 'gate-light', key: 'fx_gate_light' },
  { name: 'gate-ladder', key: 'fx_gate_ladder' },
  { name: 'gate-ladder-frame', key: 'fx_gate_ladder_frame' },
  { name: 'gate-crack-forest', key: 'fx_gate_crack_forest' },
  { name: 'gate-crack-swamp', key: 'fx_gate_crack_swamp' },
  { name: 'gate-crack-camp', key: 'fx_gate_crack_camp' },
  { name: 'gate-crack-fortress', key: 'fx_gate_crack_fortress' },
  { name: 'gate-crack-dungeon', key: 'fx_gate_crack_dungeon' },
  { name: 'gate-crack-hell', key: 'fx_gate_crack_hell' },
  { name: 'gate-crack-abyss', key: 'fx_gate_crack_abyss' },
  { name: 'gate-debris', key: 'fx_gate_debris' },
  // hell hazards (user-approved 2026-11-26, hell v3): lava pools, river stretches, the walkable cracks, the fire vent
  { name: 'hell-pool-s', key: 'fx_hell_pool_s' },
  { name: 'hell-pool-m', key: 'fx_hell_pool_m' },
  { name: 'hell-pool-l', key: 'fx_hell_pool_l' },
  { name: 'hell-river-m', key: 'fx_hell_river_m' },
  { name: 'hell-river-l', key: 'fx_hell_river_l' },
  { name: 'hell-crack-line-a', key: 'fx_hell_crack_a' },
  { name: 'hell-crack-line-b', key: 'fx_hell_crack_b' },
  { name: 'hell-fissure', key: 'fx_hell_fissure' },
] as const

/**
 * Original cast (manual 13; user-approved), read from the character session's exports under
 * `.superpowers/previews/character-design/` (`<dir>/manifest.json` + its PNGs; frames listed as files, or as objects with
 * their own ms, canvas and feet pivot; motions without frames, like `death`, are skipped; `fx` trails and `rock` stills
 * too). Texture keys `${key}_${motion}_${i}` (fx: `${key}_${fx}_${i}`; rock stills by their own keys), animation key
 * `${key}_${motion}`.
 */
export const ORIGINAL_SOURCES = [
  { dir: 'final-round1/knight', key: 'orig_knight' },
  { dir: 'final-round1/goblin', key: 'orig_goblin' },
  { dir: 'final-round1/skeleton', key: 'orig_skeleton' },
  // not `final-round1/fx_dust`: the originals die with the 0x72 death look (user, 2026-11-26)
  // the ogre, round 3 (character design 2): run, idle, the four attacks with their own frames, the swing trail, the rock
  { dir: 'final-round2/ogre', key: 'orig_ogre' },
] as const
