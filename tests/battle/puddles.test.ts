import { describe, expect, it } from 'vitest'
import { PUDDLE_CELL, PUDDLE_CHANCE, PUDDLE_SAFE_RADIUS, inPuddle, puddlesIn } from '../../src/battle/puddles'

const AREA = { x: -4000, y: -4000, w: 8000, h: 8000 }

describe('mud puddles', () => {
  it('are the same for the same seed and area, different for another seed', () => {
    expect(puddlesIn(AREA, 7)).toEqual(puddlesIn(AREA, 7))
    expect(puddlesIn(AREA, 7)).not.toEqual(puddlesIn(AREA, 8))
  })

  it('fill about PUDDLE_CHANCE of the cells', () => {
    const cells = (AREA.w / PUDDLE_CELL) * (AREA.h / PUDDLE_CELL)
    const share = puddlesIn(AREA, 3).length / cells
    expect(share).toBeGreaterThan(PUDDLE_CHANCE - 0.07)
    expect(share).toBeLessThan(PUDDLE_CHANCE + 0.07)
  })

  it('never cover the start', () => {
    for (const seed of [1, 2, 3, 4, 5]) for (const p of puddlesIn(AREA, seed)) expect(Math.hypot(p.x, p.y)).toBeGreaterThanOrEqual(PUDDLE_SAFE_RADIUS + p.rx)
  })

  it('only return puddles overlapping the asked rectangle, with stable keys', () => {
    const small = puddlesIn({ x: 0, y: 0, w: 320, h: 320 }, 9)
    for (const p of small) expect(p.x + p.rx >= 0 && p.x - p.rx <= 320 && p.y + p.ry >= 0 && p.y - p.ry <= 320).toBe(true)
    const keys = new Set(puddlesIn(AREA, 9).map((p) => p.key))
    for (const p of small) expect(keys.has(p.key)).toBe(true)
  })

  it('test inside with the ellipse', () => {
    const p = [{ key: 'k', x: 0, y: 0, rx: 16, ry: 8, variant: 1 as const }]
    expect(inPuddle({ x: 15, y: 0 }, p)).toBe(true)
    expect(inPuddle({ x: 0, y: 9 }, p)).toBe(false)
    expect(inPuddle({ x: 12, y: 6 }, p)).toBe(false)
  })
})
