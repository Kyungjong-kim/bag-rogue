import { WAVE_COUNT } from '../core/constants'
import { stageDef, type EnemyDef, type EnemyId } from '../core/data/stages'
import type { StageId } from '../core/types'

export type Round = { kind: 'wave'; index: number } | { kind: 'boss' }

export interface EnemyStats {
  /** The creature, or 'structure' for a camp tent, war drum, tower, tomb, candelabrum or altar (`BattleWorld.addStructure`). */
  id: EnemyId | 'structure'
  maxHp: number
  speed: number
  damage: number
  coinChance: number
  coinAmount: number
  ranged: boolean
  /** Keeps its distance like `ranged`, fires nothing. */
  support?: boolean
  boss: boolean
  /** Elites always drop a coin pile (the stage tables' `elite()` entries). */
  elite: boolean
}

/** Concrete stats of one enemy in a round: table HP × wave multiplier × stage scale (bosses use their own HP). */
export function enemyStats(stageId: StageId, round: Round, enemyId: EnemyId): EnemyStats {
  const stage = stageDef(stageId)
  const def: EnemyDef | undefined = stage.enemies[enemyId]
  if (!def) throw new Error(`Enemy ${enemyId} is not in stage ${stageId}`)
  const isBoss = round.kind === 'boss' && enemyId === stage.boss.enemyId
  const maxHp = isBoss ? stage.boss.hp : def.hp * roundHpMult(stageId, round)
  return {
    id: enemyId,
    maxHp: Math.round(maxHp),
    speed: def.speed,
    damage: def.damage,
    coinChance: def.coinChance,
    coinAmount: def.coinAmount,
    ranged: def.ranged,
    support: def.support === true,
    boss: isBoss,
    elite: !isBoss && def.coinChance >= 1,
  }
}

/** HP multiplier of non-boss enemies in a round: wave `hpMult` (boss rounds: `minionHpMult`) × stage `hpScale`. */
export function roundHpMult(stageId: StageId, round: Round): number {
  const stage = stageDef(stageId)
  if (round.kind === 'boss') return stage.boss.minionHpMult * stage.hpScale
  const wave = stage.waves[Math.min(round.index, WAVE_COUNT) - 1]
  if (!wave) throw new Error(`No wave ${round.index} in ${stageId}`)
  return wave.hpMult * stage.hpScale
}

/** Coins dropped by one kill, given a random number in [0, 1). */
export function coinDrop(stats: Pick<EnemyStats, 'coinChance' | 'coinAmount'>, roll: number): number {
  return roll < stats.coinChance ? stats.coinAmount : 0
}

/** How many HP thresholds (e.g. [0.5, 0.25]) were crossed going from `before` to `after` (fractions of max HP). */
export function crossedThresholds(before: number, after: number, thresholds: readonly number[]): number {
  return thresholds.filter((t) => before > t && after <= t).length
}
