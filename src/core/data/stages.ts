import type { StageId, UnlockId } from '../types'

export type EnemyId =
  | 'slime'
  | 'imp'
  | 'goblin'
  | 'orc'
  | 'giant-slime'
  | 'skeleton'
  | 'zombie'
  | 'necromancer'
  | 'big-zombie'
  | 'big-demon'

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

export interface StageDef {
  id: StageId
  name: string
  /** Extra enemy HP multiplier on top of each wave's hpMult. */
  hpScale: number
  enemies: Readonly<Partial<Record<EnemyId, EnemyDef>>>
  waves: WaveDef[]
  boss: BossDef
  unlock: UnlockId | null
}

const COIN_CHANCE = 0.3
const enemy = (id: EnemyId, name: string, hp: number, speed: number, damage: number, ranged = false): EnemyDef => ({
  id, name, hp, speed, damage, coinChance: COIN_CHANCE, coinAmount: 1, ranged,
})
const elite = (id: EnemyId, name: string, hp: number, speed: number, damage: number): EnemyDef => ({
  id, name, hp, speed, damage, coinChance: 1, coinAmount: 5, ranged: false,
})
const boss = (id: EnemyId, name: string, hp: number, speed: number, damage: number): EnemyDef => ({
  id, name, hp, speed, damage, coinChance: 0, coinAmount: 0, ranged: false,
})
const hpMult = (wave: number): number => 1 + 0.25 * (wave - 1)

export const STAGES: Readonly<Record<StageId, StageDef>> = {
  forest: {
    id: 'forest',
    name: '숲길',
    hpScale: 1,
    unlock: null,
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
  crypt: {
    id: 'crypt',
    name: '지하묘지',
    hpScale: 1.5,
    unlock: 'crypt',
    enemies: {
      skeleton: enemy('skeleton', '해골', 18, 45, 7),
      zombie: enemy('zombie', '꼬마 좀비', 10, 72, 5),
      necromancer: enemy('necromancer', '강령술사', 24, 30, 9, true),
      'big-zombie': elite('big-zombie', '거대 좀비', 160, 35, 14),
      'big-demon': boss('big-demon', '대악마', 1, 30, 18),
    },
    waves: [
      { duration: 30, hpMult: hpMult(1), maxAlive: 60, spawns: [{ enemyId: 'skeleton', every: 1.0 }, { enemyId: 'zombie', every: 2.5 }] },
      { duration: 40, hpMult: hpMult(2), maxAlive: 90, spawns: [{ enemyId: 'skeleton', every: 0.8 }, { enemyId: 'zombie', every: 1.5 }, { enemyId: 'necromancer', every: 4 }] },
      { duration: 50, hpMult: hpMult(3), maxAlive: 120, spawns: [{ enemyId: 'skeleton', every: 0.6 }, { enemyId: 'zombie', every: 1.0 }, { enemyId: 'necromancer', every: 3 }] },
      { duration: 60, hpMult: hpMult(4), maxAlive: 160, spawns: [{ enemyId: 'skeleton', every: 0.5 }, { enemyId: 'zombie', every: 0.8 }, { enemyId: 'necromancer', every: 2.5 }, { enemyId: 'big-zombie', every: 10 }] },
      { duration: 60, hpMult: hpMult(5), maxAlive: 200, spawns: [{ enemyId: 'skeleton', every: 0.4 }, { enemyId: 'zombie', every: 0.6 }, { enemyId: 'necromancer', every: 2 }, { enemyId: 'big-zombie', every: 6 }] },
    ],
    boss: { enemyId: 'big-demon', hp: 4500, minionHpMult: hpMult(5), minions: [{ enemyId: 'skeleton', every: 1.0 }, { enemyId: 'zombie', every: 1.5 }] },
  },
}
