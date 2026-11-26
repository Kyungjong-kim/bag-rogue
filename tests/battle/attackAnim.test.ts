import { describe, expect, it } from 'vitest'
import { OGRE_ATTACK_ANIMS, OGRE_FEET, OGRE_ROCK_RELEASE, attackClock, attackStarts, attackStep, rockReleasePoint } from '../../src/battle/attackAnim'
import { BOSS_TIMING, recoverTime, slamLockTime, telegraphTime, type BossAttack } from '../../src/battle/bossAi'
import { ORIGINAL_ANIMS } from '../../src/game/art/gen/originals'
import { stepOrigin } from '../../src/game/art/originalCast'
import { ENEMY_ART, ENEMY_ATTACK_ANIMS } from '../../src/game/assets'

const ogre = ENEMY_ATTACK_ANIMS.ogre
const stepsOf = (attack: BossAttack) => ORIGINAL_ANIMS[ogre?.attacks[attack] ?? '']?.steps ?? []

describe('ogre attack frames (round 3 manifest)', () => {
  it('has the manifest frame counts and run/idle loops', () => {
    expect(['quake', 'hammerSwing', 'boulder', 'slam'].map((a) => stepsOf(a as BossAttack).length)).toEqual([12, 11, 9, 12])
    expect(ORIGINAL_ANIMS.orig_ogre_run).toMatchObject({ frames: 4, ms: 150, loop: true, size: [53, 36] })
    expect(ORIGINAL_ANIMS.orig_ogre_idle).toMatchObject({ frames: 4, ms: 200, loop: true, size: [53, 36] })
    expect(ORIGINAL_ANIMS.orig_ogre_hammerSwing_trail?.steps?.map((s) => s.with)).toEqual([4, 5, 6, 7])
  })

  for (const attack of ['quake', 'hammerSwing', 'boulder', 'slam'] as const) {
    for (const enraged of [false, true]) {
      it(`${attack}${enraged ? ' (enraged)' : ''}: holds the warning key through the warning and lands the impact frame on the judgement`, () => {
        const steps = stepsOf(attack)
        const spec = OGRE_ATTACK_ANIMS[attack]
        if (!spec) throw new Error('no spec')
        const judge = telegraphTime(attack, enraged)
        const lock = attack === 'slam' ? judge - slamLockTime(enraged) : judge
        const starts = attackStarts(steps, spec, { judge, lock })
        const index = (key: string) => steps.findIndex((s) => s.key === key)
        const impact = spec.anchors.find((a) => a.at === 'judge')?.key ?? ''
        expect(starts[index(impact)]).toBeCloseTo(judge)
        // every held key is on screen for a real span within the warning
        for (const h of spec.stretch.map(index)) {
          const span = (starts[h + 1] ?? 0) - (starts[h] ?? 0)
          expect(span).toBeGreaterThan(0)
          expect(attackStep(steps, starts, (starts[h] ?? 0) + span / 2)).toBe(h)
          expect((starts[h] ?? 0) + span).toBeLessThanOrEqual(judge + 1e-9)
        }
        // starts never go backwards; frames start at 0
        expect(starts[0]).toBe(0)
        for (let i = 1; i < starts.length; i++) expect(starts[i] ?? 0).toBeGreaterThanOrEqual(starts[i - 1] ?? 0)
        if (attack === 'slam') expect(starts[index('slam_f1')]).toBeCloseTo(lock)
      })
    }
  }

  it('reads the attack clock from the AI: warning time left, then the recover', () => {
    const judge = telegraphTime('quake', false)
    expect(attackClock({ mode: 'telegraph', attack: 'quake', timer: judge, enraged: false }).t).toBeCloseTo(0)
    expect(attackClock({ mode: 'telegraph', attack: 'quake', timer: 0.1, enraged: false }).t).toBeCloseTo(judge - 0.1)
    expect(attackClock({ mode: 'recover', attack: 'quake', timer: recoverTime('quake'), enraged: false }).t).toBeCloseTo(judge)
    expect(BOSS_TIMING.recover).toBeGreaterThan(0)
  })

  it('runs out after the last frame (the idle loop takes over)', () => {
    const steps = stepsOf('quake')
    const starts = attackStarts(steps, OGRE_ATTACK_ANIMS.quake ?? { anchors: [], stretch: [] }, { judge: 0.8, lock: 0.8 })
    expect(attackStep(steps, starts, 10)).toBe(-1)
  })
})

describe('ogre placement (round 3 art)', () => {
  it('keeps the feet 18 sprite px below the position (where the old 40×36 art had them) in every frame; scale 2, radius 20', () => {
    expect(ENEMY_ART.ogre).toMatchObject({ anim: 'orig_ogre_run', scale: 2, radius: 20 })
    const run = ORIGINAL_ANIMS.orig_ogre_run
    const origin = ENEMY_ART.ogre.origin
    expect(run && origin && run.pivot[1] + 1 - origin[1] * run.size[1]).toBeCloseTo(OGRE_FEET)
    for (const attack of ['quake', 'hammerSwing', 'boulder', 'slam'] as const) {
      for (const step of stepsOf(attack)) {
        const o = stepOrigin(step, OGRE_FEET)
        expect(step.pivot[1] + 1 - o[1] * step.size[1]).toBeCloseTo(OGRE_FEET)
        expect(o[0] * step.size[0]).toBeCloseTo(step.pivot[0] + 0.5)
      }
    }
  })

  it('throws the rock from its hands on the release frame, mirrored when it faces left', () => {
    const at = { x: 100, y: 200 }
    expect(rockReleasePoint(at, false, 2, OGRE_FEET)).toEqual({ x: 100 + OGRE_ROCK_RELEASE.dx * 2, y: 200 + (OGRE_FEET + OGRE_ROCK_RELEASE.dy) * 2 })
    expect(rockReleasePoint(at, true, 2, OGRE_FEET).x).toBe(100 - OGRE_ROCK_RELEASE.dx * 2)
    expect(stepsOf('boulder').findIndex((s) => s.key === 'lift_f2')).toBe(5)
  })
})
