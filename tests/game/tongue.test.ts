import { describe, expect, it } from 'vitest'
import { tongueCells } from '../../src/game/combat/tongue'

describe('pixel tongue cells', () => {
  it('starts at the mouth and steps one block at a time, snapped to the mouth grid', () => {
    const from = { x: 10, y: 20 }
    const cells = tongueCells(from, { x: 0.6, y: 0.8 }, 60, 3)
    expect(cells[0]).toEqual(from)
    for (const c of cells) {
      expect((c.x - from.x) % 3).toBe(0)
      expect((c.y - from.y) % 3).toBe(0)
    }
    cells.slice(1).forEach((c, i) => {
      const prev = cells[i] ?? from
      expect(Math.abs(c.x - prev.x)).toBeLessThanOrEqual(3)
      expect(Math.abs(c.y - prev.y)).toBeLessThanOrEqual(3)
      expect(c).not.toEqual(prev)
    })
    const last = cells[cells.length - 1] ?? from
    expect(Math.hypot(last.x - from.x, last.y - from.y)).toBeCloseTo(60, -1)
  })

  it('is just the mouth when retracted', () => {
    expect(tongueCells({ x: 0, y: 0 }, { x: 1, y: 0 }, 0, 3)).toEqual([{ x: 0, y: 0 }])
  })
})
