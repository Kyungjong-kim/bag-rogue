import { describe, expect, it } from 'vitest'
import { collapseOriginX, structureDamageStage, structureHitPoint } from '../../src/battle/structureFeedback'
import { SPRITES } from '../../src/game/art'
import { STRUCTURE_COLLAPSE, STRUCTURE_DAMAGE_ART, STRUCTURE_HIT } from '../../src/game/art/custom/structureDamage'

const size = (key: string): [number, number] => {
  const rows = SPRITES[key]?.rows ?? []
  return [rows[0]?.length ?? 0, rows.length]
}

describe('structure damage art (camp tent and drum, tombs, candelabrum, altar)', () => {
  it('covers the six structures that had drawn cracks', () => {
    expect(Object.keys(STRUCTURE_DAMAGE_ART).sort()).toEqual(
      ['camp_drum', 'camp_tent', 'dungeon_candelabrum_0', 'dungeon_tomb_coffin_0', 'dungeon_tomb_tombstone_0', 'hell_altar_0'].sort(),
    )
  })

  for (const [base, art] of Object.entries(STRUCTURE_DAMAGE_ART)) {
    describe(base, () => {
      it('has 60 % and 30 % frames for every intact frame, the same size (pivot and collider unchanged)', () => {
        for (const frame of art.frames) {
          for (const suffix of ['_d60', '_d30']) expect(size(`${frame}${suffix}`)).toEqual(size(frame))
        }
      })

      it('has 6 hit frames (0.25 s) and 8 collapse frames', () => {
        expect(STRUCTURE_HIT.frames / STRUCTURE_HIT.fps).toBe(0.25)
        for (let i = 0; i < STRUCTURE_HIT.frames; i++) expect(SPRITES[`${base}_hit_${i}`]).toBeDefined()
        for (let i = 0; i < STRUCTURE_COLLAPSE.frames; i++) expect(SPRITES[`${base}_collapse_${i}`]).toBeDefined()
      })

      it('ends its collapse on the wreck exactly where the game places the wreck (bottom centre on the pivot)', () => {
        const last = SPRITES[`${base}_collapse_${STRUCTURE_COLLAPSE.frames - 1}`]?.rows ?? []
        const wreck = SPRITES[art.broken]?.rows ?? []
        const [w, h] = [last[0]?.length ?? 0, last.length]
        const [bw, bh] = size(art.broken)
        // the sheet is drawn with origin (collapseOriginX, 1) on the pivot; the wreck with origin (0.5, 1) on the same pivot
        const left = -collapseOriginX(w, bw) * w
        const wreckLeft = -bw / 2
        wreck.forEach((row, y) => [...row].forEach((ch, x) => {
          if (ch === '.') return
          const sx = wreckLeft + x - left
          expect(Number.isInteger(sx)).toBe(true)
          expect(last[h - bh + y]?.[sx]).toBe(ch)
        }))
      })
    })
  }
})

describe('structure damage stage and hit spot', () => {
  it('uses the tower stages: 60 % and 30 %', () => {
    expect([100, 60, 59, 30, 29].map((hp) => structureDamageStage(hp, 100))).toEqual([0, 0, 1, 1, 2])
  })

  it('puts the chips on the side the shot came from, at a height that moves hit after hit', () => {
    const art = { x: 100, bottom: 200, w: 30, h: 40 }
    expect(structureHitPoint(art, { x: 0, y: 200 }, 0).x).toBeLessThan(100)
    expect(structureHitPoint(art, { x: 300, y: 200 }, 0).x).toBeGreaterThan(100)
    expect(structureHitPoint(art, { x: 102, y: 400 }, 0).x).toBe(100)
    const ys = [0, 1, 2, 3, 4].map((n) => structureHitPoint(art, { x: 0, y: 0 }, n).y)
    expect(new Set(ys).size).toBe(5)
    for (const y of ys) {
      expect(y).toBeLessThan(art.bottom)
      expect(y).toBeGreaterThan(art.bottom - art.h)
    }
  })
})
