import type Phaser from 'phaser'

/** A small arrow at an off-screen target's view-edge point (`edgeArrow`), pointing at it: fill `color`, dark outline. */
export function drawEdgeArrow(g: Phaser.GameObjects.Graphics, at: { x: number; y: number; angle: number }, color: number, alpha: number): void {
  const ux = Math.cos(at.angle)
  const uy = Math.sin(at.angle)
  const tip = { x: at.x + ux * 4, y: at.y + uy * 4 }
  const l = { x: at.x - ux * 2 - uy * 3, y: at.y - uy * 2 + ux * 3 }
  const r = { x: at.x - ux * 2 + uy * 3, y: at.y - uy * 2 - ux * 3 }
  g.fillStyle(color, alpha).fillTriangle(tip.x, tip.y, l.x, l.y, r.x, r.y)
  g.lineStyle(1, 0x222222, alpha).strokeTriangle(tip.x, tip.y, l.x, l.y, r.x, r.y)
}
