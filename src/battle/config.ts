import type { Loadout } from '../core/bag/loadout'
import type { CharacterId, StageId } from '../core/types'
import type { EnemyId } from '../core/data/stages'
import type { Round } from './enemies'

export interface BattleConfig {
  stageId: StageId
  round: Round
  characterId: CharacterId
  loadout: Loadout
  seed: number
  /** Dev training room: no timer, no death, keeps this many enemies around. */
  /** `enemyId` null = the stage's first-wave spawn mix. */
  training?: { enemies: number; enemyId: EnemyId | null }
  /** Dev (`&gate=1`): a boss round opens the stage gate at once, with no boss. */
  devGate?: boolean
}

/** Emitted on `game.events` once the round is over (after the end banner). */
export const BATTLE_ENDED = 'battle-ended'
