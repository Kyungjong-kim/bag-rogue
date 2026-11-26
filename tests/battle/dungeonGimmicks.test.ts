import { describe, expect, it } from 'vitest'
import { candlesIn } from '../../src/battle/dungeon'
import { GLYPH_BREATHE, GLYPH_CYCLE, GLYPH_PERIOD, GLYPH_PIECES, glyphClock, glyphCycleStart, glyphPulse, type GlyphClock } from '../../src/battle/dungeonGimmicks'

describe('glyph pulse', () => {
  const clock = glyphClock(1234, '3,-2')
  const long: GlyphClock = { seed: 1234, period: GLYPH_PERIOD.max }
  const short: GlyphClock = { seed: 1234, period: GLYPH_PERIOD.min }
  const at = (k: number, x: number, c = clock): number[] => glyphPulse(glyphCycleStart(k, c) + x, c)

  const lit = GLYPH_BREATHE.at + GLYPH_BREATHE.rise + GLYPH_BREATHE.fall
  const len = (k: number, c: GlyphClock): number => glyphCycleStart(k + 1, c) - glyphCycleStart(k, c)

  it('is dark just before a cycle starts and at its start when the last one has died out', () => {
    const ks = Array.from({ length: 40 }, (_, k) => k + 1).filter((k) => len(k - 1, long) > lit + 0.02)
    expect(ks.length).toBeGreaterThan(3)
    for (const k of ks) {
      expect(at(k, -0.01, long)).toEqual(Array(GLYPH_PIECES).fill(0))
      expect(at(k, 0, long)).toEqual(Array(GLYPH_PIECES).fill(0))
    }
  })

  it('carries the last breath on smoothly into a short cycle', () => {
    const found = Array.from({ length: 200 }, (_, k) => k).find((k) => len(k, short) < lit - 0.1)
    expect(found).toBeDefined()
    const k = found! + 1
    // the previous breath is still fading as this cycle starts
    expect(Math.min(...at(k, 0, short))).toBeGreaterThan(0)
    let prev = at(k, -0.3, short)
    for (let x = -0.3; x < 0.5; x += 0.001) {
      const now = at(k, x, short)
      for (let i = 0; i < GLYPH_PIECES; i++) expect(Math.abs(now[i] - prev[i])).toBeLessThan(0.01)
      prev = now
    }
  })

  it('runs the light round from piece 0 to piece 11', () => {
    const peak = (i: number): number => {
      let best = 0
      let when = 0
      for (let x = 0; x < 1.5; x += 0.01) {
        const a = at(3, x)[i]
        if (a > best) [best, when] = [a, x]
      }
      return when
    }
    expect(peak(0)).toBeLessThan(peak(11))
    expect(at(3, 0.4)[0]).toBeCloseTo(1)
  })

  it('breathes the whole ring to half after the sweep', () => {
    const pieces = at(4, GLYPH_BREATHE.at + GLYPH_BREATHE.rise)
    expect(Math.min(...pieces)).toBeCloseTo(GLYPH_BREATHE.peak)
  })

  it('is deterministic per seed and offset between rings', () => {
    expect(glyphClock(1234, '3,-2')).toEqual(clock)
    expect(glyphPulse(17.3, clock)).toEqual(glyphPulse(17.3, glyphClock(1234, '3,-2')))
    expect(glyphCycleStart(2, clock)).not.toBeCloseTo(glyphCycleStart(2, glyphClock(1234, '4,-2')))
  })

  it('keeps every cycle between 3.5 and 4.5 s long', () => {
    for (const c of [clock, long, short, glyphClock(7, '0,0'), glyphClock(0xdeadbeef, '-5,9')]) {
      expect(c.period).toBeGreaterThanOrEqual(GLYPH_PERIOD.min)
      expect(c.period).toBeLessThanOrEqual(GLYPH_PERIOD.max)
      for (let k = 0; k < 200; k++) {
        expect(len(k, c)).toBeGreaterThanOrEqual(GLYPH_CYCLE.min)
        expect(len(k, c)).toBeLessThanOrEqual(GLYPH_CYCLE.max)
      }
    }
  })

  it('lets neighbouring rings drift apart instead of pulsing together all round (QA 18)', () => {
    // rings within 400 px (one screen) round the start, seeds 1-5, 120 s (30 cycles): a pair is in step when at least
    // half of one ring's cycles start within 0.5 s of one of the other's
    let pairs = 0
    let inStep = 0
    for (let seed = 1; seed <= 5; seed++) {
      const rings = candlesIn({ x: -1200, y: -1200, w: 2400, h: 2400 }, seed)
      const starts = rings.map((r) => {
        const c = glyphClock(seed, r.key)
        return Array.from({ length: 40 }, (_, k) => glyphCycleStart(k, c)).filter((t) => t >= 0 && t <= 120)
      })
      for (let a = 0; a < rings.length; a++) {
        for (let b = a + 1; b < rings.length; b++) {
          if (Math.hypot(rings[a].x - rings[b].x, rings[a].y - rings[b].y) > 400) continue
          pairs++
          const together = starts[a].filter((t) => starts[b].some((u) => Math.abs(u - t) <= 0.5)).length
          if (together >= starts[a].length / 2) inStep++
        }
      }
    }
    expect(pairs).toBeGreaterThan(100)
    expect(inStep / pairs).toBeLessThan(0.05)
  })
})
