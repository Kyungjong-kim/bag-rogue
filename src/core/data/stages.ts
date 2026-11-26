import type { StageId } from '../types'

export type EnemyId =
  | 'slime'
  | 'imp'
  | 'goblin'
  | 'orc'
  | 'giant-slime'
  | 'frog'
  | 'tiny-slug'
  | 'slug'
  | 'mushroom'
  | 'muddy'
  | 'giant-frog'
  | 'skeleton'
  | 'zombie'
  | 'necromancer'
  | 'big-zombie'
  | 'big-demon'
  | 'orc-shaman'
  | 'masked-orc'
  | 'orc-chief'
  | 'orc-soldier'
  | 'orc-archer'
  | 'ogre'
  | 'mimic'
  | 'skeleton-soldier'
  | 'skeleton-archer'
  | 'skeleton-king'
  | 'chort'
  | 'wogol'
  | 'chort-brute'

export interface EnemyDef {
  id: EnemyId
  name: string
  hp: number
  speed: number
  damage: number
  /** Chance (0-1) that a kill drops coins. */
  coinChance: number
  /** Coins per drop. Expected coins per kill = coinChance * coinAmount. */
  coinAmount: number
  ranged: boolean
  /** Keeps its distance like a ranged enemy but fires nothing (fortress shaman: shields its allies instead). */
  support?: boolean
}

export interface SpawnRule {
  enemyId: EnemyId
  /** Seconds between spawns. */
  every: number
}

export interface WaveDef {
  duration: number
  hpMult: number
  maxAlive: number
  spawns: SpawnRule[]
}

export interface BossDef {
  enemyId: EnemyId
  hp: number
  /** HP multiplier applied to the boss fight's minions. */
  minionHpMult: number
  minions: SpawnRule[]
}

export interface StageTheme {
  /** Mud puddles on the field that slow the player (swamp). */
  puddles: boolean
  /** Layered floor set (chunked ground with decals and obstacle props), or null for the 0x72 tile-pattern floor. */
  layers: 'meadow' | 'bog' | 'camp' | 'fortress' | 'dungeon' | 'hell' | null
  /** Campfires on the field (camp): burn the player, avoided by the bot. */
  campfires?: boolean
  /** Spike trap plates on the field (fortress, `spikesIn`); drawn retracted for now. */
  spikes?: boolean
}

export interface StageDef {
  id: StageId
  name: string
  /** Extra enemy HP multiplier on top of each wave's hpMult. */
  hpScale: number
  enemies: Readonly<Partial<Record<EnemyId, EnemyDef>>>
  waves: WaveDef[]
  boss: BossDef
  theme: StageTheme
}

const COIN_CHANCE = 0.3
/** Kill coin chance from the camp on (2026-11-26 tuning: the shop has to keep up with the later themes). */
const LATE_COIN_CHANCE = 0.4
const enemy = (id: EnemyId, name: string, hp: number, speed: number, damage: number, ranged = false): EnemyDef => ({
  id, name, hp, speed, damage, coinChance: COIN_CHANCE, coinAmount: 1, ranged,
})
const elite = (id: EnemyId, name: string, hp: number, speed: number, damage: number): EnemyDef => ({
  id, name, hp, speed, damage, coinChance: 1, coinAmount: 5, ranged: false,
})
/** Keeps its distance, never shoots (`EnemyDef.support`). */
const support = (id: EnemyId, name: string, hp: number, speed: number, damage: number): EnemyDef => ({ ...enemy(id, name, hp, speed, damage), support: true })
/** A normal enemy of a later theme: drops coins more often. */
const late = (def: EnemyDef): EnemyDef => ({ ...def, coinChance: LATE_COIN_CHANCE })
const boss = (id: EnemyId, name: string, hp: number, speed: number, damage: number): EnemyDef => ({
  id, name, hp, speed, damage, coinChance: 0, coinAmount: 0, ranged: false,
})
const hpMult = (wave: number): number => 1 + 0.25 * (wave - 1)

/** The seven themes in unlock order (spec 2026-11-25 stage structure §5). */
export const STAGE_ORDER: readonly StageId[] = ['forest', 'swamp', 'camp', 'fortress', 'dungeon', 'hell', 'abyss']

/** Display info for every theme, with or without content. `bossName` is null until the theme has content. */
export const STAGE_INFO: Readonly<Record<StageId, { name: string; bossName: string | null }>> = {
  forest: { name: '숲', bossName: '거대 슬라임' },
  swamp: { name: '늪지대', bossName: '거대 개구리' },
  camp: { name: '캠프', bossName: '오크 족장' },
  fortress: { name: '요새', bossName: '오가' },
  dungeon: { name: '던전', bossName: '해골 왕' },
  hell: { name: '지옥', bossName: null },
  abyss: { name: '심연', bossName: null },
}

/** Playable content per theme. Themes without an entry show as 「준비 중」 and are skipped by the unlock order. Read through `stageDef`. */
export const STAGES: Readonly<Partial<Record<StageId, StageDef>>> = {
  forest: {
    id: 'forest',
    name: '숲',
    hpScale: 1,
    theme: { puddles: false, layers: 'meadow' },
    enemies: {
      slime: enemy('slime', '늪 슬라임', 22, 28, 8),
      imp: enemy('imp', '임프', 8, 75, 4),
      goblin: enemy('goblin', '고블린', 14, 45, 6),
      orc: elite('orc', '오크 전사', 110, 38, 12),
      'giant-slime': boss('giant-slime', '거대 슬라임', 1, 24, 15),
    },
    waves: [
      { duration: 30, hpMult: hpMult(1), maxAlive: 60, spawns: [{ enemyId: 'goblin', every: 1.0 }, { enemyId: 'imp', every: 2.5 }] },
      { duration: 40, hpMult: hpMult(2), maxAlive: 90, spawns: [{ enemyId: 'goblin', every: 0.8 }, { enemyId: 'imp', every: 1.5 }, { enemyId: 'slime', every: 3 }] },
      { duration: 50, hpMult: hpMult(3), maxAlive: 120, spawns: [{ enemyId: 'goblin', every: 0.6 }, { enemyId: 'imp', every: 1.0 }, { enemyId: 'slime', every: 2 }] },
      { duration: 60, hpMult: hpMult(4), maxAlive: 160, spawns: [{ enemyId: 'goblin', every: 0.5 }, { enemyId: 'imp', every: 0.8 }, { enemyId: 'slime', every: 1.5 }, { enemyId: 'orc', every: 10 }] },
      { duration: 60, hpMult: hpMult(5), maxAlive: 200, spawns: [{ enemyId: 'goblin', every: 0.4 }, { enemyId: 'imp', every: 0.6 }, { enemyId: 'slime', every: 1.2 }, { enemyId: 'orc', every: 6 }] },
    ],
    boss: { enemyId: 'giant-slime', hp: 5000, minionHpMult: hpMult(5), minions: [{ enemyId: 'goblin', every: 1.0 }, { enemyId: 'imp', every: 1.5 }] },
  },
  swamp: {
    id: 'swamp',
    name: '늪지대',
    hpScale: 1.15,
    theme: { puddles: true, layers: 'bog' },
    enemies: {
      frog: enemy('frog', '개구리', 12, 60, 6),
      'tiny-slug': enemy('tiny-slug', '작은 민달팽이', 8, 70, 4),
      slug: enemy('slug', '민달팽이', 24, 30, 8),
      mushroom: enemy('mushroom', '버섯', 45, 22, 10),
      muddy: elite('muddy', '진흙 덩어리', 130, 34, 13),
      'giant-frog': boss('giant-frog', '거대 개구리', 1, 26, 16),
    },
    waves: [
      { duration: 30, hpMult: hpMult(1), maxAlive: 60, spawns: [{ enemyId: 'frog', every: 1.0 }, { enemyId: 'tiny-slug', every: 2.5 }] },
      { duration: 40, hpMult: hpMult(2), maxAlive: 90, spawns: [{ enemyId: 'frog', every: 0.8 }, { enemyId: 'tiny-slug', every: 1.5 }, { enemyId: 'slug', every: 3 }] },
      { duration: 50, hpMult: hpMult(3), maxAlive: 120, spawns: [{ enemyId: 'frog', every: 0.6 }, { enemyId: 'tiny-slug', every: 1.0 }, { enemyId: 'slug', every: 2 }, { enemyId: 'mushroom', every: 6 }] },
      { duration: 60, hpMult: hpMult(4), maxAlive: 160, spawns: [{ enemyId: 'frog', every: 0.5 }, { enemyId: 'tiny-slug', every: 0.8 }, { enemyId: 'slug', every: 1.5 }, { enemyId: 'mushroom', every: 4 }, { enemyId: 'muddy', every: 10 }] },
      { duration: 60, hpMult: hpMult(5), maxAlive: 200, spawns: [{ enemyId: 'frog', every: 0.4 }, { enemyId: 'tiny-slug', every: 0.6 }, { enemyId: 'slug', every: 1.2 }, { enemyId: 'mushroom', every: 3 }, { enemyId: 'muddy', every: 6 }] },
    ],
    boss: { enemyId: 'giant-frog', hp: 5500, minionHpMult: hpMult(5), minions: [{ enemyId: 'frog', every: 1.0 }, { enemyId: 'tiny-slug', every: 1.5 }] },
  },
  camp: {
    id: 'camp',
    name: '캠프',
    hpScale: 1.1,
    theme: { puddles: false, layers: 'camp', campfires: true },
    enemies: {
      goblin: late(enemy('goblin', '고블린', 14, 45, 6)),
      orc: late(enemy('orc', '오크 전사', 30, 38, 9)),
      'orc-shaman': late(enemy('orc-shaman', '오크 주술사', 26, 32, 7, true)),
      'masked-orc': elite('masked-orc', '가면 오크', 120, 30, 13),
      'orc-chief': boss('orc-chief', '오크 족장', 1, 28, 17),
    },
    waves: [
      // wave 1 is goblins only (orcs from wave 2): about the swamp's opening pressure at 1.25× HP
      { duration: 30, hpMult: hpMult(1), maxAlive: 60, spawns: [{ enemyId: 'goblin', every: 1.0 }] },
      { duration: 40, hpMult: hpMult(2), maxAlive: 90, spawns: [{ enemyId: 'goblin', every: 0.8 }, { enemyId: 'orc', every: 2 }] },
      { duration: 50, hpMult: hpMult(3), maxAlive: 120, spawns: [{ enemyId: 'goblin', every: 0.6 }, { enemyId: 'orc', every: 1.5 }, { enemyId: 'orc-shaman', every: 4 }] },
      { duration: 60, hpMult: hpMult(4), maxAlive: 160, spawns: [{ enemyId: 'goblin', every: 0.5 }, { enemyId: 'orc', every: 1.2 }, { enemyId: 'orc-shaman', every: 3 }, { enemyId: 'masked-orc', every: 10 }] },
      { duration: 60, hpMult: hpMult(5), maxAlive: 200, spawns: [{ enemyId: 'goblin', every: 0.4 }, { enemyId: 'orc', every: 1.0 }, { enemyId: 'orc-shaman', every: 2.5 }, { enemyId: 'masked-orc', every: 6 }] },
    ],
    boss: { enemyId: 'orc-chief', hp: 5500, minionHpMult: hpMult(5), minions: [{ enemyId: 'goblin', every: 1.0 }, { enemyId: 'orc', every: 2.5 }] },
  },
  fortress: {
    id: 'fortress',
    name: '요새',
    hpScale: 1.12,
    theme: { puddles: false, layers: 'fortress', spikes: true },
    enemies: {
      goblin: late(enemy('goblin', '고블린', 14, 45, 6)),
      'orc-soldier': late(enemy('orc-soldier', '오크 병사', 40, 36, 10)),
      'orc-archer': late(enemy('orc-archer', '오크 궁수', 24, 34, 7, true)),
      'orc-shaman': late(support('orc-shaman', '오크 주술사', 26, 32, 7)),
      'masked-orc': elite('masked-orc', '가면 오크', 130, 30, 13),
      ogre: boss('ogre', '오가', 1, 26, 18),
    },
    waves: [
      // wave pressure, shaman shields included, kept between the camp and the dungeon (2026-11-25 tuning)
      { duration: 30, hpMult: hpMult(1), maxAlive: 60, spawns: [{ enemyId: 'goblin', every: 1.0 }, { enemyId: 'orc-soldier', every: 8 }] },
      { duration: 40, hpMult: hpMult(2), maxAlive: 90, spawns: [{ enemyId: 'goblin', every: 0.8 }, { enemyId: 'orc-soldier', every: 3 }, { enemyId: 'orc-archer', every: 6 }] },
      { duration: 50, hpMult: hpMult(3), maxAlive: 120, spawns: [{ enemyId: 'goblin', every: 0.6 }, { enemyId: 'orc-soldier', every: 3 }, { enemyId: 'orc-archer', every: 4 }, { enemyId: 'orc-shaman', every: 6 }] },
      { duration: 60, hpMult: hpMult(4), maxAlive: 160, spawns: [{ enemyId: 'goblin', every: 0.5 }, { enemyId: 'orc-soldier', every: 2 }, { enemyId: 'orc-archer', every: 3 }, { enemyId: 'orc-shaman', every: 6 }, { enemyId: 'masked-orc', every: 10 }] },
      { duration: 60, hpMult: hpMult(5), maxAlive: 200, spawns: [{ enemyId: 'goblin', every: 0.4 }, { enemyId: 'orc-soldier', every: 1.5 }, { enemyId: 'orc-archer', every: 3.5 }, { enemyId: 'orc-shaman', every: 5 }, { enemyId: 'masked-orc', every: 6 }] },
    ],
    boss: { enemyId: 'ogre', hp: 4500, minionHpMult: hpMult(5), minions: [{ enemyId: 'orc-soldier', every: 1.7 }, { enemyId: 'orc-archer', every: 8 }] },
  },
  dungeon: {
    id: 'dungeon',
    name: '던전',
    hpScale: 1.3,
    theme: { puddles: false, layers: 'dungeon' },
    enemies: {
      skeleton: late(enemy('skeleton', '해골', 18, 45, 7)),
      zombie: late(enemy('zombie', '꼬마 좀비', 10, 72, 5)),
      necromancer: late(enemy('necromancer', '강령술사', 24, 30, 9, true)),
      'big-zombie': elite('big-zombie', '거대 좀비', 160, 35, 14),
      'skeleton-soldier': late(enemy('skeleton-soldier', '해골 병사', 40, 34, 9)),
      'skeleton-archer': late(enemy('skeleton-archer', '해골 궁수', 20, 36, 6, true)),
      // only from treasure chests (dungeon spec §1): always drops 6 coins
      mimic: elite('mimic', '미믹', 80, 60, 9),
      'skeleton-king': boss('skeleton-king', '해골 왕', 1, 28, 17),
      // the old dungeon boss, kept (with its art and attacks) for the hell theme; no longer spawned here
      'big-demon': boss('big-demon', '대악마', 1, 30, 18),
    },
    waves: [
      { duration: 30, hpMult: hpMult(1), maxAlive: 60, spawns: [{ enemyId: 'skeleton', every: 1.0 }, { enemyId: 'zombie', every: 2.5 }] },
      // first pass (2026-11-25): soldiers from W2 and archers from W3 take over part of the skeleton / zombie /
      // necromancer rates at about the same pressure; the balance session retunes
      { duration: 40, hpMult: hpMult(2), maxAlive: 90, spawns: [{ enemyId: 'skeleton', every: 0.9 }, { enemyId: 'zombie', every: 1.5 }, { enemyId: 'necromancer', every: 4 }, { enemyId: 'skeleton-soldier', every: 5 }] },
      { duration: 50, hpMult: hpMult(3), maxAlive: 120, spawns: [{ enemyId: 'skeleton', every: 0.7 }, { enemyId: 'zombie', every: 1.2 }, { enemyId: 'necromancer', every: 4 }, { enemyId: 'skeleton-soldier', every: 4 }, { enemyId: 'skeleton-archer', every: 6 }] },
      { duration: 60, hpMult: hpMult(4), maxAlive: 160, spawns: [{ enemyId: 'skeleton', every: 0.6 }, { enemyId: 'zombie', every: 1.0 }, { enemyId: 'necromancer', every: 3.5 }, { enemyId: 'skeleton-soldier', every: 3 }, { enemyId: 'skeleton-archer', every: 5 }, { enemyId: 'big-zombie', every: 10 }] },
      { duration: 60, hpMult: hpMult(5), maxAlive: 200, spawns: [{ enemyId: 'skeleton', every: 0.5 }, { enemyId: 'zombie', every: 0.8 }, { enemyId: 'necromancer', every: 3 }, { enemyId: 'skeleton-soldier', every: 2.5 }, { enemyId: 'skeleton-archer', every: 4 }, { enemyId: 'big-zombie', every: 6 }] },
    ],
    boss: { enemyId: 'skeleton-king', hp: 4500, minionHpMult: hpMult(5), minions: [{ enemyId: 'skeleton', every: 1.0 }, { enemyId: 'zombie', every: 1.5 }] },
  },
}

/**
 * Themes being built that are not playable yet (not in STAGES, so no unlock, no menu): reachable only through dev
 * battles (`?dev=battle&stage=hell`). Hell (hell spec §0) waits for its approved floor before it moves into STAGES;
 * its waves are a first pass for the balance session.
 */
export const DRAFT_STAGES: Readonly<Partial<Record<StageId, StageDef>>> = {
  hell: {
    id: 'hell',
    name: '지옥',
    hpScale: 1.35,
    theme: { puddles: false, layers: 'hell' },
    enemies: {
      imp: late(enemy('imp', '임프', 8, 75, 4)),
      chort: late(enemy('chort', '초르트', 36, 40, 10)),
      wogol: late(enemy('wogol', '워골', 22, 34, 8, true)),
      'chort-brute': elite('chort-brute', '성난 초르트', 150, 38, 14),
      'big-demon': boss('big-demon', '대악마', 1, 30, 18),
    },
    waves: [
      // balance first pass (2026-11-26): about 12 % above the dungeon's HP/s on every wave; the extra comes from chorts
      // (the charge is the theme's threat), wogol fireballs at under half the dungeon's ranged rate
      { duration: 30, hpMult: hpMult(1), maxAlive: 60, spawns: [{ enemyId: 'imp', every: 0.8 }, { enemyId: 'chort', every: 2.5 }] },
      { duration: 40, hpMult: hpMult(2), maxAlive: 90, spawns: [{ enemyId: 'imp', every: 0.6 }, { enemyId: 'chort', every: 1.3 }, { enemyId: 'wogol', every: 10 }] },
      { duration: 50, hpMult: hpMult(3), maxAlive: 120, spawns: [{ enemyId: 'imp', every: 0.45 }, { enemyId: 'chort', every: 1.0 }, { enemyId: 'wogol', every: 6 }] },
      { duration: 60, hpMult: hpMult(4), maxAlive: 160, spawns: [{ enemyId: 'imp', every: 0.4 }, { enemyId: 'chort', every: 0.75 }, { enemyId: 'wogol', every: 5 }, { enemyId: 'chort-brute', every: 10 }] },
      { duration: 60, hpMult: hpMult(5), maxAlive: 200, spawns: [{ enemyId: 'imp', every: 0.35 }, { enemyId: 'chort', every: 0.6 }, { enemyId: 'wogol', every: 4 }, { enemyId: 'chort-brute', every: 6 }] },
    ],
    boss: { enemyId: 'big-demon', hp: 5000, minionHpMult: hpMult(5), minions: [{ enemyId: 'imp', every: 1.0 }, { enemyId: 'wogol', every: 4 }] },
  },
}

/** The theme has playable content. */
export function isAvailable(id: StageId): boolean {
  return Object.hasOwn(STAGES, id) && STAGES[id] !== undefined
}

/** The content of a theme (a draft one too, for dev battles); throws for a theme that has none yet. */
export function stageDef(id: StageId): StageDef {
  const def = STAGES[id] ?? DRAFT_STAGES[id]
  if (!def) throw new Error(`No content for stage ${id}`)
  return def
}
