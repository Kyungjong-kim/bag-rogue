import type { Loadout } from '../core/bag/loadout'
import type { CharacterId, StageId } from '../core/types'
import type { Round } from './enemies'

export interface BattleConfig {
  stageId: StageId
  round: Round
  characterId: CharacterId
  loadout: Loadout
  seed: number
  /** Dev training room: no timer, no death, keeps this many enemies around. */
  training?: { enemies: number }
}

/** Emitted on `game.events` once the round is over (after the end banner). */
export const BATTLE_ENDED = 'battle-ended'
