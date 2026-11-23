import { describe, expect, it } from 'vitest'
import { toRunCommand } from '../../src/battle/result'

describe('toRunCommand', () => {
  it('maps wave outcomes', () => {
    expect(toRunCommand({ kind: 'wave', index: 2 }, { kind: 'cleared', coins: 9 })).toEqual({ type: 'waveEnded', coins: 9, alive: true })
    expect(toRunCommand({ kind: 'wave', index: 2 }, { kind: 'died' })).toEqual({ type: 'waveEnded', coins: 0, alive: false })
  })

  it('maps boss outcomes', () => {
    expect(toRunCommand({ kind: 'boss' }, { kind: 'cleared', coins: 3 })).toEqual({ type: 'bossEnded', coins: 3, win: true })
    expect(toRunCommand({ kind: 'boss' }, { kind: 'died' })).toEqual({ type: 'bossEnded', coins: 0, win: false })
  })

  it('maps abandoning a wave round to abandon', () => {
    expect(toRunCommand({ kind: 'wave', index: 1 }, { kind: 'abandoned' })).toEqual({ type: 'abandon' })
  })

  it('maps quitting from the pause menu to abandon', () => {
    expect(toRunCommand({ kind: 'boss' }, { kind: 'abandoned' })).toEqual({ type: 'abandon' })
  })
})
