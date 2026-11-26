import { describe, expect, it } from 'vitest'
import { PLAYER_FOOT_OFFSET } from '../../src/battle/constants'
import { ORIGINAL_ANIMS, SPRITES_ORIGINALS } from '../../src/game/art/gen/originals'
import { ORIGINAL_FEET, heroAnim, hitUntil } from '../../src/game/art/originalCast'
import { DEATH_POP, deathTime } from '../../src/game/combat/death'
import { CHARACTER_ANIMS, ENEMY_ART, firstFrame } from '../../src/game/assets'

const frames = (key: string): (readonly string[])[] =>
  Array.from({ length: ORIGINAL_ANIMS[key]?.frames ?? 0 }, (_, i) => SPRITES_ORIGINALS[`${key}_${i}`]?.rows ?? [])
/** The round-1 cast (the ogre, round 3, has its own tests in tests/battle/attackAnim.test.ts). */
const ROUND1 = Object.fromEntries(Object.entries(ORIGINAL_ANIMS).filter(([k]) => !k.startsWith('orig_ogre')))
const lowestInk = (rows: readonly string[]): number => rows.reduce((low, row, y) => (/[^.]/.test(row) ? y : low), -1)

describe('original cast art (final round 1)', () => {
  it('has the manifest frame counts, timing and canvases', () => {
    expect(ROUND1).toEqual({
      orig_knight_idle: { frames: 6, ms: 160, loop: true, holdLast: 0, size: [30, 28], pivot: [13, 24] },
      orig_knight_run: { frames: 8, ms: 90, loop: true, holdLast: 0, size: [30, 28], pivot: [13, 24] },
      orig_knight_hit: { frames: 1, ms: 250, loop: false, holdLast: 0, size: [30, 28], pivot: [13, 24] },
      orig_goblin_run: { frames: 4, ms: 125, loop: true, holdLast: 0, size: [16, 16], pivot: [8, 15] },
      orig_skeleton_run: { frames: 4, ms: 125, loop: true, holdLast: 0, size: [16, 16], pivot: [8, 15] },
    })
  })

  it('draws every frame on its canvas, never below the ground row (mob runs touch it in 2 of 4 frames)', () => {
    for (const [key, art] of Object.entries(ROUND1)) {
      const all = frames(key)
      for (const rows of all) {
        expect(rows).toHaveLength(art.size[1])
        for (const row of rows) expect(row).toHaveLength(art.size[0])
      }
      const lows = all.map(lowestInk)
      expect(Math.max(...lows)).toBe(art.pivot[1])
      const grounded = lows.filter((y) => y === art.pivot[1]).length
      if (key.startsWith('orig_knight_run')) expect(grounded).toBe(6)
      else if (key.endsWith('_run')) expect(grounded).toBe(2)
      else expect(grounded).toBe(all.length)
    }
  })
})

describe('original goblin colour (user pick A)', () => {
  it('wears the manifest skin ramp #4ba747 / #3d734f, plus only ink and its white eyes and tusks', () => {
    const colours = new Set<string>()
    const art = SPRITES_ORIGINALS
    for (let i = 0; i < 4; i++) {
      const s = art[`orig_goblin_run_${i}`]
      for (const row of s?.rows ?? []) for (const ch of row) if (ch !== '.') colours.add(s?.palette[ch] ?? '?')
    }
    expect([...colours].sort()).toEqual(['#222222', '#3d734f', '#4ba747', '#fdf7ed'])
  })
})

describe('original knight alignment', () => {
  /** Torso box columns (outline to outline): the first row under the collar that is one 7 px ink run. */
  const torso = (rows: readonly string[]): [number, number] | null => {
    for (const row of rows.slice(14, 25)) {
      const m = /^(\.*)([^.]+)\.*$/.exec(row)
      if (m && m[2]?.length === 7) return [m[1]?.length ?? 0, (m[1]?.length ?? 0) + 6]
    }
    return null
  }

  it('keeps the torso on the same columns in the idle, hit and run frames, so flipping never shifts the body', () => {
    const seen = new Set<string>()
    for (const key of ['orig_knight_idle', 'orig_knight_hit', 'orig_knight_run']) {
      for (const rows of frames(key)) seen.add(JSON.stringify(torso(rows)))
    }
    expect([...seen]).toEqual([JSON.stringify([10, 16])])
  })

  it('has its manifest pivot under the torso centre (continuous x = pivot x + 0.5), so the sprite origin is the body', () => {
    for (const key of ['orig_knight_idle', 'orig_knight_hit', 'orig_knight_run']) {
      const pivotX = ORIGINAL_ANIMS[key]?.pivot[0] ?? 0
      for (const rows of frames(key)) {
        const box = torso(rows)
        expect(box).not.toBeNull()
        expect(((box?.[0] ?? 0) + (box?.[1] ?? 0) + 1) / 2).toBe(pivotX + 0.5)
      }
    }
  })

  it('centres the still legs under the torso', () => {
    for (const rows of frames('orig_knight_idle')) {
      const ink = [...(rows[24] ?? '')].flatMap((c, x) => (c === '.' ? [] : [x]))
      // the sink frame spreads the feet 1 px each way
      expect((Math.min(...ink) + Math.max(...ink)) / 2).toBe(13)
    }
  })
})

describe('original cast placement', () => {
  /** Feet edge below the position for a sprite with this origin, on this animation's canvas. */
  const feetBelow = (anim: string, origin: readonly [number, number] | undefined): number => {
    const art = ORIGINAL_ANIMS[anim]
    return (art?.pivot[1] ?? 0) + 1 - (origin?.[1] ?? 0) * (art?.size[1] ?? 0)
  }
  const pivotX = (anim: string, origin: readonly [number, number] | undefined): number =>
    (origin?.[0] ?? 0) * (ORIGINAL_ANIMS[anim]?.size[0] ?? 0) - 0.5

  it('keeps the hero feet PLAYER_FOOT_OFFSET below its position and a mob 8 below, like the 0x72 art', () => {
    const squire = CHARACTER_ANIMS.squire
    expect(feetBelow(squire.idle, squire.origin)).toBeCloseTo(PLAYER_FOOT_OFFSET)
    expect(pivotX(squire.idle, squire.origin)).toBeCloseTo(13)
    for (const id of ['goblin', 'skeleton'] as const) {
      const art = ENEMY_ART[id]
      expect(feetBelow(art.anim, art.origin)).toBeCloseTo(ORIGINAL_FEET.mob)
      expect(pivotX(art.anim, art.origin)).toBeCloseTo(8)
    }
  })

  it('keeps a mob the 0x72 small-mob size, so its HP bar (10 px above the position) clears the head', () => {
    for (const id of ['goblin', 'skeleton'] as const) {
      const art = ENEMY_ART[id]
      expect(ORIGINAL_ANIMS[art.anim]?.size).toEqual([16, 16])
      expect(art.scale).toBe(1)
      const top = -(art.origin?.[1] ?? 0) * 16
      const highest = Math.min(...frames(art.anim).map((rows) => rows.findIndex((r) => /[^.]/.test(r))))
      expect(top + highest).toBeGreaterThan(-10)
    }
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

describe('original hero hit and death (QA 20; death look 2026-11-26)', () => {
  const squire = CHARACTER_ANIMS.squire

  it('shows the hit frame from the hurt itself (hit-stop included) for the 250 ms hold, then run or idle', () => {
    const hurtAt = 1000
    const until = hitUntil(hurtAt, squire.hit)
    expect(until).toBe(hurtAt + 250)
    // the first frame after the hurt, still inside the ~85 ms hit-stop
    expect(heroAnim(hurtAt, until, false, squire)).toBe('orig_knight_hit')
    expect(heroAnim(hurtAt + 85, until, true, squire)).toBe('orig_knight_hit')
    expect(heroAnim(hurtAt + 249, until, true, squire)).toBe('orig_knight_hit')
    expect(heroAnim(hurtAt + 250, until, true, squire)).toBe('orig_knight_run')
    expect(heroAnim(hurtAt + 250, until, false, squire)).toBe('orig_knight_idle')
  })

  it('never shows a hit frame for a hero without one', () => {
    const hunter = CHARACTER_ANIMS.hunter
    expect(hitUntil(1000, hunter.hit)).toBe(0)
    expect(heroAnim(1000, 5000, true, hunter)).toBe('elf_m_run_anim')
  })

  it('dies with the 0x72 death look (pop 140 ms, the 15-frame 30 fps puff), which the end banner waits for', () => {
    expect(DEATH_POP).toEqual({ scale: 1.35, ms: 140, fx: 'fx_death_poof' })
    expect(deathTime()).toBe(500)
    expect(squire.death).toBe(true)
    expect(CHARACTER_ANIMS.hunter.death).toBeUndefined()
    // the dust is no longer converted
    expect(Object.keys(ORIGINAL_ANIMS).some((k) => k.includes('dust'))).toBe(false)
  })
})
