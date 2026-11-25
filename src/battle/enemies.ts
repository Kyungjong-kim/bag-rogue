import { WAVE_COUNT } from '../core/constants'
import { stageDef, type EnemyDef, type EnemyId } from '../core/data/stages'
import type { StageId } from '../core/types'

export type Round = { kind: 'wave'; index: number } | { kind: 'boss' }

export interface EnemyStats {
  id: EnemyId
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
  let maxHp: number
  if (isBoss) maxHp = stage.boss.hp
  else if (round.kind === 'boss') maxHp = def.hp * stage.boss.minionHpMult * stage.hpScale
  else {
    const wave = stage.waves[Math.min(round.index, WAVE_COUNT) - 1]
    if (!wave) throw new Error(`No wave ${round.index} in ${stageId}`)
    maxHp = def.hp * wave.hpMult * stage.hpScale
  }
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

/** Coins dropped by one kill, given a random number in [0, 1). */
export function coinDrop(stats: Pick<EnemyStats, 'coinChance' | 'coinAmount'>, roll: number): number {
  return roll < stats.coinChance ? stats.coinAmount : 0
}

/** How many HP thresholds (e.g. [0.5, 0.25]) were crossed going from `before` to `after` (fractions of max HP). */
export function crossedThresholds(before: number, after: number, thresholds: readonly number[]): number {
  return thresholds.filter((t) => before > t && after <= t).length
}
