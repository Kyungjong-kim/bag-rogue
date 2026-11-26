import { describe, expect, it } from 'vitest'
import { OUTLINE, bobFrames, gridToRgba, type Sprite } from '../../src/game/art/grid'
import { PALETTE_0X72, SPRITES_0X72 } from '../../src/game/art/gen/0x72'
import { FX_ANIMS, SPRITES_FX } from '../../src/game/art/gen/fx'
import { SPRITES_ITEMS } from '../../src/game/art/gen/items'
import { FX_SOURCES } from '../../src/game/art/sources'
import { SPRITES_BOG } from '../../src/game/art/custom/bog'
import { SPRITES_CAMP } from '../../src/game/art/custom/camp'
import { SPRITES_FOREST } from '../../src/game/art/custom/forest'
import { SPRITES_FORTRESS } from '../../src/game/art/custom/fortress'
import { SPRITES_FORTRESS_FX } from '../../src/game/art/custom/fortressFx'
import { SPRITES_DUNGEON } from '../../src/game/art/custom/dungeon'
import { SPRITES_DUNGEON_UNITS } from '../../src/game/art/custom/dungeonUnits'
import { SPRITES_HELL } from '../../src/game/art/custom/hell'
import { SPRITES_HELL_UNITS } from '../../src/game/art/custom/hellUnits'
import { SPRITES_ORIGINALS } from '../../src/game/art/gen/originals'
import { SPRITES_TOWER_DAMAGE } from '../../src/game/art/custom/towerDamage'
import { SPRITES_STRUCTURE_DAMAGE } from '../../src/game/art/custom/structureDamage'
import { SPRITES_FORTRESS_UNITS } from '../../src/game/art/custom/fortressUnits'
import { SPRITES_ORC_CHIEF } from '../../src/game/art/custom/orcChief'
import { SPRITES_SWAMP } from '../../src/game/art/custom/swamp'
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
    // the 0x72 chests have 3 frames, the rest 4
    for (const name of ANIMATIONS) for (const f of name.startsWith('chest_') ? [0, 1, 2] : [0, 1, 2, 3]) expect(SPRITES_0X72[`${name}_f${f}`], `${name}_f${f}`).toBeDefined()
    for (const name of IMAGES) expect(SPRITES_0X72[name], name).toBeDefined()
    for (const id of Object.keys(ITEM_ICON_SOURCES)) expect(SPRITES_ITEMS[`icon-${id}`], id).toBeDefined()
    for (const s of [...Object.values(SPRITES_0X72), ...Object.values(SPRITES_ITEMS)]) expect(() => gridToRgba(s)).not.toThrow()
  })

  it('keeps the 0x72 outline colour in its palette', () => {
    expect(Object.values(PALETTE_0X72)).toContain('#222222')
  })

  it('has no texture key in two sprite sets', () => {
    expect(Object.keys(SPRITES)).toHaveLength(Object.keys(SPRITES_0X72).length + Object.keys(SPRITES_ITEMS).length + Object.keys(SPRITES_FX).length + Object.keys(SPRITES_SWAMP).length + Object.keys(SPRITES_FOREST).length + Object.keys(SPRITES_BOG).length + Object.keys(SPRITES_CAMP).length + Object.keys(SPRITES_ORC_CHIEF).length + Object.keys(SPRITES_FORTRESS).length + Object.keys(SPRITES_FORTRESS_UNITS).length + Object.keys(SPRITES_FORTRESS_FX).length + Object.keys(SPRITES_DUNGEON).length + Object.keys(SPRITES_DUNGEON_UNITS).length + Object.keys(SPRITES_HELL).length + Object.keys(SPRITES_HELL_UNITS).length + Object.keys(SPRITES_ORIGINALS).length + Object.keys(SPRITES_TOWER_DAMAGE).length + Object.keys(SPRITES_STRUCTURE_DAMAGE).length)
  })
})

describe('pixelfx effects', () => {
  const colours = new Set(Object.values(PALETTE_0X72))

  it('has an animation for every source, with all its frames decoding to the stated size in 0x72 colours', () => {
    expect(Object.keys(FX_ANIMS).sort()).toEqual(FX_SOURCES.map((f) => f.key).sort())
    let frames = 0
    for (const [key, fx] of Object.entries(FX_ANIMS)) {
      for (let i = 0; i < fx.frames; i++) {
        const s = SPRITES_FX[`${key}_${i}`]
        if (!s) throw new Error(`${key}_${i} missing`)
        const { width, height } = gridToRgba(s)
        expect([width, height], `${key}_${i}`).toEqual([...fx.size])
        for (const hex of Object.values(s.palette)) expect(colours.has(hex), hex).toBe(true)
        frames += 1
      }
      expect(key.endsWith('_f0')).toBe(false)
    }
    expect(Object.keys(SPRITES_FX)).toHaveLength(frames)
  })

  it('loops the mud puddles and the poison pool, plays the one-shot effects once', () => {
    const looping = Object.entries(FX_ANIMS).filter(([, fx]) => fx.loop).map(([k]) => k).sort()
    // the gate sheets are loops too (the gates' idle frames; the crack and debris sheets are only shown frame by frame)
    const gates = looping.filter((k) => k.startsWith('fx_gate_'))
    expect(gates).toHaveLength(19)
    // the hell hazards are loops too (lava, cracks; the fissure's sheet is shown frame by frame by the vent's phase)
    const hell = looping.filter((k) => k.startsWith('fx_hell_'))
    expect(hell).toEqual(['fx_hell_crack_a', 'fx_hell_crack_b', 'fx_hell_fissure', 'fx_hell_pool_l', 'fx_hell_pool_m', 'fx_hell_pool_s', 'fx_hell_river_l', 'fx_hell_river_m'])
    expect(looping.filter((k) => !k.startsWith('fx_gate_') && !k.startsWith('fx_hell_'))).toEqual(['fx_flame_breath', 'fx_mud_l', 'fx_mud_m', 'fx_mud_s', 'fx_poison_pool', 'fx_shaman_fireball'])
    expect(FX_ANIMS['fx_mud_s']?.size).toEqual([24, 12])
    expect(FX_ANIMS['fx_mud_m']?.size).toEqual([32, 16])
    expect(FX_ANIMS['fx_mud_l']?.size).toEqual([48, 24])
    expect(FX_ANIMS['fx_poison_pool']?.size).toEqual([60, 30])
  })
})

describe('swamp sprites', () => {
  const colours = new Set(Object.values(PALETTE_0X72))
  const enemies = ['frog_anim', 'mushroom_anim']

  it('has four frames per enemy, all decodable', () => {
    for (const name of enemies) for (const f of [0, 1, 2, 3]) expect(SPRITES_SWAMP[`${name}_f${f}`], `${name}_f${f}`).toBeDefined()
    for (const s of Object.values(SPRITES_SWAMP)) expect(() => gridToRgba(s)).not.toThrow()
  })

  it('uses only 0x72 colours', () => {
    for (const s of Object.values(SPRITES_SWAMP)) for (const hex of Object.values(s.palette)) expect(colours.has(hex), hex).toBe(true)
  })

  it('outlines enemy sprites: every opaque pixel next to transparency is the outline colour', () => {
    for (const name of enemies) {
      for (const f of [0, 1, 2, 3]) {
        const s = SPRITES_SWAMP[`${name}_f${f}`]
        if (!s) throw new Error(name)
        const at = (x: number, y: number) => s.rows[y]?.[x] ?? '.'
        s.rows.forEach((row, y) => [...row].forEach((ch, x) => {
          if (ch === '.') return
          const edge = [at(x - 1, y), at(x + 1, y), at(x, y - 1), at(x, y + 1)].includes('.')
          if (edge) expect(s.palette[ch], `${name}_f${f} ${x},${y}`).toBe(OUTLINE)
        }))
      }
    }
  })

  it('has the spit glob (outlined, 8x8)', () => {
    const glob = SPRITES_SWAMP['poison_glob']
    if (!glob) throw new Error('missing spit glob')
    expect([glob.rows.length, glob.rows[0]?.length]).toEqual([8, 8])
    const at = (x: number, y: number) => glob.rows[y]?.[x] ?? '.'
    glob.rows.forEach((row, y) => [...row].forEach((ch, x) => {
      if (ch === '.') return
      if ([at(x - 1, y), at(x + 1, y), at(x, y - 1), at(x, y + 1)].includes('.')) expect(glob.palette[ch], `poison_glob ${x},${y}`).toBe(OUTLINE)
    }))
  })

  it('has an open-mouth frog frame, outlined, the same size as the run frames', () => {
    const open = SPRITES_SWAMP['frog_open']
    const run = SPRITES_SWAMP['frog_anim_f0']
    if (!open || !run) throw new Error('missing frog frames')
    expect([open.rows.length, open.rows[0]?.length]).toEqual([run.rows.length, run.rows[0]?.length])
    const at = (x: number, y: number) => open.rows[y]?.[x] ?? '.'
    open.rows.forEach((row, y) => [...row].forEach((ch, x) => {
      if (ch === '.') return
      if ([at(x - 1, y), at(x + 1, y), at(x, y - 1), at(x, y + 1)].includes('.')) expect(open.palette[ch], `frog_open ${x},${y}`).toBe(OUTLINE)
    }))
  })
})

