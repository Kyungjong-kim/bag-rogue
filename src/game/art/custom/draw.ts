/** Small pixel-drawing helpers for code-drawn sprites (character grids, '.' transparent). No Phaser. */

export type Rand = () => number

export class Grid {
  readonly px: string[][]
  constructor(
    readonly w: number,
    readonly h: number,
    fill = '.',
  ) {
    this.px = Array.from({ length: h }, () => Array<string>(w).fill(fill))
  }
  get(x: number, y: number): string {
    return this.px[y]?.[x] ?? '.'
  }
  set(x: number, y: number, ch: string): void {
    const row = this.px[y]
    if (row && x >= 0 && x < this.w) row[x] = ch
  }
  rows(): string[] {
    return this.px.map((r) => r.join(''))
  }
}

export const int = (r: Rand, lo: number, hi: number): number => lo + Math.floor(r() * (hi - lo + 1))

export type Mask = boolean[][]
export const maskOf = (w: number, h: number, inside: (x: number, y: number) => boolean): Mask =>
  Array.from({ length: h }, (_, y) => Array.from({ length: w }, (_, x) => inside(x, y)))
export const at = (m: Mask, x: number, y: number): boolean => m[y]?.[x] ?? false
export const n4 = (m: Mask, x: number, y: number): number => +at(m, x - 1, y) + +at(m, x + 1, y) + +at(m, x, y - 1) + +at(m, x, y + 1)

/** Drops lone pixels and fills single-pixel notches. */
export function tidy(m: Mask, passes = 2): Mask {
  let cur = m
  for (let p = 0; p < passes; p++) {
    const src = cur
    cur = src.map((row, y) => row.map((v, x) => (v ? n4(src, x, y) >= 2 : n4(src, x, y) >= 3)))
  }
  return cur
}

/** Smooth value noise in [-1, 1] on a `cell`-px lattice. */
export function valueNoise(r: Rand, w: number, h: number, cell: number): (x: number, y: number) => number {
  const gw = Math.ceil(w / cell) + 2
  const gh = Math.ceil(h / cell) + 2
  const v = Array.from({ length: gw * gh }, () => r() * 2 - 1)
  const g = (i: number, j: number): number => v[j * gw + i] ?? 0
  const s = (t: number): number => t * t * (3 - 2 * t)
  return (x, y) => {
    const fx = x / cell
    const fy = y / cell
    const i = Math.floor(fx)
    const j = Math.floor(fy)
    const tx = s(fx - i)
    const ty = s(fy - j)
    return (g(i, j) * (1 - tx) + g(i + 1, j) * tx) * (1 - ty) + (g(i, j + 1) * (1 - tx) + g(i + 1, j + 1) * tx) * ty
  }
}

/** A lumpy flattened blob mask that stays `margin` px inside a w×h box. */
export function blobMask(r: Rand, w: number, h: number, margin: number, passes = 3): Mask {
  const W = w / 2 - margin
  const H = h / 2 - margin
  const lobes: [number, number, number, number][] = [[w / 2, h / 2, W * 0.92, H * 0.9]]
  for (let i = int(r, 2, 4); i > 0; i--) {
    const rx = W * (0.45 + r() * 0.25)
    const ry = H * (0.5 + r() * 0.25)
    lobes.push([margin + rx + r() * (w - 2 * margin - 2 * rx), margin + ry + r() * (h - 2 * margin - 2 * ry), rx, ry])
  }
  const noise = valueNoise(r, w, h, Math.max(4, Math.round(w / 8)))
  return tidy(
    maskOf(w, h, (x, y) => {
      const d = Math.min(...lobes.map(([cx, cy, rx, ry]) => Math.hypot((x + 0.5 - cx) / rx, (y + 0.5 - cy) / ry)))
      return d * (1 + noise(x, y) * 0.12) + 0.12 < 0.95
    }),
    passes,
  )
}

export function ellipse(g: Grid, cx: number, cy: number, rx: number, ry: number, ch: string): void {
  for (let y = 0; y < g.h; y++) for (let x = 0; x < g.w; x++) if (((x + 0.5 - cx) / rx) ** 2 + ((y + 0.5 - cy) / ry) ** 2 < 1) g.set(x, y, ch)
}
