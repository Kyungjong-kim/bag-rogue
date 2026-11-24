import type { Point } from '../../battle/geometry'

/**
 * Pixel-art tongue for the giant frog (no Phaser import, unit-tested). The frog is its 16 px art drawn ×3, so the
 * tongue is laid out in blocks of the boss's own pixel size, snapped to a grid anchored at the mouth: it reads as
 * the same chunky pixels instead of a smooth vector bar.
 */

/** Mouth position below the sprite's centre, in art pixels: the middle of the open mouth (frog_open rows 11–12). */
export const TONGUE_MOUTH_DY = 3.5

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
