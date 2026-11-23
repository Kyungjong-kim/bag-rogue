import { describe, expect, it, vi } from 'vitest'
import { applyMeta, createMeta } from '../../src/core/meta'
import { Store } from '../../src/store/store'

describe('Store', () => {
  it('applies commands, returns events and notifies listeners (rejections too)', () => {
    const store = new Store({ ...createMeta(), stars: 4 }, applyMeta)
    const listener = vi.fn()
    store.subscribe(listener)
    expect(store.dispatch({ type: 'buyUpgrade', key: 'maxHp' })).toEqual([{ type: 'rejected', reason: 'notEnoughStars' }])
    expect(listener).toHaveBeenCalledWith([{ type: 'rejected', reason: 'notEnoughStars' }], store.getState())
    store.dispatch({ type: 'tutorialSeen', key: 'firstPrep' })
    expect(store.getState().tutorial.firstPrep).toBe(true)
  })

  it('stops notifying after unsubscribe', () => {
    const store = new Store(createMeta(), applyMeta)
    const listener = vi.fn()
    store.subscribe(listener)()
    store.dispatch({ type: 'tutorialSeen', key: 'firstPrep' })
    expect(listener).not.toHaveBeenCalled()
  })

  it('replaces the state and notifies listeners without events', () => {
    const store = new Store(1, (n: number, by: number) => ({ state: n + by, events: [by] }))
    const seen: [number[], number][] = []
    store.subscribe((events, state) => seen.push([events, state]))
    store.replace(10)
    expect(store.getState()).toBe(10)
    expect(seen).toEqual([[[], 10]])
  })
})
