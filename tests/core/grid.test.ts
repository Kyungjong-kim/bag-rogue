import { describe, expect, it } from 'vitest'
import { areAdjacent, cellKey, checkBagPiecePlacement, checkItemPlacement, createBag, fitsInBag, footprint, freeCellCount, itemAt, rotatedSize, shapeCells } from '../../src/core/bag/grid'
import type { BagState, PlacedItem } from '../../src/core/types'

const placed = (uid: string, itemId: PlacedItem['itemId'], x: number, y: number, rot: PlacedItem['rot'] = 0): PlacedItem => ({
  uid, itemId, star: 1, paid: 0, x, y, rot,
})
const bagWith = (...items: PlacedItem[]): BagState => ({ ...createBag(4, 3), items })

describe('shapes', () => {
  it('swaps width and height on odd rotations', () => {
    expect(rotatedSize('great-hammer', 0)).toEqual({ w: 1, h: 3 })
    expect(rotatedSize('great-hammer', 1)).toEqual({ w: 3, h: 1 })
    expect(rotatedSize('great-hammer', 2)).toEqual({ w: 1, h: 3 })
    expect(rotatedSize('leather-armor', 1)).toEqual({ w: 2, h: 2 })
  })

  it('lists footprint cells from the top-left corner', () => {
    expect(footprint('longsword', 2, 1, 1)).toEqual([{ x: 2, y: 1 }, { x: 3, y: 1 }])
  })
})

describe('item placement', () => {
  it('accepts a free spot inside the bag', () => {
    expect(checkItemPlacement(bagWith(), 'great-hammer', 3, 0, 0)).toBeNull()
  })

  it('allows the workspace outside the bag but not beyond the board', () => {
    expect(checkItemPlacement(bagWith(), 'great-hammer', 3, 1, 0)).toBeNull()
    expect(checkItemPlacement(bagWith(), 'great-hammer', 2, 0, 1)).toBeNull()
    expect(fitsInBag(bagWith(), 'great-hammer', 3, 1, 0)).toBe(false)
    expect(checkItemPlacement(bagWith(), 'great-hammer', 5, 3, 0)).toBe('outOfBoard')
    expect(checkItemPlacement(bagWith(), 'great-hammer', 4, 0, 1)).toBe('outOfBoard')
  })

  it('rejects overlap but lets an item move over its own cells', () => {
    const bag = bagWith(placed('a', 'longsword', 0, 0))
    expect(checkItemPlacement(bag, 'dagger', 0, 1, 0)).toBe('blocked')
    expect(checkItemPlacement(bag, 'longsword', 0, 1, 0, 'a')).toBeNull()
  })

  it('finds the item covering a cell and counts free cells', () => {
    const bag = bagWith(placed('a', 'longsword', 0, 0))
    expect(itemAt(bag, 0, 1)?.uid).toBe('a')
    expect(itemAt(bag, 1, 1)).toBeUndefined()
    expect(freeCellCount(bag)).toBe(10)
  })
})

describe('bag pieces', () => {
  it('must touch the bag from outside and stay on the board', () => {
    const bag = createBag(4, 3)
    expect(checkBagPiecePlacement(bag, 4, 0, 0)).toBeNull()
    expect(checkBagPiecePlacement(bag, 0, 3, 1)).toBeNull()
    expect(checkBagPiecePlacement(bag, 3, 0, 0)).toBe('blocked')
    expect(checkBagPiecePlacement(bag, 5, 0, 0)).toBe('notTouchingBag')
    expect(checkBagPiecePlacement(bag, 5, 4, 0)).toBe('outOfBoard')
    expect(bag.cells).toContain(cellKey(3, 2))
  })

  it('turns the L piece clockwise (rotation 2 makes ㄴ from ㄱ)', () => {
    const sorted = (cells: { x: number; y: number }[]) => cells.map((c) => `${c.x},${c.y}`).sort()
    expect(sorted(shapeCells('bag-piece-l', 0))).toEqual(['0,0', '1,0', '1,1']) // ㄱ
    expect(sorted(shapeCells('bag-piece-l', 1))).toEqual(['0,1', '1,0', '1,1'])
    expect(sorted(shapeCells('bag-piece-l', 2))).toEqual(['0,0', '0,1', '1,1']) // ㄴ
    expect(sorted(shapeCells('bag-piece-l', 3))).toEqual(['0,0', '0,1', '1,0'])
    expect(shapeCells('bag-piece-1', 1)).toEqual([{ x: 0, y: 0 }])
    expect(shapeCells('bag-piece-4', 0)).toHaveLength(4)
    expect(footprint('bag-piece', 2, 3, 1)).toEqual([{ x: 2, y: 3 }, { x: 3, y: 3 }])
  })

  it('checks only the cells a shaped piece covers', () => {
    const bag = createBag(4, 3)
    // ㄴ at (3,3): cells (3,3),(3,4),(4,4) — the empty corner (4,3) does not matter.
    expect(checkBagPiecePlacement(bag, 3, 3, 2, 'bag-piece-l')).toBeNull()
    // ㄱ at (3,2) would cover the bag cell (3,2).
    expect(checkBagPiecePlacement(bag, 3, 2, 0, 'bag-piece-l')).toBe('blocked')
    expect(checkBagPiecePlacement(bag, 5, 0, 0, 'bag-piece-4')).toBe('notTouchingBag')
    expect(checkBagPiecePlacement(bag, 4, 0, 0, 'bag-piece-4')).toBeNull() // the free column beside the bag
    expect(checkBagPiecePlacement(bag, 0, 3, 1, 'bag-piece-4')).toBeNull() // the free row below it
    expect(checkBagPiecePlacement(bag, 4, 2, 0, 'bag-piece-4')).toBe('outOfBoard')
  })
})

describe('adjacency', () => {
  it('counts shared edges but not diagonals', () => {
    const sword = placed('s', 'longsword', 0, 0)
    expect(areAdjacent(sword, placed('w', 'whetstone', 1, 1))).toBe(true)
    expect(areAdjacent(sword, placed('w', 'whetstone', 0, 2))).toBe(true)
    expect(areAdjacent(sword, placed('w', 'whetstone', 1, 2))).toBe(false)
  })
})
