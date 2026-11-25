import { describe, expect, it } from 'vitest'
import { createMeta } from '../../src/core/meta'
import { parseMeta, parseRun, serialize } from '../../src/core/save'
import type { RunState } from '../../src/core/types'
import { NOTICES, GameSession } from '../../src/flow/session'
import { META_KEY, RUN_KEY } from '../../src/save/storage'
import { MemoryStorage } from './memoryStorage'

const seeds = (...values: number[]) => {
  let i = 0
  return () => values[i++ % values.length] ?? 1
}
const session = (storage = new MemoryStorage()) => ({ storage, s: new GameSession({ storage, randomSeed: seeds(42, 43), runSaveDelayMs: 0 }) })
const savedRun = (storage: MemoryStorage): RunState | null => {
  const text = storage.getItem(RUN_KEY)
  const parsed = text ? parseRun(text) : null
  return parsed?.ok ? parsed.data : null
}

describe('GameSession', () => {
  it('starts idle, then a new run goes straight to wave 1 and is saved', () => {
    const { s, storage } = session()
    expect(s.step()).toEqual({ kind: 'idle' })
    const step = s.startRun()
    expect(step.kind).toBe('battle')
    if (step.kind !== 'battle') return
    expect(step.config).toMatchObject({ stageId: 'forest', characterId: 'squire', round: { kind: 'wave', index: 1 } })
    expect(step.config.loadout.weapons.map((w) => w.weaponId)).toEqual(['longsword'])
    expect(savedRun(storage)?.phase).toEqual({ type: 'wave', index: 1 })
  })

  it('uses a different battle seed per round', () => {
    const { s } = session()
    const first = s.startRun()
    s.reportBattle({ kind: 'cleared', coins: 0 })
    const second = s.nextWave()
    expect(first.kind === 'battle' && second.kind === 'battle' && first.config.seed !== second.config.seed).toBe(true)
  })

  it('goes to prep after a cleared wave and saves prep commands', () => {
    const { s, storage } = session()
    s.startRun()
    expect(s.reportBattle({ kind: 'cleared', coins: 9 })).toEqual({ kind: 'prep' })
    expect(s.run?.coins).toBe(14)
    s.dispatchPrep({ type: 'reroll' })
    s.flush()
    expect(savedRun(storage)?.shop.rerolls).toBe(1)
  })

  it('saves immediately when a cleared wave enters prep, without waiting for the debounce', () => {
    const storage = new MemoryStorage()
    const s = new GameSession({ storage, randomSeed: seeds(42), runSaveDelayMs: 60_000 })
    s.startRun()
    expect(savedRun(storage)?.phase).toEqual({ type: 'wave', index: 1 })
    s.reportBattle({ kind: 'cleared', coins: 9 })
    expect(savedRun(storage)?.phase).toEqual({ type: 'prep', index: 1 })
    expect(savedRun(storage)?.coins).toBe(14)
  })

  it('debounces prep commands but writes startRun and nextWave at once', () => {
    const storage = new MemoryStorage()
    const s = new GameSession({ storage, randomSeed: seeds(42), runSaveDelayMs: 60_000 })
    s.startRun()
    expect(savedRun(storage)).not.toBeNull()
    s.reportBattle({ kind: 'cleared', coins: 9 })
    s.dispatchPrep({ type: 'reroll' })
    expect(savedRun(storage)?.shop.rerolls).toBe(0)
    s.nextWave()
    expect(savedRun(storage)?.phase).toEqual({ type: 'wave', index: 2 })
    expect(savedRun(storage)?.shop.rerolls).toBe(1)
  })

  it('saves the run immediately in its battle phase on nextWave', () => {
    const { s, storage } = session()
    s.startRun()
    s.reportBattle({ kind: 'cleared', coins: 0 })
    const step = s.nextWave()
    expect(step.kind).toBe('battle')
    expect(savedRun(storage)?.phase).toEqual({ type: 'wave', index: 2 })
  })

  it('settles a lost run into meta, clears the run save and shows the result', () => {
    const { s, storage } = session()
    s.startRun()
    s.reportBattle({ kind: 'cleared', coins: 0 })
    s.nextWave()
    const step = s.reportBattle({ kind: 'died' })
    expect(step).toEqual({ kind: 'result', outcome: { summary: { stageId: 'forest', won: false, reached: 2, coinsEarned: 0, bestStar: 1, gold: 0 }, starsGained: 2, unlocked: [] } })
    expect(s.run).toBeNull()
    expect(storage.getItem(RUN_KEY)).toBeNull()
    const meta = parseMeta(storage.getItem(META_KEY) ?? '')
    expect(meta.ok && meta.data.stars).toBe(2)
    expect(s.dismissResult()).toEqual({ kind: 'idle' })
  })

  it('treats abandon from the pause menu as a loss at that round', () => {
    const { s } = session()
    s.startRun()
    const step = s.reportBattle({ kind: 'abandoned' })
    expect(step.kind === 'result' && step.outcome.summary).toMatchObject({ won: false, reached: 1 })
  })

  describe('abandonRun', () => {
    it('settles a run abandoned in prep at that prep', () => {
      const { s, storage } = session()
      s.startRun()
      s.reportBattle({ kind: 'cleared', coins: 4 })
      s.nextWave()
      s.reportBattle({ kind: 'cleared', coins: 6 })
      expect(s.run?.phase).toEqual({ type: 'prep', index: 2 })
      const coins = s.run?.coinsEarned
      const starsBefore = s.meta.getState().stars
      s.flush()
      expect(savedRun(storage)).not.toBeNull()
      const step = s.abandonRun()
      expect(step.kind).toBe('result')
      if (step.kind !== 'result') return
      expect(step.outcome.summary).toMatchObject({ won: false, reached: 2, coinsEarned: coins })
      expect(step.outcome.starsGained).toBeGreaterThan(0)
      expect(s.meta.getState().stars).toBe(starsBefore + step.outcome.starsGained)
      expect(s.run).toBeNull()
      expect(storage.getItem(RUN_KEY)).toBeNull()
      expect(s.dismissResult()).toEqual({ kind: 'idle' })
    })

    it('does nothing without a run', () => {
      const { s } = session()
      expect(s.abandonRun()).toEqual({ kind: 'idle' })
      expect(s.meta.getState().stars).toBe(0)
    })
  })

  it('records a boss win with clear stars and unlocks', () => {
    const { s } = session()
    s.startRun()
    for (let i = 1; i <= 5; i++) {
      s.reportBattle({ kind: 'cleared', coins: 0 })
      s.nextWave()
    }
    const step = s.reportBattle({ kind: 'cleared', coins: 7 })
    expect(step.kind === 'result' && step.outcome).toMatchObject({ summary: { won: true, reached: 6 }, starsGained: 16, unlocked: ['hunter', 'lightning-orb'], stagesUnlocked: ['swamp'] })
  })

  it('resumes a run saved in prep', () => {
    const { s: first, storage } = session()
    first.startRun()
    first.reportBattle({ kind: 'cleared', coins: 3 })
    first.flush()
    const { s: second } = session(storage)
    expect(second.step()).toEqual({ kind: 'prep' })
    expect(second.run?.coins).toBe(8)
    expect(second.notices).toEqual([])
  })

  it('ends a run interrupted mid-round as a loss at that round', () => {
    const { s: first, storage } = session()
    first.startRun()
    first.reportBattle({ kind: 'cleared', coins: 0 })
    first.nextWave()
    const { s: second } = session(storage)
    const step = second.step()
    expect(step.kind === 'result' && step.outcome.summary).toMatchObject({ won: false, reached: 2 })
    expect(second.notices).toEqual([NOTICES.interrupted])
    expect(storage.getItem(RUN_KEY)).toBeNull()
  })

  it('keeps meta and drops only the run when the run save is corrupt', () => {
    const storage = new MemoryStorage()
    storage.setItem(META_KEY, serialize({ ...createMeta(), stars: 9 }))
    storage.setItem(RUN_KEY, '{broken')
    const { s } = session(storage)
    expect(s.meta.getState().stars).toBe(9)
    expect(s.step()).toEqual({ kind: 'idle' })
    expect(s.notices).toEqual([NOTICES.runCorrupt])
  })

  it('starts fresh with a notice when meta is corrupt or storage is unavailable', () => {
    const storage = new MemoryStorage()
    storage.setItem(META_KEY, 'nope')
    expect(session(storage).s.notices).toEqual([NOTICES.metaCorrupt])
    expect(new GameSession({ storage: null, randomSeed: () => 1 }).notices).toEqual([NOTICES.unavailable])
  })

  it('remembers the last character and stage choice', () => {
    const { s } = session()
    s.startRun({ characterId: 'hunter', stageId: 'dungeon' })
    expect(s.lastChoice).toEqual({ characterId: 'hunter', stageId: 'dungeon' })
  })

  it('resets progress: drops the run and the saved meta', () => {
    const { s, storage } = session()
    s.meta.dispatch({ type: 'runFinished', summary: { stageId: 'forest', won: true, reached: 7, coinsEarned: 120, bestStar: 3, gold: 0 } })
    s.startRun()
    expect(s.meta.getState().stars).toBeGreaterThan(0)
    expect(s.resetProgress()).toEqual({ kind: 'idle' })
    expect(s.run).toBeNull()
    expect(s.meta.getState()).toEqual(createMeta())
    expect(storage.getItem(RUN_KEY)).toBeNull()
    const meta = parseMeta(storage.getItem(META_KEY) ?? '')
    expect(meta.ok && meta.data).toEqual(createMeta())
  })

  it('autoPrep lets a strategy shop, saves and starts the next round', () => {
    const { s, storage } = session()
    s.startRun()
    s.reportBattle({ kind: 'cleared', coins: 30 })
    const before = s.run
    const step = s.autoPrep((run) => ({ ...run, coins: run.coins - 7 }))
    expect(step.kind).toBe('battle')
    expect(s.run?.coins).toBe((before?.coins ?? 0) - 7)
    expect(s.run?.phase).toEqual({ type: 'wave', index: 2 })
    expect(savedRun(storage)?.phase).toEqual({ type: 'wave', index: 2 })
    expect(s.autoPrep((run) => run).kind).toBe('battle') // not in prep: no-op
  })
})

