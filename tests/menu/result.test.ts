import { describe, expect, it } from 'vitest'
import { resultView } from '../../src/menu/result'

describe('resultView', () => {
  it('describes a loss and a win', () => {
    expect(resultView({ summary: { stageId: 'forest', won: false, reached: 3, coinsEarned: 41, bestStar: 2, gold: 0 }, starsGained: 3, unlocked: [], stagesUnlocked: [] })).toEqual({
      won: false,
      title: '스테이지 실패',
      reached: '숲 · 웨이브 3에서 패배',
      coins: 41,
      starsGained: 3,
      gold: 0,
      unlocks: [],
    })
    const win = resultView({ summary: { stageId: 'forest', won: true, reached: 7, coinsEarned: 130, bestStar: 3, gold: 0 }, starsGained: 17, unlocked: ['hunter', 'throwing-axe'], stagesUnlocked: ['swamp'] })
    expect(win).toMatchObject({ won: true, title: '스테이지 클리어!', reached: '숲 · 보스 처치', unlocks: ['사냥꾼', '늪지대', '던지는 도끼'] })
    expect(resultView({ summary: { stageId: 'dungeon', won: false, reached: 6, coinsEarned: 80, bestStar: 2, gold: 0 }, starsGained: 6, unlocked: [], stagesUnlocked: [] }).reached).toBe('던전 · 보스에서 패배')
  })
})
