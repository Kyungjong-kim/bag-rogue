import { describe, expect, it } from 'vitest'
import { HP_GHOST_HOLD, HP_GHOST_RATE, createHpGhost, holdHpGhost, isLowHp, stepHpGhost } from '../../src/battle/hud'

describe('HP ghost', () => {
  it('holds the lost chunk, then drains to current HP', () => {
    let g = holdHpGhost(createHpGhost(100))
    g = stepHpGhost(g, 80, 100, HP_GHOST_HOLD / 2)
    expect(g.value).toBe(100)
    g = stepHpGhost(g, 80, 100, HP_GHOST_HOLD)
    expect(g).toEqual({ value: 100, hold: 0 })
    g = stepHpGhost(g, 80, 100, 0.1)
    expect(g.value).toBeCloseTo(100 - HP_GHOST_RATE * 100 * 0.1)
    g = stepHpGhost(g, 80, 100, 10)
    expect(g.value).toBe(80)
  })

  it('follows regeneration upward immediately', () => {
    expect(stepHpGhost({ value: 50, hold: 0.2 }, 60, 100, 0.016)).toEqual({ value: 60, hold: 0 })
  })

  it('flags low HP but not death', () => {
    expect([isLowHp(29, 100), isLowHp(30, 100), isLowHp(0, 100)]).toEqual([true, false, false])
  })
})
