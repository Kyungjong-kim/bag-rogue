import { describe, expect, it } from 'vitest'
import { FLOOR_SETS, chunkLayout, type FloorSet } from '../../src/battle/fieldDeco'
import { FIELD_TILES } from '../../src/battle/fieldGrid'

const SETS = (Object.keys(FLOOR_SETS) as FloorSet[]).filter((s) => FLOOR_SETS[s].wear)

describe('worn floor variants (FloorSetDef.wear)', () => {
  it.each(SETS)('%s: never lays the same variant on two touching tiles, across chunk edges too', (set) => {
    const wear = new Set(FLOOR_SETS[set].wear?.tiles)
    for (const seed of [1, 2]) {
      // a 3×3-chunk window of world tiles
      const N = FIELD_TILES * 3
      const grid: number[] = []
      for (let cy = -1; cy <= 1; cy++) {
        for (let cx = -1; cx <= 1; cx++) {
          chunkLayout(set, cx, cy, seed).base.forEach((t, i) => {
            const x = (cx + 1) * FIELD_TILES + (i % FIELD_TILES)
            const y = (cy + 1) * FIELD_TILES + Math.floor(i / FIELD_TILES)
            grid[y * N + x] = t
          })
        }
      }
      let worn = 0
      let touching = 0
      for (let y = 0; y < N; y++) {
        for (let x = 0; x < N; x++) {
          const t = grid[y * N + x] ?? -1
          if (!wear.has(t)) continue
          worn++
          for (const [dx, dy] of [[1, 0], [-1, 1], [0, 1], [1, 1]] as const) {
            const nx = x + dx
            const ny = y + dy
            if (nx >= 0 && nx < N && ny < N && grid[ny * N + nx] === t) touching++
          }
        }
      }
      expect(worn, `${set} seed ${seed}: some worn tiles`).toBeGreaterThan(0)
      expect(touching, `${set} seed ${seed}`).toBe(0)
    }
  })
})
