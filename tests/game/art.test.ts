import { describe, expect, it } from 'vitest'
import { bobFrames, gridToRgba, type Sprite } from '../../src/game/art/grid'
import { PALETTE_0X72, SPRITES_0X72 } from '../../src/game/art/gen/0x72'
import { SPRITES_ITEMS } from '../../src/game/art/gen/items'
import { SPRITES } from '../../src/game/art'
import { ANIMATIONS, IMAGES, ITEM_ICON_SOURCES } from '../../src/game/assets'

const S: Sprite = { palette: { a: '#222222', w: '#fdf7ed' }, rows: ['.a', 'wa'] }

describe('sprite grids', () => {
  it('turns a grid into RGBA, "." transparent', () => {
    const { width, height, data } = gridToRgba(S)
    expect([width, height]).toEqual([2, 2])
    expect([...data.slice(0, 4)]).toEqual([0, 0, 0, 0])
    expect([...data.slice(4, 8)]).toEqual([0x22, 0x22, 0x22, 255])
    expect([...data.slice(8, 12)]).toEqual([0xfd, 0xf7, 0xed, 255])
  })

  it('rejects ragged rows and unknown characters', () => {
    expect(() => gridToRgba({ ...S, rows: ['.a', 'w'] })).toThrow(/row/)
    expect(() => gridToRgba({ ...S, rows: ['.x', 'wa'] })).toThrow(/x/)
  })

  it('makes a 4-frame bob: still, down 1px, still, up 1px (rows outside the band stay put)', () => {
    const rows = ['....', '.aa.', '.ww.', 'a..a']
    const [f0, f1, f2, f3] = bobFrames(rows, 1, 3)
    expect(f0).toEqual(rows)
    expect(f2).toEqual(rows)
    expect(f1).toEqual(['....', '....', '.aa.', 'awwa'])
    expect(f3).toEqual(['.aa.', '.ww.', '....', 'a..a'])
  })
})

describe('generated grids', () => {
  it('cover every listed animation frame, image and icon, and all decode', () => {
    for (const name of ANIMATIONS) for (const f of [0, 1, 2, 3]) expect(SPRITES_0X72[`${name}_f${f}`], `${name}_f${f}`).toBeDefined()
    for (const name of IMAGES) expect(SPRITES_0X72[name], name).toBeDefined()
    for (const id of Object.keys(ITEM_ICON_SOURCES)) expect(SPRITES_ITEMS[`icon-${id}`], id).toBeDefined()
    for (const s of [...Object.values(SPRITES_0X72), ...Object.values(SPRITES_ITEMS)]) expect(() => gridToRgba(s)).not.toThrow()
  })

  it('keeps the 0x72 outline colour in its palette', () => {
    expect(Object.values(PALETTE_0X72)).toContain('#222222')
  })

  it('has no texture key in two sprite sets', () => {
    expect(Object.keys(SPRITES)).toHaveLength(Object.keys(SPRITES_0X72).length + Object.keys(SPRITES_ITEMS).length)
  })
})
