import { describe, expect, it } from 'vitest'
import { FLOOR_SETS } from '../../src/battle/fieldDeco'
import { BOG_DAMP, BOG_GROUND, BOG_PATCH_SIZES, BOG_POOLS, BOG_PROPS, BOG_SOIL, SPRITES_BOG } from '../../src/game/art/custom/bog'
import { PALETTE_0X72 } from '../../src/game/art/gen/0x72'
import { gridToRgba, type Sprite } from '../../src/game/art/grid'

const sprite = (key: string): Sprite => {
  const s = SPRITES_BOG[key]
  if (!s) throw new Error(`${key} missing`)
  return s
}
const size = (s: Sprite): [number, number] => {
  const { width, height } = gridToRgba(s)
  return [width, height]
}
const keys = (prefix: string): string[] => Object.keys(SPRITES_BOG).filter((k) => k.startsWith(prefix))

describe('bog floor assets', () => {
  it('decodes every sprite, in 0x72 colours only (ground tiles BOG_GROUND, damp BOG_DAMP, wet soil BOG_SOIL: the three exceptions)', () => {
    const colours = new Set(Object.values(PALETTE_0X72))
    expect(colours.has(BOG_GROUND)).toBe(false)
    expect(colours.has(BOG_DAMP)).toBe(false)
    expect(colours.has(BOG_SOIL)).toBe(false)
    for (const [key, s] of Object.entries(SPRITES_BOG)) {
      expect(() => gridToRgba(s), key).not.toThrow()
      const used = new Set(s.rows.join('').replace(/\./g, ''))
      for (const ch of used) {
        const hex = s.palette[ch] ?? ''
        // the ground only on ground tiles, wet soil only on its patches; the damp tone on the ground, pools, soil and
        // the wet feet of props, never on decals
        const ok = colours.has(hex) || (key.startsWith('bog_base_') && hex === BOG_GROUND) || (key.startsWith('bog_patch_soil_') && hex === BOG_SOIL) ||
          (!key.startsWith('bog_decal_') && hex === BOG_DAMP)
        expect(ok, `${key} ${ch} ${hex}`).toBe(true)
      }
    }
  })

  it('has ten opaque, calm 16×16 ground tiles: four plain, six worn variants', () => {
    expect(keys('bog_base_')).toHaveLength(10)
    expect(FLOOR_SETS.bog.base).toHaveLength(10)
    for (const key of keys('bog_base_')) {
      const s = sprite(key)
      expect(size(s)).toEqual([16, 16])
      expect(s.rows.join('')).not.toContain('.')
      expect(s.palette['B']).toBe(BOG_GROUND)
      // mostly the plain ground colour: lone tufts on the plain tiles, a clump or a wet oval on the variants
      const plain = s.rows.join('').split('').filter((c) => c === 'B').length
      expect(plain, key).toBeGreaterThan(16 * 16 * (Number(key.slice(-1)) < 4 ? 0.9 : 0.6))
    }
    // the worn variants come only through the clumps, never by weight
    for (const t of FLOOR_SETS.bog.wear?.tiles ?? []) expect(FLOOR_SETS.bog.base[t]).toBe(0)
  })

  it('has every patch at its listed size, transparent along the border, without lone pixels', () => {
    expect(keys('bog_patch_').sort()).toEqual(Object.keys(BOG_PATCH_SIZES).map((k) => `bog_patch_${k}`).sort())
    for (const [kind, wh] of Object.entries(BOG_PATCH_SIZES)) {
      const { rows } = sprite(`bog_patch_${kind}`)
      expect(size(sprite(`bog_patch_${kind}`)), kind).toEqual([...wh])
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

  it('keeps the #222222 outline for obstacles: decals never use it', () => {
    expect(keys('bog_decal_').length).toBeGreaterThanOrEqual(10)
    for (const key of keys('bog_decal_')) expect(sprite(key).rows.join(''), key).not.toContain('a')
  })

  it('has every obstacle at its listed size, outlined, standing on its bottom row, collider over the footprint', () => {
    expect(keys('bog_prop_').sort()).toEqual(Object.keys(BOG_PROPS).map((k) => `bog_prop_${k}`).sort())
    for (const [kind, { size: wh, collider }] of Object.entries(BOG_PROPS)) {
      const s = sprite(`bog_prop_${kind}`)
      expect(size(s), kind).toEqual([...wh])
      expect(s.palette['a']).toBe('#222222')
      expect(s.rows.join('')).toContain('a')
      expect(s.rows[s.rows.length - 1]?.replace(/\./g, '').length, kind).toBeGreaterThan(0)
      // the collider sits in the bottom part of the sprite and inside its width
      const [w, h] = wh
      expect(Math.abs(collider.dx) + ('hw' in collider ? collider.hw : collider.r), kind).toBeLessThanOrEqual(w / 2)
      expect(-collider.dy, kind).toBeLessThan(h / 2 + 2)
      const cy = h + collider.dy
      const cx = w / 2 + collider.dx
      expect(s.rows[Math.floor(cy)]?.[Math.floor(cx)], `${kind} collider centre on the sprite`).not.toBe('.')
    }
  })

  it('has every patch, pool, decal and prop the bog layout places, at the layout size and collider', () => {
    const def = FLOOR_SETS.bog
    for (const [kind, { size: wh }] of Object.entries({ ...def.patches.kinds, ...def.water?.kinds })) expect(size(sprite(`bog_patch_${kind}`)), kind).toEqual([...wh])
    for (const [kind, wh] of Object.entries(def.decals)) expect(size(sprite(`bog_decal_${kind}`)), kind).toEqual([...wh])
    for (const [kind, { size: wh, collider }] of Object.entries(def.props)) {
      expect(size(sprite(`bog_prop_${kind}`)), kind).toEqual([...wh])
      expect(collider, kind).toEqual(BOG_PROPS[kind as keyof typeof BOG_PROPS]?.collider)
    }
    for (const c of def.clusters) for (const kind of c.kinds) expect(def.decals[kind], kind).toBeDefined()
    for (const [kind, { size: wh, collider }] of Object.entries(def.water?.kinds ?? {})) {
      const pool = BOG_POOLS[kind as keyof typeof BOG_POOLS]
      expect(pool, kind).toBeDefined()
      expect([...wh]).toEqual([...(pool?.size ?? [])])
      expect(collider).toEqual(pool?.collider)
    }
  })

  it('fits each pool collider to its water body: the edge on the dark bank line', () => {
    for (const [kind, { size, collider }] of Object.entries(BOG_POOLS)) {
      const { rows } = sprite(`bog_patch_${kind}`)
      let x0 = Infinity
      let x1 = -Infinity
      let y0 = Infinity
      let y1 = -Infinity
      rows.forEach((row, y) => [...row].forEach((ch, x) => {
        if (!'IOhcu'.includes(ch)) return
        x0 = Math.min(x0, x)
        x1 = Math.max(x1, x)
        y0 = Math.min(y0, y)
        y1 = Math.max(y1, y)
      }))
      expect((x0 + x1 + 1) / 2 - size[0] / 2, kind).toBe(collider.dx)
      expect((y0 + y1 + 1) / 2 - size[1] / 2, kind).toBe(collider.dy)
      expect([(x1 - x0 + 1) / 2, (y1 - y0 + 1) / 2], kind).toEqual([collider.rx, collider.ry])
    }
  })
})
