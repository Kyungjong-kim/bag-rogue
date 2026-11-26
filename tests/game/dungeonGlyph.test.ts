import { describe, expect, it } from 'vitest'
import { DUNGEON_GLYPH_SLICES, SPRITES_DUNGEON, glyphRingGlow, glyphSector } from '../../src/game/art/custom/dungeon'

describe('dungeon glyph pulse slices', () => {
  it('lays twelve same-size slices that add up to the whole light, each pixel in exactly one, each in its sector', () => {
    const whole = glyphRingGlow()
    const size = whole.rows.length
    const slices = Array.from({ length: DUNGEON_GLYPH_SLICES }, (_, i) => SPRITES_DUNGEON[`dungeon_glyph_ring_glow_${i}`])
    for (const s of slices) {
      expect(s?.rows.length).toBe(size)
      expect(s?.rows.every((r) => r.length === size)).toBe(true)
    }
    whole.rows.forEach((row, y) => [...row].forEach((ch, x) => {
      const owners = slices.flatMap((s, i) => (s?.rows[y]?.[x] !== '.' ? [i] : []))
      if (ch === '.') expect(owners).toEqual([])
      else {
        expect(owners).toEqual([glyphSector(x, y, size)])
        expect(slices[owners[0] ?? 0]?.rows[y]?.[x]).toBe(ch)
      }
    }))
    // slice 0 starts at the top and runs clockwise: its pixels lie right of the centre line, above the 30° ray
    expect(glyphSector(size / 2 + 3, 1, size)).toBe(0)
    expect(glyphSector(size / 2 - 4, 1, size)).toBe(DUNGEON_GLYPH_SLICES - 1)
    expect(glyphSector(size - 2, size / 2 + 1, size)).toBe(3)
  })
})

