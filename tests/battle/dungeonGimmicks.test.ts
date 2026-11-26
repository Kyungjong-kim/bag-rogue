import { describe, expect, it } from 'vitest'
import { GLYPH_BREATHE, GLYPH_CYCLE, GLYPH_PIECES, glyphCycleStart, glyphPulse } from '../../src/battle/dungeonGimmicks'

describe('glyph pulse', () => {
  const seed = 1234
  const at = (k: number, x: number): number[] => glyphPulse(glyphCycleStart(k, seed) + x, seed)

  const lit = GLYPH_BREATHE.at + GLYPH_BREATHE.rise + GLYPH_BREATHE.fall
  const len = (k: number, s = seed): number => glyphCycleStart(k + 1, s) - glyphCycleStart(k, s)

  it('is dark just before a cycle starts and at its start when the last one has died out', () => {
    const ks = Array.from({ length: 40 }, (_, k) => k + 1).filter((k) => len(k - 1) > lit + 0.02)
    expect(ks.length).toBeGreaterThan(3)
    for (const k of ks) {
      expect(at(k, -0.01)).toEqual(Array(GLYPH_PIECES).fill(0))
      expect(at(k, 0)).toEqual(Array(GLYPH_PIECES).fill(0))
    }
  })

  it('carries the last breath on smoothly into a short cycle', () => {
    const short = Array.from({ length: 200 }, (_, k) => k).find((k) => len(k) < lit - 0.1)
    expect(short).toBeDefined()
    const k = short! + 1
    // the previous breath is still fading as this cycle starts
    expect(Math.min(...at(k, 0))).toBeGreaterThan(0)
    let prev = at(k, -0.3)
    for (let x = -0.3; x < 0.5; x += 0.001) {
      const now = at(k, x)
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
    expect(glyphPulse(17.3, seed)).toEqual(glyphPulse(17.3, seed))
    expect(glyphCycleStart(2, seed)).not.toBeCloseTo(glyphCycleStart(2, 99))
  })

  it('keeps every cycle between 3.5 and 4.5 s long', () => {
    for (const s of [0, 7, seed, 0xdeadbeef]) {
      for (let k = 0; k < 200; k++) {
        const len = glyphCycleStart(k + 1, s) - glyphCycleStart(k, s)
        expect(len).toBeGreaterThanOrEqual(GLYPH_CYCLE.min)
        expect(len).toBeLessThanOrEqual(GLYPH_CYCLE.max)
      }
    }
  })
})
