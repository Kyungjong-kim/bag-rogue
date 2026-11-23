import { describe, expect, it } from 'vitest'
import { BOSS_SLAM_RADIUS, BOSS_TIMING, bulletAngles, createBossAi, slamHits, stepBossAi, type BossAttack } from '../../src/battle/bossAi'

const LIST: BossAttack[] = ['slam', 'charge']

describe('boss AI', () => {
  it('chases, warns, fires, recovers and moves to the next attack', () => {
    let s = createBossAi()
    let r = stepBossAi(s, BOSS_TIMING.chase, 1, LIST)
    expect(r.warn).toBe('slam')
    expect(r.state.mode).toBe('telegraph')
    r = stepBossAi(r.state, BOSS_TIMING.telegraph, 1, LIST)
    expect(r.fire).toBe('slam')
    r = stepBossAi(r.state, 0.01, 1, LIST) // act ends at once for a slam
    expect(r.state.mode).toBe('recover')
    r = stepBossAi(r.state, BOSS_TIMING.recover, 1, LIST)
    expect(r.state).toMatchObject({ mode: 'chase', next: 1, attack: null })
    s = r.state
    r = stepBossAi(s, BOSS_TIMING.chase, 1, LIST)
    expect(r.warn).toBe('charge')
    r = stepBossAi(r.state, BOSS_TIMING.telegraph, 1, LIST)
    expect(r.fire).toBe('charge')
    expect(r.state).toMatchObject({ mode: 'act', timer: BOSS_TIMING.charge })
  })

  it('enrages once below half HP and speeds up its rhythm', () => {
    const r = stepBossAi(createBossAi(), 0.1, 0.49, LIST)
    expect(r.enraged).toBe(true)
    expect(r.state.enraged).toBe(true)
    expect(r.state.timer).toBeLessThanOrEqual(BOSS_TIMING.chaseEnraged)
    expect(stepBossAi(r.state, 0.1, 0.3, LIST).enraged).toBe(false)
    const warned = stepBossAi(r.state, BOSS_TIMING.chaseEnraged, 0.3, LIST)
    expect(warned.state.timer).toBe(BOSS_TIMING.telegraphEnraged)
  })

  it('shapes bullet patterns and slam hits', () => {
    expect(bulletAngles('ring', 0)).toHaveLength(12)
    expect(bulletAngles('spiral', 0, 1)[0]).toBeCloseTo(0.25)
    const fan = bulletAngles('fan', Math.PI / 2)
    expect(fan).toHaveLength(5)
    expect(fan[2]).toBeCloseTo(Math.PI / 2)
    expect(slamHits({ x: 0, y: 0 }, { x: BOSS_SLAM_RADIUS + 5, y: 0 }, 6)).toBe(true)
    expect(slamHits({ x: 0, y: 0 }, { x: BOSS_SLAM_RADIUS + 7, y: 0 }, 6)).toBe(false)
  })
})
