import { Store } from '../store/store'
import type { RunOutcome, Step } from './session'

/** What the player sees: a React menu screen, or the Phaser game (battle or prep). */
export type Screen =
  | { kind: 'title' }
  | { kind: 'select' }
  | { kind: 'progress' }
  | { kind: 'settings' }
  | { kind: 'game' }
  | { kind: 'result'; outcome: RunOutcome }

export type ScreenStore = Store<Screen, Screen, never>

export function createScreenStore(initial: Screen = { kind: 'title' }): ScreenStore {
  return new Store<Screen, Screen, never>(initial, (_state, next) => ({ state: next, events: [] }))
}

/** The screen for a game-flow step: no run → title, a round or prep → the game, a finished run → result. */
export function screenFor(step: Step): Screen {
  if (step.kind === 'idle') return { kind: 'title' }
  if (step.kind === 'result') return { kind: 'result', outcome: step.outcome }
  return { kind: 'game' }
}
