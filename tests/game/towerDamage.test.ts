import { describe, expect, it } from 'vitest'
import { TOWER_DRUM, towerHitPoint } from '../../src/battle/fortress'
import { STRUCTURE_DAMAGE_AT, structureDamageStage } from '../../src/battle/structureFeedback'
import { FORTRESS_TOWER, SPRITES_FORTRESS } from '../../src/game/art/custom/fortress'
import { SPRITES_TOWER_DAMAGE, TOWER_COLLAPSE, TOWER_HIT } from '../../src/game/art/custom/towerDamage'

describe('tower damage stage', () => {
  it('swaps to the 60 % frame below 60 % HP and the 30 % frame below 30 %', () => {
    expect(STRUCTURE_DAMAGE_AT).toEqual([0.6, 0.3])
    expect([100, 61, 60, 59, 31, 30, 29, 1, 0].map((hp) => structureDamageStage(hp, 100))).toEqual([0, 0, 0, 1, 1, 1, 2, 2, 2])
    expect(structureDamageStage(5, 0)).toBe(0)
  })
})

describe('tower damage art', () => {
  it('keeps the intact tower size for the damage frames (same pivot and collider)', () => {
    const [w, h] = FORTRESS_TOWER.intact.size
    for (const key of ['fortress_tower_d60', 'fortress_tower_d30']) {
      const rows = SPRITES_TOWER_DAMAGE[key]?.rows ?? []
      expect(rows).toHaveLength(h)
      expect(rows[0]).toHaveLength(w)
    }
  })

  it('has 6 hit frames (0.25 s) and 9 collapse frames (0.5 s)', () => {
    expect(TOWER_HIT.frames / TOWER_HIT.fps).toBe(0.25)
    expect(TOWER_COLLAPSE.frames / TOWER_COLLAPSE.fps).toBe(0.5)
    for (let i = 0; i < TOWER_HIT.frames; i++) expect(SPRITES_TOWER_DAMAGE[`fortress_tower_hit_${i}`]).toBeDefined()
    for (let i = 0; i < TOWER_COLLAPSE.frames; i++) expect(SPRITES_TOWER_DAMAGE[`fortress_tower_collapse_${i}`]).toBeDefined()
  })

  it('ends the collapse on the broken tower exactly where the game then places it (bottom centre on the pivot)', () => {
    const last = SPRITES_TOWER_DAMAGE[`fortress_tower_collapse_${TOWER_COLLAPSE.frames - 1}`]?.rows ?? []
    const broken = SPRITES_FORTRESS[FORTRESS_TOWER.broken.key]?.rows ?? []
    const [W, H] = TOWER_COLLAPSE.size
    const [bw, bh] = FORTRESS_TOWER.broken.size
    // pivot = bottom centre in both: the broken art sits centred on the collapse box's pivot column, on its bottom row
    expect(TOWER_COLLAPSE.pivot).toEqual([W / 2, H])
    const bx = TOWER_COLLAPSE.pivot[0] - bw / 2
    broken.forEach((row, y) => [...row].forEach((ch, x) => {
      if (ch !== '.') expect(last[H - bh + y]?.[bx + x]).toBe(ch)
    }))
  })
})

describe('tower hit spot', () => {
  const pivot = { x: 100, y: 200 }
  const [, h] = FORTRESS_TOWER.intact.size

  it('lands on the drum, on the side facing the shot, at a height that moves hit after hit', () => {
    const left = towerHitPoint(pivot, { x: 0, y: 200 }, 0)
    const right = towerHitPoint(pivot, { x: 200, y: 200 }, 0)
    const below = towerHitPoint(pivot, { x: 102, y: 300 }, 0)
    expect(left.x).toBeLessThan(pivot.x)
    expect(right.x).toBeGreaterThan(pivot.x)
    expect(below.x).toBe(pivot.x)
    const ys = [0, 1, 2, 3, 4].map((n) => towerHitPoint(pivot, { x: 0, y: 0 }, n).y)
    expect(new Set(ys).size).toBe(5)
    for (const y of ys) {
      expect(y).toBeGreaterThanOrEqual(pivot.y - h + TOWER_DRUM.top)
      expect(y).toBeLessThanOrEqual(pivot.y - h + TOWER_DRUM.base)
    }
  })
})
