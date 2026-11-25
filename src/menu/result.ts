import { BOSS_REACHED } from '../core/constants'
import { UNLOCKS } from '../core/data/meta'
import { STAGE_INFO } from '../core/data/stages'
import type { RunOutcome } from '../flow/session'

export interface ResultView {
  won: boolean
  title: string
  /** e.g. "숲 · 웨이브 3에서 패배" */
  reached: string
  coins: number
  starsGained: number
  gold: number
  /** Newly opened stages first, then characters and items. */
  unlocks: string[]
}

export function resultView(outcome: RunOutcome): ResultView {
  const { summary, starsGained, unlocked, stagesUnlocked } = outcome
  const reached = summary.won ? '보스 처치' : summary.reached >= BOSS_REACHED ? '보스에서 패배' : `웨이브 ${summary.reached}에서 패배`
  return {
    won: summary.won,
    title: summary.won ? '스테이지 클리어!' : '스테이지 실패',
    reached: `${STAGE_INFO[summary.stageId].name} · ${reached}`,
    coins: summary.coinsEarned,
    starsGained,
    gold: summary.gold,
    unlocks: [...stagesUnlocked.map((id) => STAGE_INFO[id].name), ...unlocked.map((id) => UNLOCKS.find((u) => u.id === id)?.name ?? id)],
  }
}
