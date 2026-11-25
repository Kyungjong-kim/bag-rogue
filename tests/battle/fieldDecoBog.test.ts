import { describe, expect, it } from 'vitest'
import { FIELD_CHUNK, FLOOR_SETS, PROP_GAP, PROP_SAFE_RADIUS, chunkLayout, propColliders, type ChunkLayout, type WorldCollider } from '../../src/battle/fieldDeco'
import { PLAYER_RADIUS } from '../../src/battle/constants'
import { blockedBy, obstacleExtent } from '../../src/battle/obstacles'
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
/** Points along an obstacle's edge (circle, ellipse or rect). */
const edge = (c: WorldCollider): [number, number][] =>
  Array.from({ length: 180 }, (_, k) => {
    if (c.kind === 'rect') {
      // walk the perimeter: top, right, bottom, left
      const t = (k / 180) * 4
      const side = Math.floor(t)
      const u = (t - side) * 2 - 1
      const [sx, sy] = side === 0 ? [u, -1] : side === 1 ? [1, u] : side === 2 ? [-u, 1] : [-1, -u]
      return [c.x + sx * c.hw, c.y + sy * c.hh] as [number, number]
    }
    const a = (k / 180) * Math.PI * 2
    return [c.x + Math.cos(a) * c.r, c.y + Math.sin(a) * (c.ry ?? c.r)] as [number, number]
  })
/** Shortest free distance between two obstacles' edges (sampled). */
const gapBetween = (a: WorldCollider, b: WorldCollider): number => {
  const eb = edge(b)
  return Math.min(...edge(a).map(([x, y]) => Math.min(...eb.map(([u, v]) => Math.hypot(x - u, y - v)))))
}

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

  it('makes every pool an obstacle: its water body, mirrored with the patch', () => {
    for (const [cx, cy] of CHUNKS.slice(0, 30)) {
      const l = chunkLayout('bog', cx, cy, 5)
      const pools = l.patches.filter((p) => water?.kinds[p.kind])
      const ellipses = propColliders('bog', cx, cy, 5).flatMap((c) => (c.kind !== 'rect' && c.ry !== undefined ? [c] : []))
      expect(ellipses).toHaveLength(pools.length)
      pools.forEach((p, i) => {
        const spec = water?.kinds[p.kind]
        const c = ellipses[i]
        if (!spec || !c) throw new Error('missing pool collider')
        const [w, h] = spec.size
        expect(c.x).toBeCloseTo(cx * FIELD_CHUNK + p.x + w / 2 + (p.flip ? -1 : 1) * spec.collider.dx)
        expect(c.y).toBeCloseTo(cy * FIELD_CHUNK + p.y + h / 2 + spec.collider.dy)
        expect([c.r, c.ry]).toEqual([spec.collider.rx, spec.collider.ry])
      })
    }
  })

  it('keeps the obstacle rules for props and pools: gap, chunk bounds, safe start, and off the mud puddles', () => {
    for (const seed of [1, 2, 3]) {
      const all = CHUNKS.flatMap(([cx, cy]) => propColliders('bog', cx, cy, seed).map((c) => ({ ...c, cx, cy })))
      for (const c of all) {
        const { hx, hy } = obstacleExtent(c)
        const lx = c.x - c.cx * FIELD_CHUNK
        const ly = c.y - c.cy * FIELD_CHUNK
        expect(lx - hx >= PROP_GAP / 2 && ly - hy >= PROP_GAP / 2 && lx + hx <= FIELD_CHUNK - PROP_GAP / 2 && ly + hy <= FIELD_CHUNK - PROP_GAP / 2).toBe(true)
        expect(Math.min(...edge(c).map(([x, y]) => Math.hypot(x, y)))).toBeGreaterThanOrEqual(PROP_SAFE_RADIUS - 0.01)
        for (const q of puddlesIn({ x: c.x - 64, y: c.y - 64, w: 128, h: 128 }, seed)) {
          expect(((c.x - q.x) / (q.rx + hx)) ** 2 + ((c.y - q.y) / (q.ry + hy)) ** 2).toBeGreaterThanOrEqual(1)
        }
      }
      // the free space between any two obstacles (props or pools) is at least the gap: no pinch a player half fits
      for (let i = 0; i < all.length; i++) {
        for (let j = i + 1; j < all.length; j++) {
          const a = all[i]
          const b = all[j]
          if (!a || !b || Math.hypot(a.x - b.x, a.y - b.y) > 160) continue
          expect(gapBetween(a, b), `${a.x},${a.y} / ${b.x},${b.y}`).toBeGreaterThanOrEqual(PROP_GAP - 0.5)
        }
      }
    }
  })

  it('never seals off floor: the walkable area of every chunk stays one connected region', () => {
    const STEP = 2
    const N = FIELD_CHUNK / STEP
    for (let seed = 0; seed < 300; seed++) {
      const cx = (seed % 7) - 3
      const cy = (Math.floor(seed / 7) % 7) - 3
      const colliders = propColliders('bog', cx, cy, seed)
      if (colliders.length === 0) continue
      const free = new Uint8Array(N * N)
      for (let j = 0; j < N; j++) {
        for (let i = 0; i < N; i++) {
          const p = { x: cx * FIELD_CHUNK + i * STEP + 1, y: cy * FIELD_CHUNK + j * STEP + 1 }
          free[j * N + i] = blockedBy(p, PLAYER_RADIUS, colliders) ? 0 : 1
        }
      }
      const total = free.reduce((a, b) => a + b, 0)
      const start = free.indexOf(1)
      const seen = new Uint8Array(N * N)
      const stack = [start]
      seen[start] = 1
      let reached = 0
      while (stack.length) {
        const k = stack.pop() ?? 0
        reached++
        const i = k % N
        const j = Math.floor(k / N)
        for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
          const ni = i + di
          const nj = j + dj
          const nk = nj * N + ni
          if (ni < 0 || nj < 0 || ni >= N || nj >= N || seen[nk] || !free[nk]) continue
          seen[nk] = 1
          stack.push(nk)
        }
      }
      expect(reached, `seed ${seed} chunk ${cx},${cy}`).toBe(total)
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
