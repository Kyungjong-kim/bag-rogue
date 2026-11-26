import { describe, expect, it } from 'vitest'
import { BIG_DEMON_TIMING, BREATH_OFFSET, FISSURE_CELLS, FISSURE_GAP, IMP_SUMMONS, IMP_SUMMON_RADIUS, breathArea, breathTicks, fissureCells, fissureSchedule, impPoints } from '../../src/battle/bigDemon'
import { BOSS_ATTACKS, actTime, recoverTime, telegraphTime } from '../../src/battle/bossAi'

describe('big demon', () => {
  it('uses its four hell skills in the spec order', () => {
    expect(BOSS_ATTACKS['big-demon']).toEqual(['flameBreath', 'lavaFissure', 'leap', 'impSummon', 'lavaFissure'])
  })

  it('breathes in front of itself for its act, ticking at once and every 0.3 s', () => {
    expect(breathArea({ x: 0, y: 0 }, { x: 1, y: 0 }).x).toBe(BREATH_OFFSET)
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
