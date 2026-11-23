import { describe, expect, it } from 'vitest'
import { ITEMS } from '../../src/core/data/items'
import type { ItemId } from '../../src/core/types'
import { REJECT_MESSAGES, itemLines, itemTitle, shapeLabel } from '../../src/prep/describe'

describe('item descriptions', () => {
  it('titles items with their star', () => {
    expect(itemTitle('longsword')).toBe('장검')
    expect(itemTitle('longsword', 3)).toBe('장검 ★3')
  })

  it('describes weapons with star-scaled damage, cooldown, range and pattern', () => {
    expect(itemLines('longsword', 2)).toEqual(['피해 21.6 · 1초', '사거리 40', '앞쪽 120°를 벰'])
  })

  it('names the lightning orb chain length for its star', () => {
    expect(itemLines('lightning-orb', 1)).toContain('적 2명까지 번개 연쇄')
    expect(itemLines('lightning-orb', 3)).toContain('적 4명까지 번개 연쇄')
  })

  it('describes accessories and the bag piece', () => {
    expect(itemLines('whetstone')).toEqual(['닿은 무기 피해 +20%'])
    expect(itemLines('fire-charm')).toEqual(['닿은 무기 적중 시 화상 3초 (초당 3)'])
    expect(itemLines('whetstone', 2)).toEqual(['닿은 무기 피해 +36%'])
    expect(itemLines('leather-armor', 3)).toEqual(['방어 +9.6'])
    expect(itemLines('fire-charm', 2)).toEqual(['닿은 무기 적중 시 화상 3초 (초당 5.4)'])
    // this run's modifiers: growth damage/attack speed and the accessory boost
    expect(itemLines('longsword', 1, { damagePct: 10, attackSpeedPct: 25, accessoryPct: 0 })[0]).toBe('피해 13.2 · 0.8초')
    expect(itemLines('whetstone', 1, { damagePct: 0, attackSpeedPct: 0, accessoryPct: 20 })).toEqual(['닿은 무기 피해 +24%'])
    expect(itemLines('bag-piece')).toEqual(['가방 칸 2개 추가', '가방 바깥에 맞닿게 놓기'])
    expect(shapeLabel('leather-armor')).toBe('2×2')
  })

  it('has a line for every item and a message for every reject reason', () => {
    for (const id of Object.keys(ITEMS) as ItemId[]) expect(itemLines(id).length).toBeGreaterThan(0)
    for (const text of Object.values(REJECT_MESSAGES)) expect(text.length).toBeGreaterThan(0)
  })
})
