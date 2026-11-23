import { describe, expect, it } from 'vitest'
import { createSpawner } from '../../src/battle/spawner'

describe('createSpawner', () => {
  it('spawns each rule on its own interval', () => {
    const s = createSpawner([{ enemyId: 'goblin', every: 1 }, { enemyId: 'imp', every: 2.5 }], 100)
    const spawned: string[] = []
    for (let i = 0; i < 10; i++) spawned.push(...s.tick(0.5, 0))
    expect(spawned.filter((id) => id === 'goblin')).toHaveLength(5)
    expect(spawned.filter((id) => id === 'imp')).toHaveLength(2)
  })

  it('handles a large time step', () => {
    expect(createSpawner([{ enemyId: 'goblin', every: 1 }], 100).tick(3.2, 0)).toHaveLength(3)
  })

  it('drops spawns above the alive cap instead of queueing them', () => {
    const s = createSpawner([{ enemyId: 'goblin', every: 1 }], 2)
    expect(s.tick(3, 1)).toHaveLength(1)
    expect(s.tick(1, 0)).toHaveLength(1)
  })
})
