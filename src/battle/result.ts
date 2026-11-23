import type { RunCommand } from '../core/types'
import type { Round } from './enemies'

/** What a battle reports back. Coins are raw (core adds the lucky pendant bonus). */
export type BattleResult = { kind: 'cleared'; coins: number } | { kind: 'died' } | { kind: 'abandoned' }

/** Converts a battle outcome into the run command that records it. Losses report 0 coins. */
export function toRunCommand(round: Round, result: BattleResult): RunCommand {
  if (result.kind === 'abandoned') return { type: 'abandon' }
  const won = result.kind === 'cleared'
  const coins = result.kind === 'cleared' ? result.coins : 0
  return round.kind === 'boss' ? { type: 'bossEnded', coins, win: won } : { type: 'waveEnded', coins, alive: won }
}
