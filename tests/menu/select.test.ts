import { describe, expect, it } from 'vitest'
import { createMeta } from '../../src/core/meta'
import { bestLabel, characterOptions, stageOptions, startWeaponOptions } from '../../src/menu/select'

describe('select options', () => {
  it('locks the hunter and the dungeon until the forest is cleared', () => {
    const meta = createMeta()
    expect(characterOptions(meta)).toEqual([
      { id: 'squire', name: '견습 기사', stats: '체력 100 · 이동 100% · 장검', locked: false, lockHint: null },
      { id: 'hunter', name: '사냥꾼', stats: '체력 80 · 이동 110% · 활·깃털', locked: true, lockHint: '숲 클리어' },
    ])
    expect(stageOptions(meta).map((s) => [s.id, s.locked, s.lockHint, s.best, s.cleared])).toEqual([
      ['forest', false, null, null, false],
      ['swamp', true, '숲 클리어 시 열림', null, false],
      ['dungeon', true, '늪지대 클리어', null, false],
    ])
    const open = { ...meta, unlocked: ['hunter' as const], stages: ['forest' as const, 'swamp' as const, 'dungeon' as const], best: { forest: 7, swamp: 0, dungeon: 3 } }
    expect(characterOptions(open).every((c) => !c.locked)).toBe(true)
    expect(stageOptions(open).map((s) => [s.locked, s.best, s.cleared])).toEqual([
      [false, '클리어', true],
      [false, null, false],
      [false, '최고 웨이브 3', false],
    ])
  })

  it('labels best records', () => {
    expect([0, 1, 5, 6, 7].map(bestLabel)).toEqual([null, '최고 웨이브 1', '최고 웨이브 5', '보스 도달', '클리어'])
  })

  it('offers unlocked weapons as an extra start only with the perk', () => {
    expect(startWeaponOptions(createMeta())).toEqual([])
    const ids = startWeaponOptions({ ...createMeta(), perks: ['startWeapon'] }).map((w) => w.id)
    expect(ids).toContain('dagger')
    expect(ids).not.toContain('throwing-axe') // still locked
    expect(ids).not.toContain('whetstone') // accessories are not weapons
  })
})

