import { createMeta } from '../../src/core/meta'
import { cellKey } from '../../src/core/bag/grid'
import { applyRun, createRun } from '../../src/core/run'
import type { RunCommand, RunState } from '../../src/core/types'

export const freshMeta = createMeta

/**
 * Moves a run's bag (cells and items) so its top-left is (0, 0). Real runs start with the bag centred on the
 * board; rule tests use top-left coordinates, which is the same geometry shifted.
 */
export function atOrigin(run: RunState): RunState {
  const xs = run.bag.cells.map((k) => Number(k.split(',')[0]))
  const ys = run.bag.cells.map((k) => Number(k.split(',')[1]))
  const dx = Math.min(...xs)
  const dy = Math.min(...ys)
  return {
    ...run,
    bag: {
      cells: run.bag.cells.map((k) => {
        const [x, y] = k.split(',').map(Number)
        return cellKey((x ?? 0) - dx, (y ?? 0) - dy)
      }),
      items: run.bag.items.map((i) => ({ ...i, x: i.x - dx, y: i.y - dy })),
    },
  }
}

export function newRun(patch: Partial<RunState> = {}): RunState {
  return { ...atOrigin(createRun({ seed: 11, characterId: 'squire', stageId: 'forest', meta: createMeta() })), ...patch }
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
