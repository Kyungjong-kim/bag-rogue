import { BOARD_H, BOARD_W } from '../constants'
import { ITEMS } from '../data/items'
import type { BagState, Cell, ItemId, PlacedItem, RejectReason, Rotation } from '../types'

const NEIGHBORS: readonly (readonly [number, number])[] = [
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1],
]

export const cellKey = (x: number, y: number): string => `${x},${y}`

export function parseCellKey(key: string): Cell {
  const [x, y] = key.split(',').map(Number)
  return { x: x ?? 0, y: y ?? 0 }
}

export function createBag(w: number, h: number): BagState {
  const cells: string[] = []
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) cells.push(cellKey(x, y))
  return { cells, items: [] }
}

/** Width/height after rotation. All v1 shapes are rectangles, so odd rotations swap the sides. */
export function rotatedSize(itemId: ItemId, rot: Rotation): { w: number; h: number } {
  const def = ITEMS[itemId]
  return rot % 2 === 0 ? { w: def.w, h: def.h } : { w: def.h, h: def.w }
}

export function footprint(itemId: ItemId, x: number, y: number, rot: Rotation): Cell[] {
  const { w, h } = rotatedSize(itemId, rot)
  const cells: Cell[] = []
  for (let dy = 0; dy < h; dy++) for (let dx = 0; dx < w; dx++) cells.push({ x: x + dx, y: y + dy })
  return cells
}

export function itemCells(item: PlacedItem): Cell[] {
  return footprint(item.itemId, item.x, item.y, item.rot)
}

export function itemAt(bag: BagState, x: number, y: number): PlacedItem | undefined {
  return bag.items.find((item) => itemCells(item).some((c) => c.x === x && c.y === y))
}

export function freeCellCount(bag: BagState): number {
  const used = bag.items.reduce((sum, item) => sum + itemCells(item).length, 0)
  return bag.cells.length - used
}

/** True when every cell of the item is a bag cell (only those items count in battle). */
export function isInBag(bag: BagState, item: PlacedItem): boolean {
  const open = new Set(bag.cells)
  return itemCells(item).every((c) => open.has(cellKey(c.x, c.y)))
}

/** Same as isInBag for a footprint that is not placed yet. */
export function fitsInBag(bag: BagState, itemId: ItemId, x: number, y: number, rot: Rotation): boolean {
  const open = new Set(bag.cells)
  return footprint(itemId, x, y, rot).every((c) => open.has(cellKey(c.x, c.y)))
}

/**
 * Can a normal item go here? Anywhere on the board, so locked cells work as a workspace for combining
 * (items outside the bag do not count and block the next wave). `ignoreUid` lets an item move.
 */
export function checkItemPlacement(
  bag: BagState,
  itemId: ItemId,
  x: number,
  y: number,
  rot: Rotation,
  ignoreUid?: string,
): RejectReason | null {
  const cells = footprint(itemId, x, y, rot)
  if (cells.some((c) => c.x < 0 || c.y < 0 || c.x >= BOARD_W || c.y >= BOARD_H)) return 'outOfBoard'
  const taken = new Set<string>()
  for (const item of bag.items) {
    if (item.uid === ignoreUid) continue
    for (const c of itemCells(item)) taken.add(cellKey(c.x, c.y))
  }
  if (cells.some((c) => taken.has(cellKey(c.x, c.y)))) return 'blocked'
  return null
}

/** A bag piece must sit on the board, outside the bag, touching it along an edge. */
export function checkBagPiecePlacement(bag: BagState, x: number, y: number, rot: Rotation): RejectReason | null {
  const cells = footprint('bag-piece', x, y, rot)
  if (cells.some((c) => c.x < 0 || c.y < 0 || c.x >= BOARD_W || c.y >= BOARD_H)) return 'outOfBoard'
  const open = new Set(bag.cells)
  if (cells.some((c) => open.has(cellKey(c.x, c.y)))) return 'blocked'
  // Workspace items parked outside the bag also block an expansion onto their cells.
  if (cells.some((c) => itemAt(bag, c.x, c.y))) return 'blocked'
  const touching = cells.some((c) => NEIGHBORS.some(([dx, dy]) => open.has(cellKey(c.x + dx, c.y + dy))))
  return touching ? null : 'notTouchingBag'
}

/** Items are adjacent when any of their cells share an edge (diagonals do not count). */
export function areAdjacent(a: PlacedItem, b: PlacedItem): boolean {
  const other = new Set(itemCells(b).map((c) => cellKey(c.x, c.y)))
  return itemCells(a).some((c) => NEIGHBORS.some(([dx, dy]) => other.has(cellKey(c.x + dx, c.y + dy))))
}
