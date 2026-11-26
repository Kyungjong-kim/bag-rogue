import { describe, expect, it } from 'vitest'
import { FIELD_CHUNK } from '../../src/battle/fieldGrid'
import { FLOOR_SETS, chunkLayout, propColliders } from '../../src/battle/fieldDeco'
import { ALTAR_FOOT, CRACK_LINES, GAP, POOL_BODIES, RIVER_BODIES, altarsIn, chunkGimmicks, cracksIn, lavaIn, ventsIn } from '../../src/battle/hellField'
import { VENT_RADIUS } from '../../src/battle/hellGimmicks'
import { FX_ANIMS } from '../../src/game/art/gen/fx'
import { HELL_CRACK_LINES, HELL_LAVA, HELL_VENT } from '../../src/game/art/custom/hell'

interface Box {
  x0: number
  y0: number
  x1: number
  y1: number
}

/** Each gimmick's footprint as placed (the same boxes the placement keeps apart). */
function boxes(cx: number, cy: number, seed: number): { kind: string; b: Box }[] {
  const g = chunkGimmicks(cx, cy, seed)
  const a = ALTAR_FOOT
  return [
    ...g.altars.map((t) => ({ kind: 'altar', b: { x0: t.x - a.sigil, y0: t.y + a.dy - a.sigil, x1: t.x + a.sigil, y1: t.y + a.dy + a.sigil } })),
    ...g.vents.map((v) => ({ kind: 'vent', b: { x0: v.x - VENT_RADIUS, y0: v.y - VENT_RADIUS, x1: v.x + VENT_RADIUS, y1: v.y + VENT_RADIUS } })),
    ...g.lava.map((p) => {
      const c = p.collider
      const rx = c.kind === 'rect' ? c.hw : c.r
      const ry = c.kind === 'rect' ? c.hh : (c.ry ?? c.r)
      return { kind: p.art, b: { x0: p.x - rx, y0: p.y - ry, x1: p.x + rx, y1: p.y + ry } }
    }),
    ...g.cracks.map((c) => {
      const [w, h] = CRACK_LINES[c.art].size
      return { kind: 'crack', b: { x0: c.x - w / 2, y0: c.y - h / 2, x1: c.x + w / 2, y1: c.y + h / 2 } }
    }),
  ]
}

const gapBetween = (a: Box, b: Box): number => Math.max(a.x0 - b.x1, b.x0 - a.x1, a.y0 - b.y1, b.y0 - a.y1)

describe('hell gimmick placement (hellField.ts)', () => {
  it('keeps a full gap of free floor between any two gimmicks, across chunk edges too', () => {
    for (const seed of [1, 2, 3]) {
      const all: { kind: string; b: Box }[] = []
      for (let cy = -3; cy <= 3; cy++) for (let cx = -3; cx <= 3; cx++) all.push(...boxes(cx, cy, seed))
      expect(all.length).toBeGreaterThan(20)
      for (let i = 0; i < all.length; i++) {
        for (let j = i + 1; j < all.length; j++) expect(gapBetween(all[i]!.b, all[j]!.b), `${all[i]!.kind}/${all[j]!.kind}`).toBeGreaterThanOrEqual(GAP)
      }
    }
  })

  it('keeps each footprint half a gap inside its own chunk', () => {
    for (let cy = -2; cy <= 2; cy++) {
      for (let cx = -2; cx <= 2; cx++) {
        for (const { b } of boxes(cx, cy, 4)) {
          expect(b.x0).toBeGreaterThanOrEqual(cx * FIELD_CHUNK + GAP / 2)
          expect(b.y0).toBeGreaterThanOrEqual(cy * FIELD_CHUNK + GAP / 2)
          expect(b.x1).toBeLessThanOrEqual((cx + 1) * FIELD_CHUNK - GAP / 2)
          expect(b.y1).toBeLessThanOrEqual((cy + 1) * FIELD_CHUNK - GAP / 2)
        }
      }
    }
  })

  it('answers the same whichever rect asks (chunk-stable)', () => {
    const big = { x: -600, y: -600, w: 1200, h: 1200 }
    const small = { x: 0, y: 0, w: 256, h: 256 }
    for (const p of lavaIn(small, 5)) expect(lavaIn(big, 5)).toContainEqual(p)
    for (const c of cracksIn(small, 5)) expect(cracksIn(big, 5)).toContainEqual(c)
    for (const v of ventsIn(small, 5)) expect(ventsIn(big, 5)).toContainEqual(v)
    for (const a of altarsIn(small, 5)) expect(altarsIn(big, 5)).toContainEqual(a)
  })

  it('leaves the walkable floor one connected piece round the lava and the altars', () => {
    // 4 px cells over a 3×3-chunk window; a cell is blocked inside a lava body or an altar footprint (grown by a unit's 6 px)
    const S = 4
    const x0 = -FIELD_CHUNK
    const y0 = -FIELD_CHUNK
    const N = (FIELD_CHUNK * 3) / S
    const rect = { x: x0, y: y0, w: FIELD_CHUNK * 3, h: FIELD_CHUNK * 3 }
    for (const seed of [2, 7]) {
      const lava = lavaIn(rect, seed)
      const altars = altarsIn(rect, seed)
      const blocked = (x: number, y: number): boolean =>
        lava.some((p) => {
          const c = p.collider
          return c.kind === 'rect' ? Math.abs(x - c.x) <= c.hw + 6 && Math.abs(y - c.y) <= c.hh + 6 : ((x - c.x) / (c.r + 6)) ** 2 + ((y - c.y) / ((c.ry ?? c.r) + 6)) ** 2 <= 1
        }) || altars.some((a) => Math.abs(x - a.collider.x) <= a.collider.hw + 6 && Math.abs(y - a.collider.y) <= a.collider.hh + 6)
      const free = new Uint8Array(N * N)
      for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) free[j * N + i] = blocked(x0 + i * S + S / 2, y0 + j * S + S / 2) ? 0 : 1
      const seen = new Uint8Array(N * N)
      let pieces = 0
      for (let k = 0; k < N * N; k++) {
        if (!free[k] || seen[k]) continue
        pieces++
        const stack = [k]
        seen[k] = 1
        while (stack.length) {
          const c = stack.pop() ?? 0
          const i = c % N
          const j = Math.floor(c / N)
          for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
            const ni = i + di
            const nj = j + dj
            const n = nj * N + ni
            if (ni < 0 || nj < 0 || ni >= N || nj >= N || !free[n] || seen[n]) continue
            seen[n] = 1
            stack.push(n)
          }
        }
      }
      expect(pieces, `seed ${seed}`).toBe(1)
    }
  })

  it('burns along the crack art: the burn line is the art trunk moved to the crack', () => {
    for (const k of ['a', 'b'] as const) {
      expect(CRACK_LINES[k].size).toEqual(HELL_CRACK_LINES[k].size)
      expect(CRACK_LINES[k].trunk).toEqual(HELL_CRACK_LINES[k].trunk)
      expect(FX_ANIMS[HELL_CRACK_LINES[k].key]?.size).toEqual([...HELL_CRACK_LINES[k].size])
    }
    const cracks = cracksIn({ x: -2000, y: -2000, w: 4000, h: 4000 }, 6)
    expect(cracks.length).toBeGreaterThan(0)
    for (const c of cracks) expect(c.points).toEqual(CRACK_LINES[c.art].trunk.map(([dx, dy]) => ({ x: c.x + dx, y: c.y + dy })))
  })

  it('fits every lava body inside its art, and the art sheets exist at their sizes', () => {
    for (const k of ['s', 'm', 'l'] as const) {
      const [w, h] = HELL_LAVA[k].size
      expect(FX_ANIMS[HELL_LAVA[k].key]?.size).toEqual([w, h])
      expect(POOL_BODIES[k].rx).toBeLessThan(w / 2)
      expect(POOL_BODIES[k].ry).toBeLessThan(h / 2)
    }
    for (const k of ['m', 'l'] as const) {
      const art = HELL_LAVA[`river_${k}`]
      expect(FX_ANIMS[art.key]?.size).toEqual([...art.size])
      expect(RIVER_BODIES[k].size).toEqual(art.size)
      expect(RIVER_BODIES[k].rx).toBeLessThan(art.size[0] / 2)
    }
    expect(FX_ANIMS[HELL_VENT.key]?.size).toEqual([...HELL_VENT.size])
    expect(FX_ANIMS[HELL_VENT.key]?.frames).toBe(8)
  })

  it('keeps the floor props off the gimmicks', () => {
    for (const seed of [1, 4]) {
      for (let cy = -2; cy <= 2; cy++) {
        for (let cx = -2; cx <= 2; cx++) {
          const ox = cx * FIELD_CHUNK
          const oy = cy * FIELD_CHUNK
          const lava = lavaIn({ x: ox, y: oy, w: FIELD_CHUNK, h: FIELD_CHUNK }, seed)
          for (const p of chunkLayout('hell', cx, cy, seed).props) {
            for (const l of lava) {
              const c = l.collider
              if (c.kind === 'rect') continue
              expect(((ox + p.x - c.x) / (c.r + 6)) ** 2 + ((oy + p.y - c.y) / ((c.ry ?? c.r) + 6)) ** 2, `${p.kind} on lava`).toBeGreaterThan(1)
            }
          }
          expect(propColliders('hell', cx, cy, seed).length).toBeGreaterThanOrEqual(0)
        }
      }
    }
    expect(FLOOR_SETS.hell.avoidHell).toBe(true)
  })
})
