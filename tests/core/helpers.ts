import { createMeta } from '../../src/core/meta'
import { applyRun, createRun } from '../../src/core/run'
import type { RunCommand, RunState } from '../../src/core/types'

export const freshMeta = createMeta

export function newRun(patch: Partial<RunState> = {}): RunState {
  return { ...createRun({ seed: 11, characterId: 'squire', stageId: 'forest', meta: createMeta() }), ...patch }
}

/** Applies commands in order and fails loudly on the first rejection. */
export function play(state: RunState, ...commands: RunCommand[]): RunState {
  return commands.reduce((s, c) => {
    const result = applyRun(s, c)
    const rejected = result.events.find((e) => e.type === 'rejected')
    if (rejected) throw new Error(`${c.type} rejected: ${JSON.stringify(rejected)}`)
    return result.state
  }, state)
}

/** A run sitting in prep 1 with plenty of coins. */
export function inPrep(coins = 100): RunState {
  return { ...play(newRun(), { type: 'waveEnded', coins: 0, alive: true }), coins }
}
