import type { StageId, UnlockId } from '../types'

export interface EnemyDef {
  id: string
  name: string
  hp: number
  speed: number
  damage: number
  /** Expected coins per kill (normal enemies drop 1 coin with this chance). */
  coin: number
  ranged: boolean
}

export interface SpawnRule {
  enemyId: string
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
  enemyId: string
  hp: number
  minions: SpawnRule[]
}

export interface StageDef {
  id: StageId
  name: string
  /** Extra enemy HP multiplier on top of each wave's hpMult. */
  hpScale: number
  enemies: Readonly<Record<string, EnemyDef>>
  waves: WaveDef[]
  boss: BossDef
  unlock: UnlockId | null
}

const COIN_CHANCE = 0.3
const enemy = (id: string, name: string, hp: number, speed: number, damage: number, coin = COIN_CHANCE, ranged = false): EnemyDef => ({
  id, name, hp, speed, damage, coin, ranged,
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
      orc: enemy('orc', '오크 전사', 110, 38, 12, 5),
      'giant-slime': enemy('giant-slime', '거대 슬라임', 1, 24, 15, 0),
    },
    waves: [
      { duration: 30, hpMult: hpMult(1), maxAlive: 60, spawns: [{ enemyId: 'goblin', every: 1.0 }, { enemyId: 'imp', every: 2.5 }] },
      { duration: 40, hpMult: hpMult(2), maxAlive: 90, spawns: [{ enemyId: 'goblin', every: 0.8 }, { enemyId: 'imp', every: 1.5 }, { enemyId: 'slime', every: 3 }] },
      { duration: 50, hpMult: hpMult(3), maxAlive: 120, spawns: [{ enemyId: 'goblin', every: 0.6 }, { enemyId: 'imp', every: 1.0 }, { enemyId: 'slime', every: 2 }] },
      { duration: 60, hpMult: hpMult(4), maxAlive: 160, spawns: [{ enemyId: 'goblin', every: 0.5 }, { enemyId: 'imp', every: 0.8 }, { enemyId: 'slime', every: 1.5 }, { enemyId: 'orc', every: 10 }] },
      { duration: 60, hpMult: hpMult(5), maxAlive: 200, spawns: [{ enemyId: 'goblin', every: 0.4 }, { enemyId: 'imp', every: 0.6 }, { enemyId: 'slime', every: 1.2 }, { enemyId: 'orc', every: 6 }] },
    ],
    boss: { enemyId: 'giant-slime', hp: 5000, minions: [{ enemyId: 'goblin', every: 1.0 }, { enemyId: 'imp', every: 1.5 }] },
  },
  crypt: {
    id: 'crypt',
    name: '지하묘지',
    hpScale: 1.5,
    unlock: 'crypt',
    enemies: {
      skeleton: enemy('skeleton', '해골', 18, 45, 7),
      zombie: enemy('zombie', '꼬마 좀비', 10, 80, 5),
      necromancer: enemy('necromancer', '강령술사', 24, 30, 9, COIN_CHANCE, true),
      'big-zombie': enemy('big-zombie', '거대 좀비', 160, 35, 14, 5),
      'big-demon': enemy('big-demon', '대악마', 1, 30, 18, 0),
    },
    waves: [
      { duration: 30, hpMult: hpMult(1), maxAlive: 60, spawns: [{ enemyId: 'skeleton', every: 1.0 }, { enemyId: 'zombie', every: 2.5 }] },
      { duration: 40, hpMult: hpMult(2), maxAlive: 90, spawns: [{ enemyId: 'skeleton', every: 0.8 }, { enemyId: 'zombie', every: 1.5 }, { enemyId: 'necromancer', every: 4 }] },
      { duration: 50, hpMult: hpMult(3), maxAlive: 120, spawns: [{ enemyId: 'skeleton', every: 0.6 }, { enemyId: 'zombie', every: 1.0 }, { enemyId: 'necromancer', every: 3 }] },
      { duration: 60, hpMult: hpMult(4), maxAlive: 160, spawns: [{ enemyId: 'skeleton', every: 0.5 }, { enemyId: 'zombie', every: 0.8 }, { enemyId: 'necromancer', every: 2.5 }, { enemyId: 'big-zombie', every: 10 }] },
      { duration: 60, hpMult: hpMult(5), maxAlive: 200, spawns: [{ enemyId: 'skeleton', every: 0.4 }, { enemyId: 'zombie', every: 0.6 }, { enemyId: 'necromancer', every: 2 }, { enemyId: 'big-zombie', every: 6 }] },
    ],
    boss: { enemyId: 'big-demon', hp: 4500, minions: [{ enemyId: 'skeleton', every: 1.0 }, { enemyId: 'zombie', every: 1.5 }] },
  },
}
