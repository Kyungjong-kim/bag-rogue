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

/** Packed rows (gen/fx.ts): a run of 4+ of one char = RUN_MARK + char + RUN_COUNTS[length - RUN_MIN]; the mark is never a palette char. */
const RUN_MARK = '`'
const RUN_COUNTS = 'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789'
const RUN_MIN = 4
const RUN_MAX = RUN_MIN + RUN_COUNTS.length - 1

/** A grid row in packed form (see RUN_MARK). */
export function packRow(row: string): string {
  if (row.includes(RUN_MARK)) throw new Error(`row contains the run mark "${RUN_MARK}"`)
  let out = ''
  for (let i = 0; i < row.length;) {
    const ch = row.charAt(i)
    let n = 1
    while (row.charAt(i + n) === ch) n++
    i += n
    while (n >= RUN_MIN) {
      const take = Math.min(n, RUN_MAX)
      out += RUN_MARK + ch + RUN_COUNTS.charAt(take - RUN_MIN)
      n -= take
    }
    out += ch.repeat(n)
  }
  return out
}

/** The grid row a packed row stands for. */
export function unpackRow(packed: string): string {
  let out = ''
  for (let i = 0; i < packed.length; i++) {
    const ch = packed.charAt(i)
    if (ch !== RUN_MARK) {
      out += ch
      continue
    }
    const k = RUN_COUNTS.indexOf(packed.charAt(i + 2))
    if (i + 2 >= packed.length || k < 0) throw new Error(`broken run at ${i} in a packed row`)
    out += packed.charAt(i + 1).repeat(RUN_MIN + k)
    i += 2
  }
  return out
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
