/** A sprite as a pixel grid: one character per pixel, "." is transparent, others index the palette. No Phaser. */
export type Palette = Readonly<Record<string, string>>

/** The 0x72 outline colour. */
export const OUTLINE = '#222222'

export interface Sprite {
  palette: Palette
  rows: readonly string[]
}

/** RGBA pixels of a grid (row-major), for canvas ImageData. */
export function gridToRgba(sprite: Sprite): { width: number; height: number; data: Uint8ClampedArray } {
  const height = sprite.rows.length
  const width = sprite.rows[0]?.length ?? 0
  const data = new Uint8ClampedArray(width * height * 4)
  sprite.rows.forEach((row, y) => {
    if (row.length !== width) throw new Error(`row ${y} is ${row.length} wide, expected ${width}`)
    for (let x = 0; x < width; x++) {
      const ch = row[x] ?? '.'
      if (ch === '.') continue
      const hex = sprite.palette[ch]
      if (!hex) throw new Error(`unknown palette character "${ch}" at ${x},${y}`)
      const i = (y * width + x) * 4
      data[i] = parseInt(hex.slice(1, 3), 16)
      data[i + 1] = parseInt(hex.slice(3, 5), 16)
      data[i + 2] = parseInt(hex.slice(5, 7), 16)
      data[i + 3] = 255
    }
  })
  return { width, height, data }
}

/** Rows `top..bottom-1` moved by `dy` px; moved pixels win over what was underneath. */
function shifted(rows: readonly string[], top: number, bottom: number, dy: number): string[] {
  const width = rows[0]?.length ?? 0
  const out = rows.map((r, y) => (y >= top && y < bottom ? '.'.repeat(width) : r))
  rows.slice(top, bottom).forEach((row, i) => {
    const y = top + i + dy
    const under = out[y]
    if (under === undefined) return
    out[y] = [...row].map((ch, x) => (ch === '.' ? (under[x] ?? '.') : ch)).join('')
  })
  return out
}

/** Four frames of a gentle bob: the body band dips 1px, then rises 1px (feet outside the band stay put). */
export function bobFrames(rows: readonly string[], top: number, bottom: number): string[][] {
  return [[...rows], shifted(rows, top, bottom, 1), [...rows], shifted(rows, top, bottom, -1)]
}
