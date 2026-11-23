import type { EnemyId, SpawnRule } from '../core/data/stages'

export interface Spawner {
  /** Advances time by `dt` seconds and returns the enemies to spawn now. `alive` = enemies currently on the field. */
  tick(dt: number, alive: number): EnemyId[]
}

/**
 * Deterministic spawner: each rule fires every `rule.every` seconds (first spawn after one interval).
 * Spawns that would exceed `maxAlive` are dropped, not queued, so a stalled player is not buried later.
 */
export function createSpawner(rules: readonly SpawnRule[], maxAlive: number): Spawner {
  const timers = rules.map(() => 0)
  return {
    tick(dt, alive) {
      const out: EnemyId[] = []
      rules.forEach((rule, i) => {
        let t = (timers[i] ?? 0) + dt
        while (t >= rule.every) {
          t -= rule.every
          if (alive + out.length < maxAlive) out.push(rule.enemyId)
        }
        timers[i] = t
      })
      return out
    },
  }
}
