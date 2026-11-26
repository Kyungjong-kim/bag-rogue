import { describe, expect, it } from 'vitest'
import { applyMeta, createMeta } from '../../src/core/meta'
import { parseMeta, parseRun, serialize } from '../../src/core/save'
import { NO_MODS } from '../../src/core/data/meta'
import { inPrep, newRun } from './helpers'

describe('meta save', () => {
  it('round-trips', () => {
    const meta = applyMeta(createMeta(), { type: 'runFinished', summary: { stageId: 'forest', won: true, reached: 6, coinsEarned: 120, bestStar: 3, gold: 0 } }).state
    expect(parseMeta(serialize(meta))).toEqual({ ok: true, data: meta })
  })

  it('reports broken JSON, unknown versions and bad shapes', () => {
    expect(parseMeta('{oops')).toEqual({ ok: false, error: 'invalidJson' })
    expect(parseMeta(JSON.stringify({ ...createMeta(), version: 6 }))).toEqual({ ok: false, error: 'unsupportedVersion' })
    expect(parseMeta(JSON.stringify({ ...createMeta(), unlocked: ['dragon'] }))).toEqual({ ok: false, error: 'invalidShape' })
    expect(parseMeta(JSON.stringify({ ...createMeta(), level: 41 }))).toEqual({ ok: false, error: 'invalidShape' })
    expect(parseMeta(JSON.stringify({ ...createMeta(), perks: ['wings'] }))).toEqual({ ok: false, error: 'invalidShape' })
    // level and perks must agree
    expect(parseMeta(JSON.stringify({ ...createMeta(), level: 35, perks: ['bossDamage'] }))).toEqual({ ok: false, error: 'invalidShape' })
    expect(parseMeta(JSON.stringify({ ...createMeta(), level: 5, perks: ['stagingSlot'] }))).toEqual({ ok: false, error: 'invalidShape' })
    expect(parseMeta(JSON.stringify({ ...createMeta(), level: 15, perks: ['stagingSlot'] })).ok).toBe(true)
  })

  it('rejects malformed v1 saves instead of refunding made-up upgrades', () => {
    const v1 = { version: 1, stars: 3, upgrades: { maxHp: 2, startCoins: 0, moveSpeed: 1 }, unlocked: [], best: { forest: 0, crypt: 0 }, tutorial: { firstPrep: false, firstAccessory: false } }
    expect(parseMeta(JSON.stringify({ ...v1, upgrades: { ...v1.upgrades, maxHp: 9 } }))).toEqual({ ok: false, error: 'invalidShape' })
    expect(parseMeta(JSON.stringify({ ...v1, upgrades: { ...v1.upgrades, maxHp: '3' } }))).toEqual({ ok: false, error: 'invalidShape' })
    expect(parseMeta(JSON.stringify({ ...v1, stars: undefined }))).toEqual({ ok: false, error: 'invalidShape' })
  })

  it('converts a v1 save: the removed upgrades refund their stars, growth starts at 0', () => {
    const v1 = {
      version: 1, stars: 3, upgrades: { maxHp: 2, startCoins: 0, moveSpeed: 1 }, unlocked: ['hunter'],
      best: { forest: 7, crypt: 0 }, tutorial: { firstPrep: true, firstAccessory: false },
    }
    expect(parseMeta(JSON.stringify(v1))).toEqual({
      ok: true,
      data: { version: 5, stars: 3 + (5 + 10) + 5, gold: 0, level: 0, perks: [], unlocked: ['hunter'], best: { forest: 7, swamp: 0, dungeon: 0 }, stages: ['forest', 'swamp'], tutorial: { firstPrep: true, firstAccessory: false } },
    })
  })

  it('converts a v2 save: swamp record added, and opened if the crypt already was', () => {
    const v2 = { ...createMeta(), version: 2, unlocked: ['hunter', 'crypt'], best: { forest: 7, crypt: 3 } }
    const parsed = parseMeta(JSON.stringify(v2))
    expect(parsed.ok && parsed.data).toMatchObject({ version: 5, unlocked: ['hunter'], stages: ['forest', 'swamp', 'camp', 'fortress', 'dungeon'], best: { forest: 7, swamp: 0, dungeon: 3 } })
    const fresh = parseMeta(JSON.stringify({ ...v2, unlocked: [], best: { forest: 0, crypt: 0 } }))
    expect(fresh.ok && fresh.data.unlocked).toEqual([])
  })
})

describe('run save', () => {
  it('converts a v2 run by bumping the version', () => {
    const run = JSON.parse(serialize(newRun())) as Record<string, unknown>
    delete run.pieces
    const parsed = parseRun(JSON.stringify({ ...run, version: 2 }))
    expect(parsed.ok && parsed.data.version).toBe(5)
  })

  it('converts a v4 run: nothing attached before is movable any more', () => {
    const run = JSON.parse(serialize(inPrep())) as Record<string, unknown>
    delete run.pieces
    const parsed = parseRun(JSON.stringify({ ...run, version: 4 }))
    expect(parsed.ok && parsed.data).toMatchObject({ version: 5, pieces: [] })
  })

  it('converts a v4 meta save by bumping the version only', () => {
    const meta = { ...createMeta(), version: 4 }
    expect(parseMeta(JSON.stringify(meta))).toEqual({ ok: true, data: { ...meta, version: 5 } })
  })

  it('round-trips a run in prep', () => {
    const run = inPrep()
    expect(parseRun(serialize(run))).toEqual({ ok: true, data: run })
  })

  it('round-trips new bag pieces in staging and an item parked outside the bag', () => {
    const base = inPrep()
    const run = {
      ...base,
      staging: [{ uid: 'p1', itemId: 'bag-piece-l' as const, star: 1 as const, paid: 9 }, { uid: 'p2', itemId: 'bag-piece-4' as const, star: 1 as const, paid: 12 }, null],
      bag: { ...base.bag, items: [...base.bag.items, { uid: 'x', itemId: 'dagger' as const, star: 1 as const, paid: 6, x: 5, y: 4, rot: 0 as const }] },
    }
    expect(parseRun(serialize(run))).toEqual({ ok: true, data: run })
  })

  it('converts a v1 run (no modifiers) and accepts four staging slots', () => {
    const v1: Record<string, unknown> = { ...inPrep(), version: 1 }
    delete v1.mods
    const parsed = parseRun(JSON.stringify(v1))
    expect(parsed.ok && parsed.data.mods).toEqual(NO_MODS)
    expect(parseRun(serialize({ ...inPrep(), staging: [null, null, null, null] })).ok).toBe(true)
    expect(parseRun(serialize({ ...inPrep(), staging: [null, null, null, null, null] })).ok).toBe(false)
    expect(parseRun(serialize({ ...inPrep(), mods: { ...inPrep().mods, attackSpeedPct: 1e9 } })).ok).toBe(false)
  })

  it('rejects missing fields, unknown items and cells off the board', () => {
    const raw = JSON.parse(serialize(inPrep()))
    expect(parseRun(JSON.stringify({ ...raw, coins: undefined }))).toEqual({ ok: false, error: 'invalidShape' })
    expect(parseRun(JSON.stringify({ ...raw, pool: ['laser'] }))).toEqual({ ok: false, error: 'invalidShape' })
    expect(parseRun(JSON.stringify({ ...raw, bag: { ...raw.bag, cells: ['9,9'] } }))).toEqual({ ok: false, error: 'invalidShape' })
    expect(parseRun(JSON.stringify({ ...raw, staging: [null] }))).toEqual({ ok: false, error: 'invalidShape' })
  })

  it('rejects inherited property names as ids', () => {
    const raw = JSON.parse(serialize(inPrep()))
    expect(parseRun(JSON.stringify({ ...raw, pool: ['constructor'] }))).toEqual({ ok: false, error: 'invalidShape' })
    expect(parseRun(JSON.stringify({ ...raw, characterId: 'toString' }))).toEqual({ ok: false, error: 'invalidShape' })
    expect(parseRun(JSON.stringify({ ...raw, stageId: '__proto__' }))).toEqual({ ok: false, error: 'invalidShape' })
  })
})

describe('save edge cases', () => {
  it('rejects unknown run versions and non-object roots for both parsers', () => {
    expect(parseRun(JSON.stringify({ ...inPrep(), version: 6 }))).toEqual({ ok: false, error: 'unsupportedVersion' })
    for (const text of ['null', '[]', '5']) {
      expect(parseRun(text)).toEqual({ ok: false, error: 'unsupportedVersion' })
      expect(parseMeta(text)).toEqual({ ok: false, error: 'unsupportedVersion' })
    }
  })

  it('round-trips terminal and boss phases', () => {
    for (const phase of [{ type: 'boss' }, { type: 'won' }, { type: 'lost', reached: 6 }] as const) {
      const run = { ...inPrep(), phase }
      expect(parseRun(serialize(run))).toEqual({ ok: true, data: run })
    }
  })

  it('rejects out-of-range phase indexes', () => {
    for (const phase of [{ type: 'wave', index: 6 }, { type: 'lost', reached: 7 }]) {
      expect(parseRun(JSON.stringify({ ...inPrep(), phase }))).toEqual({ ok: false, error: 'invalidShape' })
    }
  })
})
