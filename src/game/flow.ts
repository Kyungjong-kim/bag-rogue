import type Phaser from 'phaser'
import { BATTLE_ENDED } from '../battle/config'
import type { BattleResult } from '../battle/result'
import { screenFor, type ScreenStore } from '../flow/screen'
import type { GameSession, Step } from '../flow/session'

const GAME_SCENES = ['battle', 'prep'] as const

/**
 * Connects GameSession steps to the screen: battle and prep run as Phaser scenes, everything else is a React
 * menu (title, result). Battles report back through BATTLE_ENDED. Returns `goTo` (also in the registry).
 */
export function startFlow(game: Phaser.Game, session: GameSession, screens: ScreenStore): (step: Step) => void {
  // No scene runs behind a React menu, so the loop sleeps there (battery). A queued scene stop only
  // runs inside a frame, so sleeping waits for the next render, and a later wake cancels it.
  let wantSleep = false
  const sleepSoon = (): void => {
    wantSleep = true
    game.events.once('postrender', () => {
      if (wantSleep) game.loop.sleep()
    })
  }
  const goTo = (step: Step): void => {
    const inGame = step.kind === 'battle' || step.kind === 'prep'
    wantSleep = false
    if (inGame) game.loop.wake()
    for (const key of GAME_SCENES) if (game.scene.isActive(key) || game.scene.isPaused(key)) game.scene.stop(key)
    screens.dispatch(screenFor(step))
    if (step.kind === 'battle') game.scene.start('battle', step.config)
    else if (step.kind === 'prep') game.scene.start('prep')
    if (!inGame) sleepSoon()
  }
  game.registry.set('session', session)
  game.registry.set('goTo', goTo)
  game.events.on(BATTLE_ENDED, (result: BattleResult) => goTo(session.reportBattle(result)))
  goTo(session.step())
  return goTo
}
