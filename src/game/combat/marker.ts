import type Phaser from 'phaser'

/** Off-screen marker look (QA result 12): bright 0x72 yellow with a `#222222` outline, never fainter than this. */
export const EDGE_ARROW = { fill: 0xfacb3e, line: 0x222222, minAlpha: 0.85 } as const

/** Marker alpha at round time `t`: a gentle pulse that stays at or above EDGE_ARROW.minAlpha. */
export const edgeArrowAlpha = (t: number): number => EDGE_ARROW.minAlpha + (1 - EDGE_ARROW.minAlpha) * (0.5 + 0.5 * Math.sin(t * 6))

/** A small arrow at an off-screen target's view-edge point (`edgeArrow`), pointing at it; the same for chests and the stage gate. */
export function drawEdgeArrow(g: Phaser.GameObjects.Graphics, at: { x: number; y: number; angle: number }, alpha: number): void {
  const a = Math.max(EDGE_ARROW.minAlpha, alpha)
  const ux = Math.cos(at.angle)
  const uy = Math.sin(at.angle)
  const tip = { x: at.x + ux * 5, y: at.y + uy * 5 }
  const l = { x: at.x - ux * 3 - uy * 4, y: at.y - uy * 3 + ux * 4 }
  const r = { x: at.x - ux * 3 + uy * 4, y: at.y - uy * 3 - ux * 4 }
  g.fillStyle(EDGE_ARROW.fill, a).fillTriangle(tip.x, tip.y, l.x, l.y, r.x, r.y)
  g.lineStyle(1, EDGE_ARROW.line, a).strokeTriangle(tip.x, tip.y, l.x, l.y, r.x, r.y)
}
