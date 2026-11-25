import { describe, expect, it } from 'vitest'
import { FIELD_CHUNK, FIELD_TILES, FLOOR_SETS, PROP_GAP, PROP_SAFE_RADIUS, PROP_SPACING, chunkLayout, propColliders } from '../../src/battle/fieldDeco'

const CHUNKS: [number, number][] = []
for (let cy = -4; cy <= 4; cy++) for (let cx = -4; cx <= 4; cx++) CHUNKS.push([cx, cy])

describe('field decoration layout', () => {
  it('is the same for the same set, chunk and seed', () => {
    expect(chunkLayout('meadow', 3, -2, 42)).toEqual(chunkLayout('meadow', 3, -2, 42))
  })

  it('differs between chunks and between seeds', () => {
    expect(chunkLayout('meadow', 0, 0, 42)).not.toEqual(chunkLayout('meadow', 1, 0, 42))
    expect(chunkLayout('meadow', 0, 0, 42)).not.toEqual(chunkLayout('meadow', 0, 1, 42))
    expect(chunkLayout('meadow', 0, 0, 42)).not.toEqual(chunkLayout('meadow', 0, 0, 43))
  })

  it('keeps counts in range and everything inside the chunk', () => {
    const def = FLOOR_SETS.meadow
    let props = 0
    for (const seed of [1, 2, 3]) {
      for (const [cx, cy] of CHUNKS) {
        const l = chunkLayout('meadow', cx, cy, seed)
        expect(l.base).toHaveLength(FIELD_TILES * FIELD_TILES)
        for (const t of l.base) expect(t >= 0 && t < def.base.length).toBe(true)
        const paths = l.patches.filter((p) => p.group === 'paths')
        expect(paths.length).toBeLessThanOrEqual(2)
        expect(l.patches.length - paths.length).toBeLessThanOrEqual(3)
        for (const p of l.patches) {
          const [w, h] = def.patches[p.group].kinds[p.kind]?.size ?? [Infinity, Infinity]
          expect(p.x >= 0 && p.y >= 0 && p.x + w <= FIELD_CHUNK && p.y + h <= FIELD_CHUNK, `${p.kind} at ${p.x},${p.y}`).toBe(true)
        }
        expect(l.decals.length).toBeGreaterThanOrEqual(25)
        expect(l.decals.length).toBeLessThanOrEqual(45)
        for (const d of l.decals) {
          const [w, h] = def.decals[d.kind] ?? [Infinity, Infinity]
          expect(d.x >= 0 && d.y >= 0 && d.x + w <= FIELD_CHUNK && d.y + h <= FIELD_CHUNK).toBe(true)
        }
        expect(l.props.length).toBeLessThanOrEqual(2)
        props += l.props.length
      }
    }
    // sparse: well under one prop per chunk on average, but they do appear
    expect(props / (CHUNKS.length * 3)).toBeGreaterThan(0.3)
    expect(props / (CHUNKS.length * 3)).toBeLessThan(1)
  })

  it('puts fewer decals on bare earth than on grass', () => {
    let on = 0
    let onArea = 0
    let total = 0
    for (const [cx, cy] of CHUNKS) {
      const l = chunkLayout('meadow', cx, cy, 9)
      total += l.decals.length
      for (const p of l.patches.filter((q) => q.group === 'paths')) {
        const [w, h] = FLOOR_SETS.meadow.patches.paths.kinds[p.kind]?.size ?? [0, 0]
        // the bare middle of the patch: its inscribed ellipse, shrunk a little
        onArea += (Math.PI * w * h * 0.7) / 4
        on += l.decals.filter((d) => {
          const [dw, dh] = FLOOR_SETS.meadow.decals[d.kind] ?? [0, 0]
          return ((d.x + dw / 2 - p.x - w / 2) / (w / 2)) ** 2 + ((d.y + dh / 2 - p.y - h / 2) / (h / 2)) ** 2 < 0.7
        }).length
      }
    }
    const density = total / (CHUNKS.length * FIELD_CHUNK * FIELD_CHUNK)
    expect(on / onArea).toBeLessThan(density * 0.6)
  })
})

describe('prop colliders', () => {
  it('are deterministic and match the layout props', () => {
    expect(propColliders('meadow', -2, 3, 5)).toEqual(propColliders('meadow', -2, 3, 5))
    const l = chunkLayout('meadow', -2, 3, 5)
    expect(propColliders('meadow', -2, 3, 5)).toHaveLength(l.props.length)
  })

  it('stay inside their own chunk with half the gap to spare, and keep the gap from each other', () => {
    for (const seed of [1, 2, 3, 4]) {
      const all = CHUNKS.flatMap(([cx, cy]) => propColliders('meadow', cx, cy, seed).map((c) => ({ ...c, cx, cy })))
      for (const c of all) {
        const lx = c.x - c.cx * FIELD_CHUNK
        const ly = c.y - c.cy * FIELD_CHUNK
        const m = c.r + PROP_GAP / 2
        expect(lx >= m && ly >= m && lx <= FIELD_CHUNK - m && ly <= FIELD_CHUNK - m, `${lx},${ly}`).toBe(true)
      }
      for (let i = 0; i < all.length; i++) {
        for (let j = i + 1; j < all.length; j++) {
          const a = all[i]
          const b = all[j]
          if (!a || !b) continue
          expect(Math.hypot(a.x - b.x, a.y - b.y) - a.r - b.r).toBeGreaterThanOrEqual(PROP_GAP)
        }
      }
    }
  })

  it('keep props of one chunk at least PROP_SPACING apart', () => {
    for (const seed of [1, 2, 3, 4]) {
      for (const [cx, cy] of CHUNKS) {
        const ps = chunkLayout('meadow', cx, cy, seed).props
        for (let i = 0; i < ps.length; i++) for (let j = i + 1; j < ps.length; j++) {
          const a = ps[i]
          const b = ps[j]
          if (a && b) expect(Math.hypot(a.x - b.x, a.y - b.y)).toBeGreaterThanOrEqual(PROP_SPACING)
        }
      }
    }
  })

  it('never come near the start', () => {
    for (let seed = 0; seed < 40; seed++) {
      for (const [cx, cy] of [[-1, -1], [0, -1], [-1, 0], [0, 0]] as const) {
        for (const c of propColliders('meadow', cx, cy, seed)) expect(Math.hypot(c.x, c.y) - c.r).toBeGreaterThanOrEqual(PROP_SAFE_RADIUS)
        // the whole sprite stays clear of the origin too, not just the footprint
        for (const p of chunkLayout('meadow', cx, cy, seed).props) {
          const [w, h] = FLOOR_SETS.meadow.props[p.kind]?.size ?? [0, 0]
          const x0 = cx * FIELD_CHUNK + p.x - w / 2
          const y0 = cy * FIELD_CHUNK + p.y - h
          const inBox = 0 >= x0 && 0 <= x0 + w && 0 >= y0 && 0 <= y0 + h
          expect(inBox).toBe(false)
        }
      }
    }
  })
})
