import { BOARD_H, BOARD_W, SHOP_SLOTS, STAGING_SLOTS, STAGING_SLOTS_MAX } from '../core/constants'
import type { Cell } from '../core/types'

/** Prep screen layout in logical 360×640 pixels (drawn at 1×). */
export interface Rect {
  x: number
  y: number
  w: number
  h: number
}

export const CELL = 48
export const BOARD = { x: 36, y: 258, w: BOARD_W * CELL, h: BOARD_H * CELL } as const
export const HEADER: Rect = { x: 0, y: 0, w: 360, h: 28 }
export const REROLL: Rect = { x: 6, y: 148, w: 164, h: 28 }
export const SELL: Rect = { x: 182, y: 148, w: 172, h: 28 }
/** 스테이지 포기: small header button left of the coin icon (x≈292). */
export const GIVE_UP: Rect = { x: 212, y: 3, w: 76, h: 22 }
/** Touch target for GIVE_UP: the full header height, still clear of the coin count. */
export const GIVE_UP_HIT: Rect = { x: 206, y: 0, w: 84, h: 28 }
export const QUIT_PANEL: Rect = { x: 50, y: 232, w: 260, h: 176 }
export const QUIT_CANCEL: Rect = { x: 66, y: 352, w: 110, h: 40 }
export const QUIT_CONFIRM: Rect = { x: 184, y: 352, w: 110, h: 40 }
export const ROTATE: Rect = { x: 36, y: 530, w: 92, h: 36 }
export const NEXT: Rect = { x: 140, y: 530, w: 184, h: 36 }
export const SUMMARY_Y = 506
export const STAGING_Y = 200

export function cardRect(slot: number): Rect {
  if (slot < 0 || slot >= SHOP_SLOTS) throw new Error(`bad shop slot ${slot}`)
  return { x: 6 + slot * 88, y: 36, w: 82, h: 104 }
}

export function stagingRect(slot: number): Rect {
  if (slot < 0 || slot >= STAGING_SLOTS_MAX) throw new Error(`bad staging slot ${slot}`)
  return { x: 92 + slot * 64, y: STAGING_Y, w: CELL, h: CELL }
}

export function contains(r: Rect, x: number, y: number): boolean {
  return x >= r.x && x < r.x + r.w && y >= r.y && y < r.y + r.h
}

/** Board cell under a screen point, or null outside the 6×5 board. */
export function boardCellAt(x: number, y: number): Cell | null {
  const cx = Math.floor((x - BOARD.x) / CELL)
  const cy = Math.floor((y - BOARD.y) / CELL)
  return cx >= 0 && cy >= 0 && cx < BOARD_W && cy < BOARD_H ? { x: cx, y: cy } : null
}

/** Top-left screen point of a board cell. */
export function cellOrigin(cell: Cell): { x: number; y: number } {
  return { x: BOARD.x + cell.x * CELL, y: BOARD.y + cell.y * CELL }
}

/**
 * Anchor (top-left) cell for a dragged item: the pointer minus where the item was grabbed,
 * rounded to the nearest cell. May be off the board; placement checks reject it.
 */
export function anchorCell(pointerX: number, pointerY: number, grabX: number, grabY: number): Cell {
  // `+ 0` turns the -0 that Math.round gives for small negatives into 0.
  return {
    x: Math.round((pointerX - grabX - BOARD.x) / CELL) + 0,
    y: Math.round((pointerY - grabY - BOARD.y) / CELL) + 0,
  }
}

/** Staging slot under (x, y) among the first `count` slots (3, or 4 with the perk), or -1. */
export function stagingSlotAt(x: number, y: number, count: number = STAGING_SLOTS): number {
  for (let i = 0; i < count; i++) if (contains(stagingRect(i), x, y)) return i
  return -1
}
