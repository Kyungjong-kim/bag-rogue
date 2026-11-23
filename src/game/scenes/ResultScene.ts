import Phaser from 'phaser'
import { BOSS_REACHED } from '../../core/constants'
import { UNLOCKS } from '../../core/data/meta'
import { STAGES } from '../../core/data/stages'
import type { GameSession, RunOutcome, Step } from '../../flow/session'
import { COLORS, TEXT_STYLE, VIEW_H, VIEW_W } from '../view'

/** Minimal end-of-run screen (Plan 4 replaces it with the React result screen). */
export class ResultScene extends Phaser.Scene {
  private outcome!: RunOutcome

  constructor() {
    super('result')
  }

  init(data: { outcome: RunOutcome }): void {
    this.outcome = data.outcome
  }

  create(): void {
    const session = this.registry.get('session') as GameSession
    const goTo = this.registry.get('goTo') as (step: Step) => void
    const { summary, starsGained, unlocked } = this.outcome
    this.cameras.main.setBackgroundColor(COLORS.ink)
    const cx = VIEW_W / 2
    const title = summary.won ? '스테이지 클리어!' : '런 종료'
    this.add.text(cx, 150, title, { ...TEXT_STYLE, fontFamily: 'Galmuri11', fontSize: '16px', color: summary.won ? '#ffcd75' : '#f4f4f4' }).setOrigin(0.5)
    const reached = summary.won ? '보스 처치' : summary.reached >= BOSS_REACHED ? '보스에서 패배' : `웨이브 ${summary.reached}에서 패배`
    const lines = [
      `${STAGES[summary.stageId].name} · ${reached}`,
      `얻은 코인 ${summary.coinsEarned}`,
      `별 +${starsGained} (보유 ${session.meta.getState().stars})`,
      ...unlocked.map((id) => `새로 해금: ${UNLOCKS.find((u) => u.id === id)?.name ?? id}`),
      ...session.notices.splice(0),
    ]
    lines.forEach((line, i) => this.add.text(cx, 200 + i * 20, line, { ...TEXT_STYLE, color: line.startsWith('새로 해금') ? '#ffcd75' : '#94b0c2' }).setOrigin(0.5))
    const y = VIEW_H - 120 // fixed, so the button does not move with the number of lines
    const button = this.add.rectangle(cx, y, 180, 36, COLORS.panel).setStrokeStyle(1, COLORS.white).setInteractive({ useHandCursor: true })
    this.add.text(cx, y, '새 런 시작', TEXT_STYLE).setOrigin(0.5)
    button.on('pointerdown', () => goTo(session.startRun(session.lastChoice)))
  }
}
