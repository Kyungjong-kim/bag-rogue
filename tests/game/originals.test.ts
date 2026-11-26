import { describe, expect, it } from 'vitest'
import { PLAYER_FOOT_OFFSET } from '../../src/battle/constants'
import { ORIGINAL_ANIMS, SPRITES_ORIGINALS } from '../../src/game/art/gen/originals'
import { DUST_POOF_ORIGIN, ORIGINAL_FEET, ORIGINAL_FRAME, feetY, originalOrigin } from '../../src/game/art/originalCast'
import { CHARACTER_ANIMS, ENEMY_ART, firstFrame } from '../../src/game/assets'

const frames = (key: string): (readonly string[])[] =>
  Array.from({ length: ORIGINAL_ANIMS[key]?.frames ?? 0 }, (_, i) => SPRITES_ORIGINALS[`${key}_${i}`]?.rows ?? [])
const lowestInk = (rows: readonly string[]): number => rows.reduce((low, row, y) => (/[^.]/.test(row) ? y : low), -1)

describe('original cast art', () => {
  it('has the motion kit frame counts and rates', () => {
    expect(ORIGINAL_ANIMS).toEqual({
      orig_knight_idle: { frames: 6, fps: 6 },
      orig_knight_run: { frames: 8, fps: 11 },
      orig_knight_hit: { frames: 1, fps: 3 },
      orig_goblin_run: { frames: 8, fps: 11 },
      orig_goblin_hit: { frames: 1, fps: 3 },
      orig_skeleton_run: { frames: 8, fps: 11 },
      orig_skeleton_hit: { frames: 1, fps: 3 },
      fx_dust_poof: { frames: 6, fps: 12 },
    })
  })

  it('draws every frame on the 30x28 kit canvas, standing on the ground row (runs: 6 of 8 frames, the rest in flight)', () => {
    for (const key of Object.keys(ORIGINAL_ANIMS)) {
      const all = frames(key)
      for (const rows of all) {
        expect(rows).toHaveLength(ORIGINAL_FRAME.height)
        for (const row of rows) expect(row).toHaveLength(ORIGINAL_FRAME.width)
      }
      if (key === 'fx_dust_poof') continue
      const lows = all.map(lowestInk)
      expect(Math.max(...lows)).toBe(ORIGINAL_FRAME.ground)
      expect(lows.filter((y) => y === ORIGINAL_FRAME.ground).length).toBe(key.endsWith('_run') ? 6 : all.length)
    }
  })

  it('centres the legs on column 12.5 when still', () => {
    for (const rows of frames('orig_knight_idle')) {
      const ground = rows[ORIGINAL_FRAME.ground] ?? ''
      const ink = [...ground].flatMap((c, x) => (c === '.' ? [] : [x]))
      // the sink frame spreads the feet 1 px each way
      expect((Math.min(...ink) + Math.max(...ink) + 1) / 2).toBe(ORIGINAL_FRAME.bodyX)
    }
  })
})

describe('original cast placement', () => {
  it('keeps the hero feet PLAYER_FOOT_OFFSET below its position and a mob 8 below, like the 0x72 art', () => {
    const hero = CHARACTER_ANIMS.squire.origin
    expect(hero).toEqual(originalOrigin(ORIGINAL_FEET.hero))
    expect(feetY(100, hero?.[1] ?? 0, ORIGINAL_FRAME.height)).toBeCloseTo(100 + PLAYER_FOOT_OFFSET)
    for (const id of ['goblin', 'skeleton'] as const) {
      const origin = ENEMY_ART[id].origin
      expect(feetY(100, origin?.[1] ?? 0, ORIGINAL_FRAME.height)).toBeCloseTo(100 + ORIGINAL_FEET.mob)
      expect((origin?.[0] ?? 0) * ORIGINAL_FRAME.width).toBe(ORIGINAL_FRAME.bodyX)
      expect(ENEMY_ART[id].hit).toBe(`orig_${id}_hit`)
    }
  })

  it('puts the dust pivot on the ground under the body', () => {
    expect(DUST_POOF_ORIGIN[1] * ORIGINAL_FRAME.height).toBe(ORIGINAL_FRAME.ground + 1)
    expect(DUST_POOF_ORIGIN[0] * ORIGINAL_FRAME.width).toBe(ORIGINAL_FRAME.bodyX)
  })

  it('starts original animations on `_0` and 0x72 ones on `_f0`; the hunter keeps the elf', () => {
    expect(firstFrame('orig_knight_idle')).toBe('orig_knight_idle_0')
    expect(firstFrame('elf_m_idle_anim')).toBe('elf_m_idle_anim_f0')
    expect(CHARACTER_ANIMS.hunter).toEqual({ idle: 'elf_m_idle_anim', run: 'elf_m_run_anim' })
    for (const key of [firstFrame(CHARACTER_ANIMS.squire.idle), firstFrame(ENEMY_ART.goblin.anim), firstFrame(ENEMY_ART.skeleton.anim)]) {
      expect(SPRITES_ORIGINALS[key]).toBeDefined()
    }
  })
})
