import { afterEach, describe, expect, it, vi } from 'vitest'
import { createMeta } from '../../src/core/meta'
import { createRun } from '../../src/core/run'
import { serialize } from '../../src/core/save'
import { META_KEY, RUN_KEY, backupKey, clearRun, createDebouncer, loadMeta, loadRun, writeMeta, writeRun } from '../../src/save/storage'
import { MemoryStorage, throwingStorage } from '../flow/memoryStorage'

const run = () => createRun({ seed: 3, characterId: 'squire', stageId: 'forest', meta: createMeta() })

describe('storage', () => {
  it('reports empty, loaded and unavailable storage', () => {
    const s = new MemoryStorage()
    expect(loadMeta(s)).toEqual({ kind: 'empty' })
    writeMeta(s, createMeta())
    expect(loadMeta(s)).toEqual({ kind: 'loaded', data: createMeta() })
    expect(loadMeta(null)).toEqual({ kind: 'unavailable' })
    expect(loadMeta(throwingStorage)).toEqual({ kind: 'unavailable' })
  })

  it('backs up and removes a corrupt save', () => {
    const s = new MemoryStorage()
    s.setItem(RUN_KEY, '{broken')
    expect(loadRun(s)).toEqual({ kind: 'corrupt' })
    expect(s.getItem(backupKey(RUN_KEY))).toBe('{broken')
    expect(s.getItem(RUN_KEY)).toBeNull()
  })

  it('writes and clears the run', () => {
    const s = new MemoryStorage()
    const r = run()
    expect(writeRun(s, r)).toBe(true)
    expect(s.getItem(RUN_KEY)).toBe(serialize(r))
    clearRun(s)
    expect(s.getItem(RUN_KEY)).toBeNull()
    expect(s.getItem(META_KEY)).toBeNull()
  })

  it('never throws when storage is blocked', () => {
    expect(writeRun(throwingStorage, run())).toBe(false)
    expect(writeMeta(null, createMeta())).toBe(false)
    expect(() => clearRun(throwingStorage)).not.toThrow()
  })
})

describe('createDebouncer', () => {
  afterEach(() => {
    vi.useRealTimers()
  })

  it('runs once after the last schedule, flushes and cancels', () => {
    vi.useFakeTimers()
    const fn = vi.fn()
    const d = createDebouncer(fn, 300)
    d.schedule()
    d.schedule()
    vi.advanceTimersByTime(299)
    expect(fn).not.toHaveBeenCalled()
    vi.advanceTimersByTime(1)
    expect(fn).toHaveBeenCalledTimes(1)
    d.schedule()
    d.flush()
    expect(fn).toHaveBeenCalledTimes(2)
    d.schedule()
    d.cancel()
    vi.advanceTimersByTime(1000)
    expect(fn).toHaveBeenCalledTimes(2)
    d.flush()
    expect(fn).toHaveBeenCalledTimes(2)
  })
})
