import { describe, expect, it } from 'vitest'
import { BOSS_ATTACKS, BOSS_SLAM_RADIUS, BOSS_SPIRAL_GAP, BOSS_SPIRAL_WAVES, BOSS_CHARGE_SPEED, BOSS_TIMING, bulletAngles, createBossAi, jumpPose, slamHits, slamTracking, startSpiral, telegraphTime, stepBossAi, stepSpiral, type BossAttack, TONGUE_HALF_WIDTH, TONGUE_LENGTH, pullPosition, pullTarget, shouldPull, tongueHits } from '../../src/battle/bossAi'

const LIST: BossAttack[] = ['slam', 'charge']

describe('boss AI', () => {
  it('chases, warns, fires, recovers and moves to the next attack', () => {
    let s = createBossAi()
    let r = stepBossAi(s, BOSS_TIMING.chase, 1, LIST)
    expect(r.warn).toBe('slam')
    expect(r.state.mode).toBe('telegraph')
    r = stepBossAi(r.state, telegraphTime('slam', false), 1, LIST)
    expect(r.fire).toBe('slam')
    r = stepBossAi(r.state, 0.01, 1, LIST) // act ends at once for a slam
    expect(r.state.mode).toBe('recover')
    r = stepBossAi(r.state, BOSS_TIMING.recover, 1, LIST)
    expect(r.state).toMatchObject({ mode: 'chase', next: 1, attack: null })
    s = r.state
    r = stepBossAi(s, BOSS_TIMING.chase, 1, LIST)
    expect(r.warn).toBe('charge')
    r = stepBossAi(r.state, telegraphTime('charge', false), 1, LIST)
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
    expect(warned.state.timer).toBe(telegraphTime('slam', true))
    expect(telegraphTime('slam', true)).toBeLessThan(telegraphTime('slam', false))
    expect(telegraphTime('charge', true)).toBeLessThan(telegraphTime('charge', false))
  })

  it('lets the slam mark follow the player, then locks it with time left to walk out', () => {
    let r = stepBossAi(createBossAi(), BOSS_TIMING.chase, 1, LIST)
    expect(slamTracking(r.state)).toBe(true)
    r = stepBossAi(r.state, BOSS_TIMING.slamTrack + 0.01, 1, LIST)
    expect(slamTracking(r.state)).toBe(false)
    expect(r.state.mode).toBe('telegraph')
    // a player already walking (80 px/s) clears the slam (radius + body) within the lock, even enraged
    const escape = (BOSS_SLAM_RADIUS + 6) / 80
    expect(BOSS_TIMING.slamLockEnraged).toBeGreaterThan(escape)
  })

  it('charges clearly faster than the player walks, and further than before', () => {
    expect(BOSS_CHARGE_SPEED).toBeGreaterThanOrEqual(80 * 2.5)
    expect(BOSS_CHARGE_SPEED * BOSS_TIMING.charge).toBeGreaterThanOrEqual(100)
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

  it('cycles the whole attack list and starts over', () => {
    const list = BOSS_ATTACKS['big-demon'] ?? []
    let state = createBossAi()
    const warned: BossAttack[] = []
    for (let i = 0; i < 600 && warned.length < list.length + 1; i++) {
      const r = stepBossAi(state, 0.1, 1, list)
      state = r.state
      if (r.warn) warned.push(r.warn)
    }
    expect(warned).toEqual([...list, list[0]])
  })

  it('fires the spiral volleys one gap apart on the battle clock', () => {
    let sp = startSpiral()
    const fired: number[] = []
    let t = 0
    while (sp && t < 2) {
      const r = stepSpiral(sp, 0.05)
      t += 0.05
      sp = r.state
      if (r.fire !== null) fired.push(r.fire)
    }
    expect(fired).toEqual(Array.from({ length: BOSS_SPIRAL_WAVES - 1 }, (_, i) => i + 1))
    expect(t).toBeCloseTo(Math.ceil(((BOSS_SPIRAL_WAVES - 1) * BOSS_SPIRAL_GAP) / 0.05) * 0.05)
  })
})

describe('giant frog tongue', () => {
  const from = { x: 0, y: 0 }
  const dir = { x: 1, y: 0 }

  it('warns for 0.7 s (0.55 enraged) and cycles slam, tongue, spit, charge, tongue, spit', () => {
    expect(telegraphTime('tongue', false)).toBeCloseTo(0.7)
    expect(telegraphTime('tongue', true)).toBeCloseTo(0.55)
    expect(BOSS_ATTACKS['giant-frog']).toEqual(['slam', 'tongue', 'spit', 'charge', 'tongue', 'spit'])
    expect(telegraphTime('spit', false)).toBeCloseTo(0.7)
    expect(telegraphTime('spit', true)).toBeCloseTo(0.55)
  })

  it('hits along its lane only', () => {
    expect(tongueHits(from, dir, { x: 100, y: TONGUE_HALF_WIDTH + 6 }, 6)).toBe(true)
    expect(tongueHits(from, dir, { x: 100, y: TONGUE_HALF_WIDTH + 7 }, 6)).toBe(false)
    expect(tongueHits(from, dir, { x: TONGUE_LENGTH + 1, y: 0 }, 6)).toBe(false)
    expect(tongueHits(from, dir, { x: -5, y: 0 }, 6)).toBe(false)
  })

  it('pulls the player to just in front of the boss, easing out', () => {
    expect(pullTarget(from, dir, 18)).toEqual({ x: 38, y: 0 })
    const a = { x: 120, y: 0 }
    const b = { x: 38, y: 0 }
    expect(pullPosition(a, b, 0)).toEqual(a)
    expect(pullPosition(a, b, 1)).toEqual(b)
    expect(pullPosition(a, b, 0.5).x).toBeLessThan(79)
  })

  it('only pulls a player who is farther than radius + gap along the lane', () => {
    expect(shouldPull(from, dir, { x: 30, y: 0 }, 18)).toBe(false)
    expect(shouldPull(from, dir, { x: 38, y: 0 }, 18)).toBe(false)
    expect(shouldPull(from, dir, { x: 120, y: 0 }, 18)).toBe(true)
  })
})

describe('jump pose', () => {
  const a = { x: 10, y: 20 }
  const b = { x: 110, y: -80 }
  it('starts and ends exactly on the endpoints, on the ground', () => {
    expect(jumpPose(a, b, 0, 40)).toEqual({ x: 10, y: 20, lift: 0, shadowScale: 1 })
    expect(jumpPose(a, b, 1, 40)).toEqual({ x: 110, y: -80, lift: 0, shadowScale: 1 })
  })
  it('peaks at the middle with the full height and the smallest shadow', () => {
    const p = jumpPose(a, b, 0.5, 40)
    expect(p.lift).toBeCloseTo(40)
    expect(p.x).toBeCloseTo(60)
    expect(p.shadowScale).toBeCloseTo(0.6)
  })
  it('keeps the shadow within bounds and the lift non-negative', () => {
    for (let t = 0; t <= 1; t += 0.05) {
      const p = jumpPose(a, b, t, 40)
      expect(p.shadowScale).toBeGreaterThanOrEqual(0.6 - 1e-9)
      expect(p.shadowScale).toBeLessThanOrEqual(1)
      expect(p.lift).toBeGreaterThanOrEqual(0)
    }
  })
  it('clamps t outside 0..1', () => {
    expect(jumpPose(a, b, -3, 40)).toEqual(jumpPose(a, b, 0, 40))
    expect(jumpPose(a, b, 7, 40)).toEqual(jumpPose(a, b, 1, 40))
  })
})
