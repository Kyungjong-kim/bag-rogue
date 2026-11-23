import { describe, expect, it } from 'vitest'
import { bossIntroLeft, bossTimeLeft } from '../../src/battle/bossClock'
import { BOSS_INTRO_SECONDS } from '../../src/battle/constants'
import { BOSS_TIME_LIMIT } from '../../src/core/constants'

describe('boss clock', () => {
  it('counts the warning down, then the full limit from the boss entrance', () => {
    expect(bossIntroLeft(0)).toBe(BOSS_INTRO_SECONDS)
    expect(bossIntroLeft(BOSS_INTRO_SECONDS + 1)).toBe(0)
    expect(bossTimeLeft(0)).toBe(BOSS_TIME_LIMIT)
    expect(bossTimeLeft(BOSS_INTRO_SECONDS)).toBe(BOSS_TIME_LIMIT)
    expect(bossTimeLeft(BOSS_INTRO_SECONDS + 10)).toBe(BOSS_TIME_LIMIT - 10)
    expect(bossTimeLeft(BOSS_INTRO_SECONDS + BOSS_TIME_LIMIT + 5)).toBe(0)
  })
})
