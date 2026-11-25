import { describe, expect, it } from 'vitest'
import { createScreenStore, screenFor } from '../../src/flow/screen'
import type { RunOutcome } from '../../src/flow/session'

const outcome: RunOutcome = { summary: { stageId: 'forest', won: false, reached: 2, coinsEarned: 9, bestStar: 1, gold: 0 }, starsGained: 2, unlocked: [], stagesUnlocked: [] }

describe('screens', () => {
  it('maps flow steps to screens', () => {
    expect(screenFor({ kind: 'idle' })).toEqual({ kind: 'title' })
    expect(screenFor({ kind: 'prep' })).toEqual({ kind: 'game' })
    expect(screenFor({ kind: 'result', outcome })).toEqual({ kind: 'result', outcome })
  })

  it('holds the current screen and notifies on change', () => {
    const screens = createScreenStore()
    const seen: string[] = []
    screens.subscribe((_e, s) => seen.push(s.kind))
    screens.dispatch({ kind: 'select' })
    expect(screens.getState()).toEqual({ kind: 'select' })
    expect(seen).toEqual(['select'])
  })
})
