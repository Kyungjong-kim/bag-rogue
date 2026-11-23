import { describe, expect, it } from 'vitest'
import { BOARD, CELL, GIVE_UP, GIVE_UP_HIT, HEADER, QUIT_CANCEL, QUIT_CONFIRM, QUIT_PANEL, anchorCell, boardCellAt, cardRect, cellOrigin, contains, stagingRect, stagingSlotAt } from '../../src/prep/layout'

describe('prep layout', () => {
  it('maps screen points to board cells and back', () => {
    expect(boardCellAt(BOARD.x, BOARD.y)).toEqual({ x: 0, y: 0 })
    expect(boardCellAt(BOARD.x + CELL * 5 + 1, BOARD.y + CELL * 4 + 1)).toEqual({ x: 5, y: 4 })
    expect(boardCellAt(BOARD.x - 1, BOARD.y)).toBeNull()
    expect(boardCellAt(BOARD.x, BOARD.y + BOARD.h)).toBeNull()
    expect(cellOrigin({ x: 2, y: 1 })).toEqual({ x: BOARD.x + 2 * CELL, y: BOARD.y + CELL })
  })

  it('rounds a dragged item to the nearest anchor cell using the grab offset', () => {
    const o = cellOrigin({ x: 2, y: 1 })
    expect(anchorCell(o.x + 30, o.y + 70, 24, 24)).toEqual({ x: 2, y: 2 })
    expect(anchorCell(o.x + 20, o.y + 20, 24, 24)).toEqual({ x: 2, y: 1 })
    expect(Object.is(anchorCell(BOARD.x + 20, BOARD.y + 20, 24, 24).y, 0)).toBe(true) // never -0
  })

  it('keeps shop cards, staging slots and the board from overlapping', () => {
    const rects = [0, 1, 2, 3].map(cardRect)
    for (let i = 1; i < rects.length; i++) expect((rects[i - 1]?.x ?? 0) + (rects[i - 1]?.w ?? 0)).toBeLessThan(rects[i]?.x ?? 0)
    expect(stagingRect(0).y + CELL).toBeLessThan(BOARD.y)
    expect(stagingSlotAt(stagingRect(2).x + 5, stagingRect(2).y + 5)).toBe(2)
    expect(stagingSlotAt(0, 0)).toBe(-1)
    expect(contains({ x: 0, y: 0, w: 10, h: 10 }, 10, 5)).toBe(false)
    expect(() => cardRect(4)).toThrow()
  })

  it('fits the 스테이지 포기 button in the header, left of the coin icon', () => {
    expect(GIVE_UP.x).toBeGreaterThanOrEqual(HEADER.x)
    expect(GIVE_UP.y).toBeGreaterThanOrEqual(HEADER.y)
    expect(GIVE_UP.y + GIVE_UP.h).toBeLessThanOrEqual(HEADER.y + HEADER.h)
    expect(GIVE_UP.x + GIVE_UP.w).toBeLessThan(292) // coin icon (x≈292) and count
    expect(contains(GIVE_UP_HIT, GIVE_UP.x, GIVE_UP.y) && contains(GIVE_UP_HIT, GIVE_UP.x + GIVE_UP.w - 1, GIVE_UP.y + GIVE_UP.h - 1)).toBe(true)
    expect(GIVE_UP_HIT.y + GIVE_UP_HIT.h).toBeLessThanOrEqual(HEADER.y + HEADER.h)
    expect(GIVE_UP_HIT.x + GIVE_UP_HIT.w).toBeLessThan(292)
  })

  it('keeps the confirm buttons inside the panel and apart', () => {
    for (const b of [QUIT_CANCEL, QUIT_CONFIRM]) {
      expect(b.x).toBeGreaterThanOrEqual(QUIT_PANEL.x)
      expect(b.x + b.w).toBeLessThanOrEqual(QUIT_PANEL.x + QUIT_PANEL.w)
      expect(b.y + b.h).toBeLessThanOrEqual(QUIT_PANEL.y + QUIT_PANEL.h)
    }
    expect(QUIT_CANCEL.x + QUIT_CANCEL.w).toBeLessThan(QUIT_CONFIRM.x)
  })
})
