import type { RunCommand } from '../core/types'
import type { Round } from './enemies'

/** What a battle reports back. Coins are raw (core adds the lucky pendant bonus). */
/** `lastStandUsed`: the player survived a lethal hit with the run's one "한 번 버티기" this round. */
export type BattleResult = { kind: 'cleared'; coins: number; lastStandUsed?: boolean } | { kind: 'died' } | { kind: 'abandoned' }

/** Converts a battle outcome into the run command that records it. Losses report 0 coins. */
export function toRunCommand(round: Round, result: BattleResult): RunCommand {
  if (result.kind === 'abandoned') return { type: 'abandon' }
  const won = result.kind === 'cleared'
  const coins = result.kind === 'cleared' ? result.coins : 0
  if (round.kind === 'boss') return { type: 'bossEnded', coins, win: won }
  const lastStandUsed = result.kind === 'cleared' && result.lastStandUsed === true
  return lastStandUsed ? { type: 'waveEnded', coins, alive: won, lastStandUsed } : { type: 'waveEnded', coins, alive: won }
}
