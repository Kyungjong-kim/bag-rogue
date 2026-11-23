import type Phaser from 'phaser'
import { BATTLE_ENDED } from '../battle/config'
import type { BattleResult } from '../battle/result'
import type { GameSession, Step } from '../flow/session'

const FLOW_SCENES = ['battle', 'prep', 'result'] as const

/**
 * Connects GameSession steps to Phaser scenes: one scene at a time, battles report back through
 * BATTLE_ENDED. Returns the `goTo` function the scenes call (also stored in the registry).
 */
export function startFlow(game: Phaser.Game, session: GameSession): (step: Step) => void {
  const goTo = (step: Step): void => {
    for (const key of FLOW_SCENES) if (game.scene.isActive(key) || game.scene.isPaused(key)) game.scene.stop(key)
    if (step.kind === 'idle') return goTo(session.startRun(session.lastChoice))
    if (step.kind === 'battle') game.scene.start('battle', step.config)
    else if (step.kind === 'prep') game.scene.start('prep')
    else game.scene.start('result', { outcome: step.outcome })
  }
  game.registry.set('session', session)
  game.registry.set('goTo', goTo)
  game.events.on(BATTLE_ENDED, (result: BattleResult) => goTo(session.reportBattle(result)))
  goTo(session.step())
  return goTo
}
