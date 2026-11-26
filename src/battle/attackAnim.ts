import { recoverTime, slamLockTime, telegraphTime, type BossAiState, type BossAttack } from './bossAi'

/**
 * Boss attacks played as short animations (manual 14; user 2026-11-26 「짧은 애니로」) instead of one held pose. Each
 * frame has its own ms; the warning keeps the AI's timing: a few frames are pinned to AI moments (`anchors`: the
 * judgement at the end of the warning, the slam's lock) and the held keys (`stretch`, the warning's hold) grow or shrink
 * so each pinned frame starts exactly then. After the last pin the frames play at their own pace.
 */
export interface AttackAnimSpec {
  /** Frame keys (manifest `key`) pinned to an AI moment: `judge` = the end of the warning, `lock` = the slam lock. */
  anchors: readonly { key: string; at: 'judge' | 'lock' }[]
  /** Frame keys that absorb the slack before the next pin (the held warning keys). */
  stretch: readonly string[]
}

/** The ogre's four attacks (manifest phases): the impact or release key lands on the judgement. */
export const OGRE_ATTACK_ANIMS: Readonly<Partial<Record<BossAttack, AttackAnimSpec>>> = {
  quake: { anchors: [{ key: 'quake_f2', at: 'judge' }], stretch: ['quake_f1'] },
  hammerSwing: { anchors: [{ key: 'swing', at: 'judge' }], stretch: ['swing_up'] },
  boulder: { anchors: [{ key: 'lift_f2', at: 'judge' }], stretch: ['lift_f1'] },
  // crouch while the mark tracks, the air key from the lock (the jump), the landing on the judgement
  slam: { anchors: [{ key: 'slam_f1', at: 'lock' }, { key: 'slam_f2', at: 'judge' }], stretch: ['slam_f0', 'slam_f1'] },
}

/** Seconds since the attack's warning started, and its warning length (`judge`) and slam lock start (`lock`). */
export function attackClock(ai: Pick<BossAiState, 'mode' | 'attack' | 'timer' | 'enraged'>): { t: number; judge: number; lock: number } {
  const judge = telegraphTime(ai.attack, ai.enraged)
  const lock = ai.attack === 'slam' ? judge - slamLockTime(ai.enraged) : judge
  if (ai.mode === 'telegraph') return { t: judge - ai.timer, judge, lock }
  if (ai.mode === 'recover') return { t: judge + (recoverTime(ai.attack) - ai.timer), judge, lock }
  // the ogre's attacks have no act phase: anything else sits on the judgement
  return { t: judge, judge, lock }
}

/**
 * Start time (s from the warning start) of each frame: frames play at their `ms`; between pins the `stretch` frames
 * take the slack (shared equally), or every frame shrinks in proportion when there is not enough time.
 */
export function attackStarts(steps: readonly { ms: number; key: string | null }[], spec: AttackAnimSpec, times: { judge: number; lock: number }): number[] {
  const pins = spec.anchors
    .map((a) => ({ index: steps.findIndex((s) => s.key === a.key), at: a.at === 'judge' ? times.judge : times.lock }))
    .filter((p) => p.index > 0)
    .sort((a, b) => a.index - b.index)
  const starts = new Array<number>(steps.length).fill(0)
  let from = { index: 0, at: 0 }
  for (const pin of [...pins, null]) {
    const end = pin ? pin.index : steps.length
    const seg = steps.slice(from.index, end).map((s) => s.ms / 1000)
    if (pin) {
      const room = Math.max(0, pin.at - from.at)
      const base = seg.reduce((a, b) => a + b, 0)
      const stretch = seg.map((_, i) => spec.stretch.includes(steps[from.index + i]?.key ?? ''))
      const n = stretch.filter(Boolean).length
      if (room >= base && n > 0) seg.forEach((d, i) => (seg[i] = d + (stretch[i] ? (room - base) / n : 0)))
      else if (base > 0) seg.forEach((d, i) => (seg[i] = (d * room) / base))
    }
    let t = from.at
    seg.forEach((d, i) => {
      starts[from.index + i] = t
      t += d
    })
    if (pin) from = pin
  }
  return starts
}

/** The frame shown `t` s into the attack: the last one started; -1 once the last frame has run its `ms`. */
export function attackStep(steps: readonly { ms: number }[], starts: readonly number[], t: number): number {
  let i = 0
  while (i + 1 < starts.length && (starts[i + 1] ?? Infinity) <= t) i++
  const last = steps.length - 1
  return i === last && t >= (starts[last] ?? 0) + (steps[last]?.ms ?? 0) / 1000 ? -1 : i
}

/** The ogre's rock leaves its hands on the release frame here, sprite px from the feet pivot (mirrored when it faces left). */
export const OGRE_ROCK_RELEASE = { dx: 23.5, dy: -22 } as const

/** World point the rock flies from: the boss at `at` (feet `feet` sprite px below), drawn at `scale`, facing left or not. */
export function rockReleasePoint(at: { x: number; y: number }, faceLeft: boolean, scale: number, feet: number): { x: number; y: number } {
  return { x: at.x + (faceLeft ? -1 : 1) * OGRE_ROCK_RELEASE.dx * scale, y: at.y + (feet + OGRE_ROCK_RELEASE.dy) * scale }
}
/** The ogre's feet are this many sprite px below its position (where the old 40×36 art had them: origin 0.5, 0.5). */
export const OGRE_FEET = 18