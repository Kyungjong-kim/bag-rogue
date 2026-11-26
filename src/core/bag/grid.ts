import { BOARD_H, BOARD_W } from '../constants'
import { ITEMS } from '../data/items'
import type { BagPieceId, BagState, Cell, ItemId, PlacedItem, RejectReason, Rotation } from '../types'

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

/** A w×h bag whose top-left cell is (ox, oy) on the board. */
export function createBag(w: number, h: number, ox = 0, oy = 0): BagState {
  const cells: string[] = []
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) cells.push(cellKey(ox + x, oy + y))
  return { cells, items: [] }
}

/** Where a starting w×h bag sits: centred on the board, so bag pieces can extend it on every side. */
export function bagOrigin(w: number, h: number): Cell {
  return { x: Math.floor((BOARD_W - w) / 2), y: Math.floor((BOARD_H - h) / 2) }
}

/** Width/height of the bounding box after rotation (odd rotations swap the sides). */
export function rotatedSize(itemId: ItemId, rot: Rotation): { w: number; h: number } {
  const def = ITEMS[itemId]
  return rot % 2 === 0 ? { w: def.w, h: def.h } : { w: def.h, h: def.w }
}

/** Cells relative to the top-left of the rotated bounding box, row by row. Each rotation step turns 90° clockwise. */
export function shapeCells(itemId: ItemId, rot: Rotation): Cell[] {
  const def = ITEMS[itemId]
  let w = def.w
  let h = def.h
  let cells: Cell[] = []
  if (def.kind === 'bagPiece' && def.shape) cells = def.shape.map(([x, y]) => ({ x, y }))
  else for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) cells.push({ x, y })
  for (let r = 0; r < rot; r++) {
    cells = cells.map((c) => ({ x: h - 1 - c.y, y: c.x }))
    ;[w, h] = [h, w]
  }
  return cells.sort((a, b) => a.y - b.y || a.x - b.x) // row by row, like before shapes existed
}

export function footprint(itemId: ItemId, x: number, y: number, rot: Rotation): Cell[] {
  return shapeCells(itemId, rot).map((c) => ({ x: x + c.x, y: y + c.y }))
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
export function checkBagPiecePlacement(bag: BagState, x: number, y: number, rot: Rotation, pieceId: BagPieceId = 'bag-piece'): RejectReason | null {
  const cells = footprint(pieceId, x, y, rot)
  if (cells.some((c) => c.x < 0 || c.y < 0 || c.x >= BOARD_W || c.y >= BOARD_H)) return 'outOfBoard'
  const open = new Set(bag.cells)
  if (cells.some((c) => open.has(cellKey(c.x, c.y)))) return 'blocked'
  // Workspace items parked outside the bag also block an expansion onto their cells.
  if (cells.some((c) => itemAt(bag, c.x, c.y))) return 'blocked'
  const touching = cells.some((c) => NEIGHBORS.some(([dx, dy]) => open.has(cellKey(c.x + dx, c.y + dy))))
  return touching ? null : 'notTouchingBag'
}

/** Do these bag cells form one piece (every cell reachable from any other through shared edges)? Empty counts as one. */
export function bagConnected(cells: readonly string[]): boolean {
  const open = new Set(cells)
  const first = cells[0]
  if (first === undefined) return true
  const seen = new Set([first])
  const queue = [parseCellKey(first)]
  for (let c = queue.pop(); c; c = queue.pop()) {
    for (const [dx, dy] of NEIGHBORS) {
      const k = cellKey(c.x + dx, c.y + dy)
      if (open.has(k) && !seen.has(k)) {
        seen.add(k)
        queue.push({ x: c.x + dx, y: c.y + dy })
      }
    }
  }
  return seen.size === open.size
}

/** Items are adjacent when any of their cells share an edge (diagonals do not count). */
export function areAdjacent(a: PlacedItem, b: PlacedItem): boolean {
  const other = new Set(itemCells(b).map((c) => cellKey(c.x, c.y)))
  return itemCells(a).some((c) => NEIGHBORS.some(([dx, dy]) => other.has(cellKey(c.x + dx, c.y + dy))))
}
