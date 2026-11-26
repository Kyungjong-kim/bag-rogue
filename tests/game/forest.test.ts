import { describe, expect, it } from 'vitest'
import { DIRT_SPAN, FIELD_CHUNK, FLOOR_SETS, dirtMask } from '../../src/battle/fieldDeco'
import { SPRITES_FOREST, paintMeadowDirt } from '../../src/game/art/custom/forest'
import { PALETTE_0X72 } from '../../src/game/art/gen/0x72'
import { gridToRgba, type Sprite } from '../../src/game/art/grid'

const sprite = (key: string): Sprite => {
  const s = SPRITES_FOREST[key]
  if (!s) throw new Error(`${key} missing`)
  return s
}
const size = (s: Sprite): [number, number] => {
  const { width, height } = gridToRgba(s)
  return [width, height]
}

describe('forest (meadow) floor art', () => {
  const def = FLOOR_SETS.meadow

  it('decodes every sprite, in 0x72 colours only', () => {
    const colours = new Set(Object.values(PALETTE_0X72))
    for (const [key, s] of Object.entries(SPRITES_FOREST)) {
      expect(() => gridToRgba(s), key).not.toThrow()
      for (const hex of Object.values(s.palette)) expect(colours.has(hex), `${key} ${hex}`).toBe(true)
    }
  })

  it('has an opaque 16×16 base tile for every base weight', () => {
    def.base.forEach((_, i) => {
      const s = sprite(`meadow_base_${i}`)
      expect(size(s)).toEqual([16, 16])
      expect(s.rows.join('')).not.toContain('.')
    })
  })

  it('has every patch, decal and prop the layout can place, at the layout size', () => {
    for (const [kind, { size: wh }] of Object.entries(def.patches.kinds)) expect(size(sprite(`meadow_patch_${kind}`)), kind).toEqual([...wh])
    for (const [kind, wh] of Object.entries(def.decals)) expect(size(sprite(`meadow_decal_${kind}`)), kind).toEqual([...wh])
    for (const [kind, { size: wh }] of Object.entries(def.props)) expect(size(sprite(`meadow_prop_${kind}`)), kind).toEqual([...wh])
    for (const c of def.clusters) for (const kind of c.kinds) expect(def.decals[kind], kind).toBeDefined()
  })

  it('keeps patches inside their box (transparent border) with crisp edges (no lone pixels)', () => {
    for (const kind of Object.keys(def.patches.kinds)) {
      const { rows } = sprite(`meadow_patch_${kind}`)
      const border = [rows[0], rows[rows.length - 1], rows.map((r) => r[0]).join(''), rows.map((r) => r[r.length - 1]).join('')].join('')
      expect(border.replace(/\./g, ''), kind).toBe('')
      const solid = (x: number, y: number): boolean => (rows[y]?.[x] ?? '.') !== '.'
      let lone = 0
      rows.forEach((row, y) => [...row].forEach((_, x) => {
        if (solid(x, y) && !solid(x - 1, y) && !solid(x + 1, y) && !solid(x, y - 1) && !solid(x, y + 1)) lone++
      }))
      expect(lone, kind).toBe(0)
    }
  })

  it('leaves the obstacle outline to props: decals never use #222222', () => {
    for (const kind of Object.keys(def.decals)) expect(sprite(`meadow_decal_${kind}`).rows.join(''), kind).not.toContain('a')
  })

  it('paints the dirt mask: grass transparent, dirt in earth colours, a shaded far lip', () => {
    for (const [cx, cy] of [[0, 0], [2, -1], [-3, 4]] as const) {
      const mask = dirtMask('meadow', cx, cy, 7)
      const s = paintMeadowDirt(mask, DIRT_SPAN, cx * FIELD_CHUNK, cy * FIELD_CHUNK)
      expect(size(s)).toEqual([FIELD_CHUNK, FIELD_CHUNK])
      s.rows.forEach((row, y) => [...row].forEach((ch, x) => {
        const v = mask[(y + 1) * DIRT_SPAN + x + 1] ?? 0
        // grass everywhere off the dirt; on the dirt's crumbly edge (1) the grass may bite in, never deeper
        if (v === 0 || v >= 2) expect(ch === '.', `${x},${y}`).toBe(v === 0)
        if (v > 0 && ch !== '.' && (mask[y * DIRT_SPAN + x + 1] ?? 0) === 0) expect(ch).toBe('q')
      }))
    }
  })

  it('outlines the props in #222222 and stands them on their bottom row', () => {
    for (const kind of Object.keys(def.props)) {
      const s = sprite(`meadow_prop_${kind}`)
      expect(s.palette['a']).toBe('#222222')
      expect(s.rows.join('')).toContain('a')
      expect(s.rows[s.rows.length - 1]?.replace(/\./g, '').length, kind).toBeGreaterThan(0)
    }
  })
})
