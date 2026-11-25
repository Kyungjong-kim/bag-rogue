import { describe, expect, it } from 'vitest'
import { FIELD_CHUNK, FLOOR_SETS, PROP_GAP, PROP_SAFE_RADIUS, chunkLayout, propColliders, type ChunkLayout } from '../../src/battle/fieldDeco'
import { puddlesIn } from '../../src/battle/puddles'

const CHUNKS: [number, number][] = []
for (let cy = -4; cy <= 4; cy++) for (let cx = -4; cx <= 4; cx++) CHUNKS.push([cx, cy])
const bog = FLOOR_SETS.bog
const water = bog.water

type Ellipse = { x: number; y: number; rx: number; ry: number }
const poolEllipses = (l: ChunkLayout): Ellipse[] =>
  l.patches.filter((p) => water?.kinds[p.kind]).map((p) => {
    const [w, h] = water?.kinds[p.kind]?.size ?? [0, 0]
    return { x: p.x + w / 2, y: p.y + h / 2, rx: w / 2, ry: h / 2 }
  })
const inside = (e: Ellipse, x: number, y: number, k = 1): boolean => ((x - e.x) / (e.rx * k)) ** 2 + ((y - e.y) / (e.ry * k)) ** 2 < 1

describe('bog floor set', () => {
  it('is deterministic per set, chunk and seed, and differs from the meadow', () => {
    expect(chunkLayout('bog', 2, -1, 9)).toEqual(chunkLayout('bog', 2, -1, 9))
    expect(chunkLayout('bog', 2, -1, 9)).not.toEqual(chunkLayout('bog', 3, -1, 9))
    expect(chunkLayout('bog', 2, -1, 9)).not.toEqual(chunkLayout('meadow', 2, -1, 9))
  })

  it('keeps everything inside the chunk, has water, and fewer props than the forest', () => {
    let pools = 0
    let props = 0
    let meadowProps = 0
    for (const [cx, cy] of CHUNKS) {
      const l = chunkLayout('bog', cx, cy, 4)
      expect(l.clearings).toEqual([])
      for (const p of l.patches) {
        const [w, h] = bog.patches.kinds[p.kind]?.size ?? water?.kinds[p.kind]?.size ?? [Infinity, Infinity]
        expect(p.x >= 0 && p.y >= 0 && p.x + w <= FIELD_CHUNK && p.y + h <= FIELD_CHUNK, p.kind).toBe(true)
      }
      for (const d of l.decals) {
        const [w, h] = bog.decals[d.kind] ?? [Infinity, Infinity]
        expect(d.x >= 0 && d.y >= 0 && d.x + w <= FIELD_CHUNK && d.y + h <= FIELD_CHUNK, d.kind).toBe(true)
      }
      pools += poolEllipses(l).length
      props += l.props.length
      meadowProps += chunkLayout('meadow', cx, cy, 4).props.length
    }
    expect(pools / CHUNKS.length).toBeGreaterThan(0.8)
    expect(props / CHUNKS.length).toBeGreaterThan(0.8)
    expect(props).toBeLessThan(meadowProps)
  })

  it('floats lily pads only inside pools, and keeps props off the water', () => {
    let lilies = 0
    for (const seed of [1, 2, 3]) {
      for (const [cx, cy] of CHUNKS) {
        const l = chunkLayout('bog', cx, cy, seed)
        const pools = poolEllipses(l)
        for (const d of l.decals.filter((q) => q.kind.startsWith('lilypad'))) {
          lilies++
          const [w, h] = bog.decals[d.kind] ?? [0, 0]
          expect(pools.some((e) => inside(e, d.x + w / 2, d.y + h / 2, 0.9)), `${d.kind} at ${d.x},${d.y}`).toBe(true)
        }
        for (const p of l.props) expect(pools.some((e) => inside(e, p.x + p.collider.dx, p.y + p.collider.dy))).toBe(false)
      }
    }
    expect(lilies).toBeGreaterThan(0)
  })

  it('clusters decals where they grow: most reeds by water, mushrooms beside props', () => {
    let reeds = 0
    let reedsByWater = 0
    let mushrooms = 0
    let mushroomsByProps = 0
    for (const [cx, cy] of CHUNKS) {
      const l = chunkLayout('bog', cx, cy, 6)
      const pools = poolEllipses(l)
      for (const d of l.decals) {
        const [w, h] = bog.decals[d.kind] ?? [0, 0]
        const fx = d.x + w / 2
        const fy = d.y + h
        if (d.kind.startsWith('reed') || d.kind.startsWith('cattail')) {
          reeds++
          if (pools.some((e) => inside(e, fx, fy, 1.4))) reedsByWater++
        }
        if (d.kind.startsWith('mushroom')) {
          mushrooms++
          if (l.props.some((p) => Math.hypot(p.x - fx, p.y + p.collider.dy - fy) < 40)) mushroomsByProps++
        }
      }
    }
    expect(reedsByWater / reeds).toBeGreaterThan(0.7)
    expect(mushrooms).toBeGreaterThan(0)
    expect(mushroomsByProps).toBe(mushrooms)
  })

  it('keeps the meadow rules for props: gap, chunk bounds, safe start, and off the mud puddles', () => {
    for (const seed of [1, 2, 3]) {
      const all = CHUNKS.flatMap(([cx, cy]) => propColliders('bog', cx, cy, seed).map((c) => ({ ...c, cx, cy })))
      for (const c of all) {
        const m = c.r + PROP_GAP / 2
        const lx = c.x - c.cx * FIELD_CHUNK
        const ly = c.y - c.cy * FIELD_CHUNK
        expect(lx >= m && ly >= m && lx <= FIELD_CHUNK - m && ly <= FIELD_CHUNK - m).toBe(true)
        expect(Math.hypot(c.x, c.y) - c.r).toBeGreaterThanOrEqual(PROP_SAFE_RADIUS)
        for (const q of puddlesIn({ x: c.x - 64, y: c.y - 64, w: 128, h: 128 }, seed)) {
          expect(((c.x - q.x) / (q.rx + c.r)) ** 2 + ((c.y - q.y) / (q.ry + c.r)) ** 2).toBeGreaterThanOrEqual(1)
        }
      }
      for (let i = 0; i < all.length; i++) {
        for (let j = i + 1; j < all.length; j++) {
          const a = all[i]
          const b = all[j]
          if (a && b) expect(Math.hypot(a.x - b.x, a.y - b.y) - a.r - b.r).toBeGreaterThanOrEqual(PROP_GAP)
        }
      }
    }
  })

  it('keeps pools off the mud puddles', () => {
    for (const seed of [1, 2]) {
      for (const [cx, cy] of CHUNKS) {
        const ox = cx * FIELD_CHUNK
        const oy = cy * FIELD_CHUNK
        const puddles = puddlesIn({ x: ox - 64, y: oy - 64, w: FIELD_CHUNK + 128, h: FIELD_CHUNK + 128 }, seed)
        for (const e of poolEllipses(chunkLayout('bog', cx, cy, seed))) {
          for (const q of puddles) expect(((ox + e.x - q.x) / (e.rx + q.rx)) ** 2 + ((oy + e.y - q.y) / (e.ry + q.ry)) ** 2).toBeGreaterThanOrEqual(1)
        }
      }
    }
  })
})
