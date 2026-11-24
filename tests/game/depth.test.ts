import { describe, expect, it } from 'vitest'
import { DEPTH, entityDepth } from '../../src/game/depth'

describe('draw order on the endless field', () => {
  it('keeps entities between the floor/coins and the effects, wherever they are', () => {
    for (const y of [-50_000, -12, 0, 640, 50_000, 5e9, -5e9]) {
      const d = entityDepth(y)
      expect(d).toBeGreaterThan(DEPTH.coin)
      expect(d).toBeLessThan(DEPTH.projectile)
    }
    expect(DEPTH.floor).toBeLessThan(DEPTH.puddle)
    expect(DEPTH.puddle).toBeLessThan(DEPTH.coin)
    expect(DEPTH.projectile).toBeLessThan(DEPTH.weaponFx)
    expect(DEPTH.weaponFx).toBeLessThan(DEPTH.text)
  })

  it('sorts entities by y', () => {
    expect(entityDepth(-20)).toBeLessThan(entityDepth(10))
  })
})
