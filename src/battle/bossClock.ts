import { BOSS_TIME_LIMIT } from '../core/constants'
import { BOSS_INTRO_SECONDS } from './constants'

/** Seconds of warning left before the boss appears (0 once it is in). */
export const bossIntroLeft = (elapsed: number): number => Math.max(0, BOSS_INTRO_SECONDS - elapsed)

/** Boss time limit left; the clock only runs once the boss has appeared. */
export const bossTimeLeft = (elapsed: number): number => Math.max(0, BOSS_TIME_LIMIT - Math.max(0, elapsed - BOSS_INTRO_SECONDS))
