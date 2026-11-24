import type { Sprite } from './grid'

/**
 * Recoloring moves every colour to one target hue, so it suits single-hue art such as floors,
 * not multi-hue sprites.
 */
/** The 0x72 outline colour; recolors leave it alone so themed art keeps its crisp edges. */
export const OUTLINE = '#222222'

/** Target hue (0..1), saturation multiplier and brightness multiplier. */
export interface Tint {
  hue: number
  sat: number
  val: number
}

function rgbToHsv(r: number, g: number, b: number): [number, number, number] {
  const max = Math.max(r, g, b)
  const min = Math.min(r, g, b)
  const d = max - min
  let h = 0
  if (d > 0) {
    if (max === r) h = ((g - b) / d) % 6
    else if (max === g) h = (b - r) / d + 2
    else h = (r - g) / d + 4
    h /= 6
    if (h < 0) h += 1
  }
  return [h, max === 0 ? 0 : d / max, max]
}

function hsvToRgb(h: number, s: number, v: number): readonly [number, number, number] {
  const i = Math.floor(h * 6) % 6
  const f = h * 6 - Math.floor(h * 6)
  const p = v * (1 - s)
  const q = v * (1 - f * s)
  const t = v * (1 - (1 - f) * s)
  return ([[v, t, p], [q, v, p], [p, v, t], [p, q, v], [t, p, v], [v, p, q]] as const)[i] ?? [v, v, v]
}

/** One colour moved to the tint's hue (saturation lifted a little so greys pick it up). */
export function recolorHex(hex: string, tint: Tint): string {
  if (hex === OUTLINE) return hex
  const [, s0, v0] = rgbToHsv(parseInt(hex.slice(1, 3), 16) / 255, parseInt(hex.slice(3, 5), 16) / 255, parseInt(hex.slice(5, 7), 16) / 255)
  const [r, g, b] = hsvToRgb(tint.hue, Math.min(1, s0 * tint.sat + 0.25), Math.min(1, v0 * tint.val))
  return `#${[r, g, b].map((c) => Math.round(c * 255).toString(16).padStart(2, '0')).join('')}`
}

/** Same grid, palette moved to the tint (stage themes). */
export function recolorSprite(sprite: Sprite, tint: Tint): Sprite {
  return { rows: sprite.rows, palette: Object.fromEntries(Object.entries(sprite.palette).map(([ch, hex]) => [ch, recolorHex(hex, tint)])) }
}
