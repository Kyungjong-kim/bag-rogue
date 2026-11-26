import { describe, expect, it } from 'vitest'
import {
  DIRT_SPAN, FIELD_CHUNK, FIELD_TILES, FLOOR_SETS, PROP_GAP, PROP_SAFE_RADIUS, PROP_SPACING, chunkLayout, dirtMask, onDirt, propColliders,
} from '../../src/battle/fieldDeco'
import { obstacleExtent } from '../../src/battle/obstacles'

const CHUNKS: [number, number][] = []
for (let cy = -4; cy <= 4; cy++) for (let cx = -4; cx <= 4; cx++) CHUNKS.push([cx, cy])
const def = FLOOR_SETS.meadow
/** Meadow props are all circles: the radius. */
const radius = (c: Parameters<typeof obstacleExtent>[0]): number => obstacleExtent(c).hx
const cell = (m: Uint8Array, x: number, y: number): number => m[(y + 1) * DIRT_SPAN + x + 1] ?? -1

describe('field decoration layout', () => {
  it('is the same for the same set, chunk and seed', () => {
    expect(chunkLayout('meadow', 3, -2, 42)).toEqual(chunkLayout('meadow', 3, -2, 42))
    expect(dirtMask('meadow', 3, -2, 42)).toEqual(dirtMask('meadow', 3, -2, 42))
  })

  it('differs between chunks and between seeds', () => {
    expect(chunkLayout('meadow', 0, 0, 42)).not.toEqual(chunkLayout('meadow', 1, 0, 42))
    expect(chunkLayout('meadow', 0, 0, 42)).not.toEqual(chunkLayout('meadow', 0, 1, 42))
    expect(chunkLayout('meadow', 0, 0, 42)).not.toEqual(chunkLayout('meadow', 0, 0, 43))
  })

  it('keeps counts in range and everything inside the chunk', () => {
    let props = 0
    for (const seed of [1, 2, 3]) {
      for (const [cx, cy] of CHUNKS) {
        const l = chunkLayout('meadow', cx, cy, seed)
        expect(l.base).toHaveLength(FIELD_TILES * FIELD_TILES)
        for (const t of l.base) expect(t >= 0 && t < def.base.length).toBe(true)
        expect(l.patches.length).toBeLessThan(def.patches.count.length)
        for (const p of l.patches) {
          const [w, h] = def.patches.kinds[p.kind]?.size ?? [Infinity, Infinity]
          expect(p.x >= 0 && p.y >= 0 && p.x + w <= FIELD_CHUNK && p.y + h <= FIELD_CHUNK, `${p.kind} at ${p.x},${p.y}`).toBe(true)
        }
        expect(l.clearings.length).toBeLessThan(def.clearings.count.length)
        for (const c of l.clearings) for (const o of c.lobes) expect(o.x - o.rx >= 0 && o.y - o.ry >= 0 && o.x + o.rx <= FIELD_CHUNK && o.y + o.ry <= FIELD_CHUNK).toBe(true)
        // v4: a third of the old count, in rare mixed groups
        expect(l.decals.length).toBeGreaterThanOrEqual(Math.floor(def.decalCount[0] * 0.8))
        expect(l.decals.length).toBeLessThanOrEqual(def.decalCount[1] + def.edgeTufts.count[1])
        for (const d of l.decals) {
          const [w, h] = def.decals[d.kind] ?? [Infinity, Infinity]
          expect(d.x >= 0 && d.y >= 0 && d.x + w <= FIELD_CHUNK && d.y + h <= FIELD_CHUNK).toBe(true)
        }
        props += l.props.length
      }
    }
    // about 2–4 obstacles per chunk on average
    const mean = props / (CHUNKS.length * 3)
    expect(mean).toBeGreaterThan(1.8)
    expect(mean).toBeLessThan(4)
  })

  it('grows trees in groves', () => {
    let groves = 0
    for (const [cx, cy] of CHUNKS) {
      const trees = chunkLayout('meadow', cx, cy, 5).props.filter((p) => p.kind in def.grove.kinds)
      if (trees.some((a) => trees.filter((b) => b !== a && Math.hypot(a.x - b.x, a.y - b.y) < 60).length >= 1)) groves++
    }
    expect(groves).toBeGreaterThan(CHUNKS.length * 0.25)
  })

  it('puts fewer decals on dirt than on grass', () => {
    let on = 0
    let total = 0
    let dirtArea = 0
    for (const [cx, cy] of CHUNKS.slice(0, 30)) {
      const l = chunkLayout('meadow', cx, cy, 9)
      const m = dirtMask('meadow', cx, cy, 9)
      for (let y = 0; y < FIELD_CHUNK; y++) for (let x = 0; x < FIELD_CHUNK; x++) if (cell(m, x, y) >= 2) dirtArea++
      total += l.decals.length
      on += l.decals.filter((d) => {
        const [w, h] = def.decals[d.kind] ?? [0, 0]
        return cell(m, Math.floor(d.x + w / 2), Math.floor(d.y + h / 2)) >= 2
      }).length
    }
    expect(dirtArea).toBeGreaterThan(0)
    const density = total / (30 * FIELD_CHUNK * FIELD_CHUNK)
    // v4 has a third of the decals; the edge tufts on the dirt's rim stay, so the dirt keeps a larger share
    expect(on / dirtArea).toBeLessThan(density * 0.7)
  })
})

describe('dirt trails', () => {
  it('get faint ruts along wide stretches, and soft tufts along their edges', () => {
    let ruts = 0
    let edgeTufts = 0
    for (const [cx, cy] of CHUNKS.slice(0, 30)) {
      const m = dirtMask('meadow', cx, cy, 2)
      for (let y = 0; y < FIELD_CHUNK; y++) for (let x = 0; x < FIELD_CHUNK; x++) if (cell(m, x, y) === 4) ruts++
      for (const d of chunkLayout('meadow', cx, cy, 2).decals) {
        const [w, h] = def.decals[d.kind] ?? [0, 0]
        if (def.edgeTufts.kinds.includes(d.kind) && cell(m, d.x + Math.floor(w / 2), d.y + h + 1) >= 1) edgeTufts++
      }
    }
    expect(ruts).toBeGreaterThan(0)
    expect(edgeTufts).toBeGreaterThan(30)
  })

  it('keep single flowers in clumps: none stands alone', () => {
    const { kinds, group, radius } = def.clumpOnly
    let singles = 0
    for (const [cx, cy] of CHUNKS) {
      const ds = chunkLayout('meadow', cx, cy, 3).decals
      for (const a of ds.filter((d) => kinds.includes(d.kind))) {
        singles++
        expect(ds.some((b) => b !== a && group.includes(b.kind) && Math.hypot(a.x - b.x, a.y - b.y) < radius)).toBe(true)
      }
    }
    expect(singles).toBeGreaterThan(0)
  })

  it('cover a modest share of the field, as trails and clearings', () => {
    let dirt = 0
    for (const [cx, cy] of CHUNKS.slice(0, 30)) {
      const m = dirtMask('meadow', cx, cy, 2)
      for (let y = 0; y < FIELD_CHUNK; y++) for (let x = 0; x < FIELD_CHUNK; x++) if (cell(m, x, y) >= 1) dirt++
    }
    const share = dirt / (30 * FIELD_CHUNK * FIELD_CHUNK)
    expect(share).toBeGreaterThan(0.02)
    expect(share).toBeLessThan(0.2)
  })

  it('continue across chunk edges: the apron matches the neighbour', () => {
    let crossings = 0
    for (const seed of [1, 2, 3]) {
      for (const [cx, cy] of CHUNKS.slice(0, 40)) {
        const a = dirtMask('meadow', cx, cy, seed)
        const right = dirtMask('meadow', cx + 1, cy, seed)
        const below = dirtMask('meadow', cx, cy + 1, seed)
        for (let k = 0; k < FIELD_CHUNK; k++) {
          // clearings never reach the edge, so the edge band is trails only and must agree exactly
          expect(cell(a, FIELD_CHUNK, k), `right ${cx},${cy} ${k}`).toBe(cell(right, 0, k))
          expect(cell(a, k, FIELD_CHUNK), `below ${cx},${cy} ${k}`).toBe(cell(below, k, 0))
          if (cell(a, FIELD_CHUNK - 1, k) >= 2 && cell(right, 0, k) >= 2) crossings++
        }
      }
    }
    expect(crossings).toBeGreaterThan(0)
  })

  it('agree with the point query', () => {
    const m = dirtMask('meadow', 1, 1, 4)
    let agree = 0
    let n = 0
    for (let y = 2; y < FIELD_CHUNK; y += 9) {
      for (let x = 2; x < FIELD_CHUNK; x += 9) {
        if (cell(m, x, y) === 1) continue
        n++
        if ((cell(m, x, y) >= 2) === onDirt('meadow', 1, 1, 4, x, y)) agree++
      }
    }
    expect(agree / n).toBeGreaterThan(0.95)
  })
})

describe('prop colliders', () => {
  it('are deterministic and match the layout props', () => {
    expect(propColliders('meadow', -2, 3, 5)).toEqual(propColliders('meadow', -2, 3, 5))
    expect(propColliders('meadow', -2, 3, 5)).toHaveLength(chunkLayout('meadow', -2, 3, 5).props.length)
  })

  it('stay inside their own chunk with half the gap to spare, and keep the gap from each other', () => {
    for (const seed of [1, 2, 3, 4]) {
      const all = CHUNKS.flatMap(([cx, cy]) => propColliders('meadow', cx, cy, seed).map((c) => ({ ...c, cx, cy })))
      for (const c of all) {
        const lx = c.x - c.cx * FIELD_CHUNK
        const ly = c.y - c.cy * FIELD_CHUNK
        const m = radius(c) + PROP_GAP / 2
        expect(lx >= m && ly >= m && lx <= FIELD_CHUNK - m && ly <= FIELD_CHUNK - m, `${lx},${ly}`).toBe(true)
      }
      for (let i = 0; i < all.length; i++) {
        for (let j = i + 1; j < all.length; j++) {
          const a = all[i]
          const b = all[j]
          if (a && b) expect(Math.hypot(a.x - b.x, a.y - b.y) - radius(a) - radius(b)).toBeGreaterThanOrEqual(PROP_GAP)
        }
      }
    }
  })

  it('keep props of one chunk at least PROP_SPACING apart, and off the dirt', () => {
    for (const seed of [1, 2, 3, 4]) {
      for (const [cx, cy] of CHUNKS) {
        const ps = chunkLayout('meadow', cx, cy, seed).props
        for (const p of ps) expect(onDirt('meadow', cx, cy, seed, p.x + p.collider.dx, p.y + p.collider.dy)).toBe(false)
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
        for (const c of propColliders('meadow', cx, cy, seed)) expect(Math.hypot(c.x, c.y) - radius(c)).toBeGreaterThanOrEqual(PROP_SAFE_RADIUS)
      }
    }
  })
})
