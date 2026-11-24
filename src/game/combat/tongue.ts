import type { Point } from '../../battle/geometry'

/**
 * Pixel-art tongue for the giant frog (no Phaser import, unit-tested). The frog is its 16 px art drawn ×3, so the
 * tongue is laid out in blocks of the boss's own pixel size, snapped to a grid anchored at the mouth: it reads as
 * the same chunky pixels instead of a smooth vector bar.
 */

/** Centre of the open mouth (frog_open: columns 6–12, rows 11–12 of 16×16) relative to the sprite centre, in art pixels. */
export const TONGUE_MOUTH_DX = 1.5
export const TONGUE_MOUTH_DY = 4

/** Where the tongue leaves the mouth: the mouth offset scaled to the boss, mirrored when the sprite is flipped. */
export function mouthPoint(center: Point, scale: number, flipX: boolean): Point {
  return { x: Math.round(center.x + (flipX ? -1 : 1) * TONGUE_MOUTH_DX * scale), y: Math.round(center.y + TONGUE_MOUTH_DY * scale) }
}

/** Tongue in blocks: 4 wide with the outline (2 body + 1 outline each side) and a slightly wider round tip. */
export const TONGUE_BODY_BLOCKS = 2
/** Tip blob in blocks: a outline, r body, l highlight. */
export const TONGUE_TIP = ['.aaa.', 'arlra', 'arrra', 'arrra', '.aaa.'] as const

/** Block centres the tongue covers from `from` along unit `dir` for `length` px: 8-connected, no repeats. */
export function tongueCells(from: Point, dir: Point, length: number, cell: number): Point[] {
  const cells: Point[] = [{ x: from.x, y: from.y }]
  const steps = Math.max(0, Math.round(length / cell))
  for (let i = 1; i <= steps; i++) {
    const c = {
      x: from.x + Math.round((dir.x * i * cell) / cell) * cell,
      y: from.y + Math.round((dir.y * i * cell) / cell) * cell,
    }
    const prev = cells[cells.length - 1]
    if (prev && prev.x === c.x && prev.y === c.y) continue
    cells.push(c)
  }
  return cells
}
