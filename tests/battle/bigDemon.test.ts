import { describe, expect, it } from 'vitest'
import { BIG_DEMON_TIMING, BREATH_HALF_WIDTH, BREATH_LENGTH, BREATH_MOUTH, FISSURE_CELLS, FISSURE_GAP, IMP_SUMMONS, IMP_SUMMON_RADIUS, breathHits, breathLine, breathTicks, fissureCells, fissureSchedule, impPoints } from '../../src/battle/bigDemon'
import { BOSS_ATTACKS, actTime, recoverTime, telegraphTime } from '../../src/battle/bossAi'

describe('big demon', () => {
  it('uses its four hell skills in the spec order', () => {
    expect(BOSS_ATTACKS['big-demon']).toEqual(['flameBreath', 'lavaFissure', 'leap', 'impSummon', 'lavaFissure'])
  })

  it('breathes a straight jet from its mouth toward the player, mirrored when facing left', () => {
    const right = breathLine({ x: 0, y: 0 }, false, { x: 200, y: BREATH_MOUTH.y })
    expect(right.from).toEqual({ x: BREATH_MOUTH.x, y: BREATH_MOUTH.y })
    expect(right.dir).toEqual({ x: 1, y: 0 })
    expect(breathLine({ x: 0, y: 0 }, true, { x: -200, y: 0 }).from.x).toBe(-BREATH_MOUTH.x)
    // segment vs circle: inside the band along its length, not past its end
    expect(breathHits(right, { x: BREATH_MOUTH.x + 60, y: BREATH_MOUTH.y + BREATH_HALF_WIDTH + 6 }, 6)).toBe(true)
    expect(breathHits(right, { x: BREATH_MOUTH.x + 60, y: BREATH_MOUTH.y + BREATH_HALF_WIDTH + 7 }, 6)).toBe(false)
    expect(breathHits(right, { x: BREATH_MOUTH.x + BREATH_LENGTH + BREATH_HALF_WIDTH + 7, y: BREATH_MOUTH.y }, 6)).toBe(false)
  })

  it('burns for its act, ticking at once and every 0.3 s', () => {
    expect(actTime('flameBreath')).toBe(BIG_DEMON_TIMING.flameBreath)
    expect(breathTicks(0)).toBe(1)
    expect(breathTicks(0.31)).toBe(2)
    expect(breathTicks(10)).toBe(5)
    expect(telegraphTime('flameBreath', true)).toBe(BIG_DEMON_TIMING.flameBreathTelegraphEnraged)
  })

  it('lays the fissure out from the feet and erupts it nearest first', () => {
    const cells = fissureCells({ x: 0, y: 0 }, { x: 0, y: 1 })
    expect(cells).toHaveLength(FISSURE_CELLS)
    expect(cells[0]).toEqual({ x: 0, y: FISSURE_GAP })
    expect(fissureSchedule(0)).toBe(1)
    expect(fissureSchedule(10)).toBe(FISSURE_CELLS)
    expect(recoverTime('lavaFissure')).toBeGreaterThan(0.5)
  })

  it('stands after the leap and spreads the imps round itself', () => {
    expect(recoverTime('leap')).toBe(BIG_DEMON_TIMING.leapRecover)
    const pts = impPoints({ x: 0, y: 0 }, 0)
    expect(pts).toHaveLength(IMP_SUMMONS)
    for (const p of pts) expect(Math.hypot(p.x, p.y)).toBeCloseTo(IMP_SUMMON_RADIUS)
  })
})
