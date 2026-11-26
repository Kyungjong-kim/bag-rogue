import { describe, expect, it } from 'vitest'
import { firesIn } from '../../src/battle/camp'
import { FLOOR_SETS, campMarksIn, chunkLayout } from '../../src/battle/fieldDeco'
import { SPRITES_CAMP } from '../../src/game/art/custom/camp'
import { gridToRgba } from '../../src/game/art/grid'

const size = (key: string): [number, number] => {
  const s = SPRITES_CAMP[key]
  if (!s) throw new Error(`${key} missing`)
  const { width, height } = gridToRgba(s)
  return [width, height]
}
const camp = FLOOR_SETS.camp
const gm = camp.groundMarks

describe('camp floor set', () => {
  it('has every base tile, patch, mark and decal it places, at the layout size', () => {
    camp.base.forEach((_, i) => expect(size(`camp_base_${i}`)).toEqual([16, 16]))
    for (const t of camp.wear?.tiles ?? []) expect(camp.base[t]).toBe(0)
    for (const [kind, { size: wh }] of Object.entries(camp.patches.kinds)) expect(size(`camp_patch_${kind}`), kind).toEqual([...wh])
    for (const [kind, wh] of Object.entries(gm?.trodden ?? {})) expect(size(`camp_patch_${kind}`), kind).toEqual([...wh])
    expect(size(`camp_patch_${gm?.scorch.kind}`)).toEqual([...(gm?.scorch.size ?? [])])
    for (const [kind, wh] of Object.entries(camp.decals)) expect(size(`camp_decal_${kind}`), kind).toEqual([...wh])
    expect(chunkLayout('camp', 1, 2, 7)).toEqual(chunkLayout('camp', 1, 2, 7))
  })

  it('lays a scorch under every campfire and keeps trodden earth a fire gap off every fire', () => {
    let scorches = 0
    let trodden = 0
    for (const seed of [1, 2, 3]) {
      const rect = { x: -1024, y: -1024, w: 2048, h: 2048 }
      const marks = campMarksIn('camp', rect, seed)
      const fires = firesIn({ x: rect.x - 200, y: rect.y - 200, w: rect.w + 400, h: rect.h + 400 }, seed)
      for (const f of firesIn(rect, seed)) expect(marks.some((m) => m.kind === gm?.scorch.kind && m.x === f.x && m.y === f.y), f.key).toBe(true)
      for (const m of marks) {
        if (m.kind === gm?.scorch.kind) {
          scorches++
          continue
        }
        trodden++
        const [w, h] = gm?.trodden[m.kind] ?? [0, 0]
        for (const f of fires) expect(Math.hypot((f.x - m.x) / (w / 2 + (gm?.fireGap ?? 0)), (f.y - m.y) / (h / 2 + (gm?.fireGap ?? 0))), m.kind).toBeGreaterThanOrEqual(1)
      }
      // the same marks whichever rect asks for them
      const part = campMarksIn('camp', { x: 0, y: 0, w: 256, h: 256 }, seed)
      for (const m of part) expect(marks).toContainEqual(m)
    }
    expect(scorches).toBeGreaterThan(0)
    expect(trodden).toBeGreaterThan(0)
  })
})
