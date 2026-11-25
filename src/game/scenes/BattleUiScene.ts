import Phaser from 'phaser'
import { createHpGhost, holdHpGhost, isLowHp, stepHpGhost, type HpGhost } from '../../battle/hud'
import type { BattleResult } from '../../battle/result'
import type { GameSession } from '../../flow/session'
import { COLORS, TEXT_STYLE, VIEW_W, VIEW_H } from '../view'
import type { BattleScene } from './BattleScene'

const STICK_RADIUS = 36

/** HUD, virtual joystick and pause menu, drawn at 1x on top of the zoomed battle camera. */
export class BattleUiScene extends Phaser.Scene {
  private battle!: BattleScene
  private hpBar!: Phaser.GameObjects.Graphics
  private bossBar!: Phaser.GameObjects.Graphics
  private label!: Phaser.GameObjects.Text
  private coins!: Phaser.GameObjects.Text
  private stick!: Phaser.GameObjects.Graphics
  private stickOrigin: { x: number; y: number; id: number } | null = null
  private menu: Phaser.GameObjects.Container | null = null
  private hpGhost: HpGhost = createHpGhost(0)
  private hitEdge!: Phaser.GameObjects.Graphics
  private bossWarning!: Phaser.GameObjects.Text

  constructor() {
    super('battle-ui')
  }

  init(data: { battle: BattleScene }): void {
    this.battle = data.battle
    this.stickOrigin = null
    this.menu = null
    this.hpGhost = createHpGhost(data.battle.hudState().hp)
  }

  create(): void {
    this.add.rectangle(0, 0, VIEW_W, 28, COLORS.ink, 0.8).setOrigin(0)
    this.hpBar = this.add.graphics()
    this.bossBar = this.add.graphics()
    this.label = this.add.text(VIEW_W / 2, 8, '', TEXT_STYLE).setOrigin(0.5, 0)
    this.add.image(250, 14, 'coin_anim_f0').setScale(2)
    this.coins = this.add.text(260, 8, '0', TEXT_STYLE)
    const pause = this.add.text(VIEW_W - 10, 6, 'II', { ...TEXT_STYLE, fontSize: '12px' }).setOrigin(1, 0).setPadding(6, 2, 6, 2)
    pause.setInteractive({ useHandCursor: true }).on('pointerdown', () => this.openMenu())
    this.stick = this.add.graphics().setDepth(10)
    this.bossWarning = this.add
      .text(VIEW_W / 2, VIEW_H * 0.32, '보스 출현!', {
        ...TEXT_STYLE,
        fontFamily: 'Galmuri11',
        fontStyle: 'bold',
        fontSize: '28px',
        color: '#ff4d4d',
        stroke: '#1a1c2c',
        strokeThickness: 6,
        shadow: { offsetX: 0, offsetY: 3, color: '#1a1c2c', fill: true },
      })
      .setOrigin(0.5)
      .setDepth(20)
      .setVisible(false)
    // Red screen edge, flashed on every player hit (drawn once, faded by alpha).
    this.hitEdge = this.add.graphics().setDepth(5).setAlpha(0)
    for (let i = 0; i < 4; i++) this.hitEdge.lineStyle(6, 0xe43b44, 0.55 - i * 0.12).strokeRect(3 + i * 6, 3 + i * 6, VIEW_W - 6 - i * 12, VIEW_H - 6 - i * 12)
    // Flow mode only (the dev harness has no session): load notices have nowhere else to show on a fresh run.
    const session = this.registry.get('session') as GameSession | undefined
    session?.notices.splice(0).forEach((notice, i) => this.toast(notice, i))

    this.input.on('pointerdown', (p: Phaser.Input.Pointer, over: Phaser.GameObjects.GameObject[]) => {
      if (over.length > 0 || this.menu || this.stickOrigin) return
      this.stickOrigin = { x: p.x, y: p.y, id: p.id }
    })
    this.input.on('pointermove', (p: Phaser.Input.Pointer) => {
      const o = this.stickOrigin
      if (!o || p.id !== o.id) return
      const dx = p.x - o.x
      const dy = p.y - o.y
      const len = Math.hypot(dx, dy)
      const k = len > STICK_RADIUS ? STICK_RADIUS / len : 1
      this.battle.move = { x: (dx * k) / STICK_RADIUS, y: (dy * k) / STICK_RADIUS }
    })
    const release = (p: Phaser.Input.Pointer) => {
      if (this.stickOrigin?.id !== p.id) return
      this.stickOrigin = null
      this.battle.move = { x: 0, y: 0 }
    }
    this.input.on('pointerup', release)
    this.input.on('pointerupoutside', release)
    this.input.keyboard?.on('keydown-ESC', () => (this.menu ? this.closeMenu() : this.openMenu()))

    const onPausedChanged = (paused: boolean) => {
      if (paused && !this.menu) this.openMenu()
    }
    const onFinishing = (result: BattleResult, info: { timedOut: boolean }) => this.banner(result, info.timedOut)
    const onPlayerHit = () => {
      this.hpGhost = holdHpGhost(this.hpGhost)
      this.tweens.killTweensOf(this.hitEdge)
      this.hitEdge.setAlpha(1)
      this.tweens.add({ targets: this.hitEdge, alpha: 0, duration: 350 })
    }
    // A war drum is about to beat with the player in its ring: the same red edge, pulsing softly twice.
    const onDrumWarning = () => {
      this.tweens.killTweensOf(this.hitEdge)
      this.hitEdge.setAlpha(0)
      this.tweens.add({ targets: this.hitEdge, alpha: 0.6, duration: 200, yoyo: true, repeat: 1 })
    }
    this.battle.events.on('player-hit', onPlayerHit)
    this.battle.events.on('drum-warning', onDrumWarning)
    this.battle.events.on('paused-changed', onPausedChanged)
    this.battle.events.once('battle-finishing', onFinishing)
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.battle.events.off('paused-changed', onPausedChanged)
      this.battle.events.off('battle-finishing', onFinishing)
      this.battle.events.off('player-hit', onPlayerHit)
      this.battle.events.off('drum-warning', onDrumWarning)
    })
  }

  update(time: number, deltaMs: number): void {
    const s = this.battle.hudState()
    this.hpGhost = stepHpGhost(this.hpGhost, s.hp, s.maxHp, deltaMs / 1000)
    const width = (hp: number) => Math.round((100 * hp) / s.maxHp)
    this.hpBar
      .clear()
      .fillStyle(COLORS.hpBack)
      .fillRect(8, 9, 100, 10)
      .fillStyle(COLORS.white)
      .fillRect(8, 9, width(this.hpGhost.value), 10)
      .fillStyle(COLORS.hp)
      .fillRect(8, 9, width(s.hp), 10)
    this.hpBar.setAlpha(isLowHp(s.hp, s.maxHp) && Math.floor(time / 180) % 2 === 0 ? 0.45 : 1)
    this.bossWarning.setVisible(s.bossIntro > 0 && Math.floor(time / 220) % 2 === 0)
    const sec = Math.ceil(s.timeLeft ?? 0)
    this.label.setText(s.timeLeft === null ? s.label : `${s.label}  ${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')}`)
    this.coins.setText(String(s.coins))
    this.bossBar.clear()
    if (s.bossHp !== null) this.bossBar.fillStyle(COLORS.hpBack).fillRect(40, 32, VIEW_W - 80, 6).fillStyle(COLORS.boss).fillRect(40, 32, Math.round((VIEW_W - 80) * s.bossHp), 6)
    this.stick.clear()
    const o = this.stickOrigin
    if (o) {
      this.stick.lineStyle(2, COLORS.white, 0.5).strokeCircle(o.x, o.y, STICK_RADIUS)
      this.stick.fillStyle(COLORS.white, 0.6).fillCircle(o.x + this.battle.move.x * STICK_RADIUS, o.y + this.battle.move.y * STICK_RADIUS, 12)
    }
  }

  private button(container: Phaser.GameObjects.Container, y: number, text: string, onClick: () => void): void {
    const bg = this.add.rectangle(VIEW_W / 2, y, 160, 30, COLORS.ink).setStrokeStyle(1, COLORS.white).setInteractive({ useHandCursor: true })
    bg.on('pointerdown', onClick)
    container.add([bg, this.add.text(VIEW_W / 2, y, text, TEXT_STYLE).setOrigin(0.5)])
  }

  private openMenu(): void {
    if (this.menu || this.battle.isOver()) return
    this.stickOrigin = null
    this.battle.move = { x: 0, y: 0 }
    this.battle.setPaused(true)
    const c = this.add.container(0, 0).setDepth(100)
    c.add(this.add.rectangle(0, 0, VIEW_W, VIEW_H, COLORS.ink, 0.75).setOrigin(0).setInteractive())
    c.add(this.add.rectangle(VIEW_W / 2, VIEW_H / 2, 240, 220, COLORS.panel).setStrokeStyle(1, COLORS.white))
    c.add(this.add.text(VIEW_W / 2, VIEW_H / 2 - 90, '일시정지', { ...TEXT_STYLE, fontFamily: 'Galmuri11', fontSize: '12px' }).setOrigin(0.5))
    c.add(this.add.text(VIEW_W / 2, VIEW_H / 2 - 55, '이동: 화면을 누르고 끌기 · WASD\n공격: 가방 속 무기가 자동으로', { ...TEXT_STYLE, color: '#94b0c2', align: 'center' }).setOrigin(0.5))
    this.button(c, VIEW_H / 2, '재개', () => this.closeMenu())
    this.button(c, VIEW_H / 2 + 40, '스테이지 포기', () => this.confirmQuit(c))
    this.menu = c
  }

  private confirmQuit(c: Phaser.GameObjects.Container): void {
    c.destroy()
    const q = this.add.container(0, 0).setDepth(100)
    q.add(this.add.rectangle(0, 0, VIEW_W, VIEW_H, COLORS.ink, 0.75).setOrigin(0).setInteractive())
    q.add(this.add.rectangle(VIEW_W / 2, VIEW_H / 2, 260, 150, COLORS.panel).setStrokeStyle(1, COLORS.white))
    q.add(this.add.text(VIEW_W / 2, VIEW_H / 2 - 45, '스테이지를 포기할까요?\n이 라운드에서 패배로 끝나요', { ...TEXT_STYLE, align: 'center' }).setOrigin(0.5))
    this.button(q, VIEW_H / 2 + 5, '포기', () => {
      q.destroy()
      this.menu = null
      this.battle.abandon()
    })
    this.button(q, VIEW_H / 2 + 45, '취소', () => {
      q.destroy()
      this.menu = null
      this.openMenu()
    })
    this.menu = q
  }

  private closeMenu(): void {
    this.menu?.destroy()
    this.menu = null
    this.battle.setPaused(false)
  }

  private toast(message: string, index: number): void {
    const label = this.add
      .text(VIEW_W / 2, 48 + index * 18, message, { ...TEXT_STYLE, backgroundColor: '#1a1c2c', padding: { x: 6, y: 2 } })
      .setOrigin(0.5, 0)
      .setDepth(150)
    this.tweens.add({ targets: label, alpha: 0, delay: 2500, duration: 400, onComplete: () => label.destroy() })
  }

  private banner(result: BattleResult, timedOut: boolean): void {
    const text = timedOut ? '시간 초과…' : result.kind === 'cleared' ? '라운드 클리어!' : result.kind === 'died' ? '쓰러졌다…' : '스테이지 포기'
    this.add
      .text(VIEW_W / 2, VIEW_H / 2, text, { ...TEXT_STYLE, fontFamily: 'Galmuri11', fontSize: '16px', backgroundColor: '#1a1c2c', padding: { x: 10, y: 6 } })
      .setOrigin(0.5)
      .setDepth(200)
  }
}
