import { describe, expect, it } from 'vitest'
import { BOARD_H, BOARD_W, WAVE_COUNT } from '../../src/core/constants'
import { CHARACTERS } from '../../src/core/data/characters'
import { ACCESSORIES, ITEMS, WEAPONS, isItemId } from '../../src/core/data/items'
import { STAGES } from '../../src/core/data/stages'

describe('data tables', () => {
  it('isItemId only accepts own keys', () => {
    expect(isItemId('dagger')).toBe(true)
    expect(isItemId('constructor')).toBe(false)
    expect(isItemId('__proto__')).toBe(false)
  })

  it('has 8 weapons and 8 accessories with keys matching ids', () => {
    expect(Object.keys(WEAPONS)).toHaveLength(8)
    expect(Object.keys(ACCESSORIES)).toHaveLength(8)
    for (const [key, def] of Object.entries(ITEMS)) expect(def.id).toBe(key)
  })

  it('uses only known shapes (1x1, 1x2, 1x3, 2x2, and the 1x4 bag piece)', () => {
    const allowed = new Set(['1x1', '1x2', '1x3', '2x2', '1x4'])
    for (const def of Object.values(ITEMS)) expect(allowed.has(`${def.w}x${def.h}`), def.id).toBe(true)
  })

  it('gives every stage 5 waves of increasing length and known enemies', () => {
    for (const stage of Object.values(STAGES)) {
      expect(stage.waves).toHaveLength(WAVE_COUNT)
      expect(stage.waves.map((w) => w.duration)).toEqual([30, 40, 50, 60, 60])
      const ids = [...stage.waves.flatMap((w) => w.spawns), ...stage.boss.minions].map((s) => s.enemyId)
      for (const id of [...ids, stage.boss.enemyId]) expect(stage.enemies[id], `${stage.id}:${id}`).toBeDefined()
    }
  })

  it('fits each starting bag on the board with its starting items', () => {
    for (const c of Object.values(CHARACTERS)) {
      expect(c.bag.w).toBeLessThanOrEqual(BOARD_W)
      expect(c.bag.h).toBeLessThanOrEqual(BOARD_H)
      for (const s of c.start) {
        const def = ITEMS[s.itemId]
        expect(s.x + def.w).toBeLessThanOrEqual(c.bag.w)
        expect(s.y + def.h).toBeLessThanOrEqual(c.bag.h)
      }
    }
  })
})
