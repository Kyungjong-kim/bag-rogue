import Phaser from 'phaser'
import { greedyStrategy } from '../../core/balance'
import { footprint, isInBag, itemCells, rotatedSize, shapeCells } from '../../core/bag/grid'
import { BOARD_H, BOARD_W, WAVE_COUNT } from '../../core/constants'
import { ITEMS, isBagPiece } from '../../core/data/items'
import { priceOf, rerollCost, sellRefund } from '../../core/shop'
import type { ItemId, OwnedItem, PlacedItem, Rotation, RunEvent, RunState } from '../../core/types'
import type { GameSession, PrepCommand, Step } from '../../flow/session'
import { REJECT_MESSAGES, itemLines, itemTitle, shapeLabel } from '../../prep/describe'
import { BOARD, CELL, GIVE_UP, GIVE_UP_HIT, NEXT, QUIT_CANCEL, QUIT_CONFIRM, QUIT_PANEL, REROLL, ROTATE, SELL, STAGING_Y, SUMMARY_Y, anchorCell, boardCellAt, cardRect, cellOrigin, contains, stagingRect, stagingSlotAt, type Rect } from '../../prep/layout'
import { ACCESSORY_HINT, FIRST_PREP_HINT, firstAccessoryBought, showFirstPrepHint } from '../../prep/hints'
import { canSwap, findOwned, previewDrop } from '../../prep/preview'
import { attachedPieceAt, nextRotation, pieceBlocked, rotateInBag, rotatePiece } from '../../prep/rotate'
import { loadoutSummary, summaryChanges, type LoadoutSummary } from '../../prep/summary'
import { itemTexture, itemTint } from '../assets'
import { COLORS, TEXT_STYLE, VIEW_W } from '../view'

const LONG_PRESS_MS = 450
const DRAG_THRESHOLD = 6
const HOVER_MS = 300
/** Spec §4.6: one art pixel is 3 screen pixels for every block shape. */
const ART_SCALE = 3
/** Cell size (px) of a bag piece drawn in a shop card or staging slot. */
const PIECE_ICON_CELL = 18
/** Rim of a bag piece that can still be moved: the light 0x72 bone colour (QA result 15: brown read too weak). */
const MOVABLE_RIM = 0xd3bfa9
const KIND_COLORS = {
  weapon: { fill: 0x405c8c, line: 0x96b4e6 },
  accessory: { fill: 0x786028, line: 0xf0c86e },
  bagPiece: { fill: 0x5d3a1a, line: 0xa0682f },
} as const
const MUTED = '#94b0c2'
const GOLD = '#ffcd75'

type HoverTarget = { kind: 'offer'; slot: number } | { kind: 'owned'; uid: string }

interface Press {
  uid: string
  /** `piece`: a bag piece attached in this prep, still movable. */
  from: 'staging' | 'bag' | 'piece'
  rot: Rotation
  /** Pointer offset from the item's top-left, in board pixels. */
  grabX: number
  grabY: number
  startX: number
  startY: number
  pointer: Phaser.Input.Pointer
  dragging: boolean
  ghost: Phaser.GameObjects.Container | null
  timer: Phaser.Time.TimerEvent | null
}

/** Shop, staging and the block-puzzle bag between rounds. All rules go through GameSession/core. */
/** Highlight for a drop that trades places with a same-shaped item. */
const SWAP_COLOR = 0x41a6f6

/** Same item, same star below 3, not a bag piece: the core `combine` rule, for previews. */
function canCombine(run: RunState | null, uid: string, targetUid: string): boolean {
  const a = run && findOwned(run, uid)
  const b = run && findOwned(run, targetUid)
  return !!a && !!b && a.uid !== b.uid && a.itemId === b.itemId && a.star === b.star && b.star < 3 && !isBagPiece(a.itemId)
}

export class PrepScene extends Phaser.Scene {
  private session!: GameSession
  private goTo!: (step: Step) => void
  private layer!: Phaser.GameObjects.Container
  private overlay!: Phaser.GameObjects.Graphics
  private overlayText!: Phaser.GameObjects.Text
  private press: Press | null = null
  private selected: string | null = null
  /** Rim of the movable bag pieces, pulsing (its tween is dropped with each render). */
  private rimPulse: Phaser.GameObjects.Graphics | null = null
  /** Rotation chosen for staged items (core keeps rotation only for placed ones); used when they are dragged. */
  private stagingRot = new Map<string, Rotation>()
  private tooltip: Phaser.GameObjects.Container | null = null
  private toasts = 0
  private hoverKey: string | null = null
  private hoverTimer: Phaser.Time.TimerEvent | null = null
  private hint: Phaser.GameObjects.Container | null = null
  private hintTween: Phaser.Tweens.Tween | null = null
  private hintSlot = -1
  private quitPanel: Phaser.GameObjects.Container | null = null

  constructor() {
    super('prep')
  }

  create(): void {
    this.session = this.registry.get('session') as GameSession
    this.goTo = this.registry.get('goTo') as (step: Step) => void
    this.press = null
    this.selected = null
    this.stagingRot = new Map()
    this.tooltip = null
    this.toasts = 0
    this.hoverKey = null
    this.hoverTimer = null
    this.hint = null
    this.hintTween = null
    this.hintSlot = -1
    this.quitPanel = null
    this.cameras.main.setBackgroundColor(COLORS.ink)
    this.layer = this.add.container(0, 0)
    this.overlay = this.add.graphics().setDepth(50)
    this.overlayText = this.add.text(0, 0, '', { ...TEXT_STYLE, fontFamily: 'Galmuri11', fontSize: '14px', color: GOLD }).setOrigin(0.5).setDepth(52)
    this.input.on('pointerdown', (p: Phaser.Input.Pointer) => this.onDown(p))
    this.input.on('pointermove', (p: Phaser.Input.Pointer) => this.onMove(p))
    this.input.on('pointerup', (p: Phaser.Input.Pointer) => this.onUp(p))
    // A release outside the canvas only fires this one; without it the press would never end.
    this.input.on('pointerupoutside', (p: Phaser.Input.Pointer) => this.onUp(p))
    this.input.on('gameout', () => this.clearHover())
    this.input.keyboard?.on('keydown-R', () => this.rotate())
    this.render()
    for (const notice of this.session.notices.splice(0)) this.toast(notice)
    if (this.registry.get('autopilot') === true) {
      this.toast('봇이 정비하는 중…')
      this.time.delayedCall(1500, () => this.goTo(this.session.autoPrep(greedyStrategy())))
    }
  }

  private get run(): RunState | null {
    return this.session.run
  }

  // --- rendering --------------------------------------------------------------

  private render(): void {
    const run = this.run
    if (this.rimPulse) this.tweens.killTweensOf(this.rimPulse)
    this.rimPulse = null
    this.layer.removeAll(true)
    if (!run || run.phase.type !== 'prep') return
    const index = run.phase.index
    const add = <T extends Phaser.GameObjects.GameObject>(o: T): T => {
      this.layer.add(o)
      return o
    }
    const text = (x: number, y: number, value: string, style: Phaser.Types.GameObjects.Text.TextStyle = TEXT_STYLE) => add(this.add.text(x, y, value, style))

    add(this.add.rectangle(0, 0, VIEW_W, 28, COLORS.panel).setOrigin(0))
    text(8, 8, index < WAVE_COUNT ? `정비 ${index}/${WAVE_COUNT}` : `정비 ${index}/${WAVE_COUNT} · 다음은 보스`)
    add(this.add.rectangle(GIVE_UP.x, GIVE_UP.y, GIVE_UP.w, GIVE_UP.h, 0x1a1c2c).setOrigin(0).setStrokeStyle(1, 0x3b4252))
    text(GIVE_UP.x + GIVE_UP.w / 2, GIVE_UP.y + GIVE_UP.h / 2, '스테이지 포기', { ...TEXT_STYLE, fontSize: '9px', color: MUTED }).setOrigin(0.5)
    add(this.add.image(VIEW_W - 60, 14, 'coin_anim_f0').setScale(2))
    text(VIEW_W - 48, 8, String(run.coins), { ...TEXT_STYLE, color: GOLD })

    run.shop.offers.forEach((itemId, slot) => this.renderCard(run, slot, itemId, add, text))

    const cost = rerollCost(run)
    this.button(REROLL, cost === 0 ? '무료 새로고침' : `새로고침 ${cost}`, run.coins >= cost, add, text)
    add(this.add.rectangle(SELL.x, SELL.y, SELL.w, SELL.h, 0x3b1b24).setOrigin(0).setStrokeStyle(1, 0xb13e53))
    text(SELL.x + SELL.w / 2, SELL.y + SELL.h / 2, '여기로 끌어 판매', { ...TEXT_STYLE, color: '#ef7d57' }).setOrigin(0.5)

    text(8, STAGING_Y + 16, '대기칸', { ...TEXT_STYLE, color: MUTED })
    for (let i = 0; i < run.staging.length; i++) {
      const r = stagingRect(i)
      const item = run.staging[i]
      const isSelected = item !== null && item !== undefined && item.uid === this.selected
      add(this.add.rectangle(r.x, r.y, r.w, r.h, 0x1b2148).setOrigin(0).setStrokeStyle(isSelected ? 2 : 1, isSelected ? 0xffcd75 : 0x3b4252))
      if (item && !(this.press?.dragging && item.uid === this.press.uid)) {
        add(this.itemArt(item.itemId, this.stagingRot.get(item.uid) ?? 0, r, ART_SCALE))
        if (item.star > 1) text(r.x + r.w - 2, r.y + 2, `★${item.star}`, { ...TEXT_STYLE, color: GOLD }).setOrigin(1, 0)
      }
    }

    const open = new Set(run.bag.cells)
    // a piece being dragged is drawn as lifted off the board
    const lifted = this.press?.dragging && this.press.from === 'piece' ? run.pieces.find((p) => p.uid === this.press?.uid) : undefined
    if (lifted) for (const c of footprint(lifted.itemId, lifted.x, lifted.y, lifted.rot)) open.delete(`${c.x},${c.y}`)
    for (let y = 0; y < BOARD_H; y++) {
      for (let x = 0; x < BOARD_W; x++) {
        const o = cellOrigin({ x, y })
        const inBag = open.has(`${x},${y}`)
        add(this.add.rectangle(o.x + 1, o.y + 1, CELL - 2, CELL - 2, inBag ? 0x2b3463 : 0x1a1c2c).setOrigin(0).setStrokeStyle(1, inBag ? 0x3b4a80 : 0x262b40))
      }
    }
    // pieces attached in this prep can still be turned or moved: a light rim pulsing slowly (yellow when selected);
    // none while an item sits on the piece (it cannot be moved then)
    const rims = add(this.add.graphics())
    const selectedRim = add(this.add.graphics())
    for (const p of run.pieces) {
      if (p === lifted || pieceBlocked(run, p)) continue
      const selected = p.uid === this.selected
      const g = selected ? selectedRim.lineStyle(2, 0xffcd75, 1) : rims.lineStyle(1, MOVABLE_RIM, 1)
      for (const c of footprint(p.itemId, p.x, p.y, p.rot)) {
        const o = cellOrigin(c)
        g.strokeRect(o.x + 2, o.y + 2, CELL - 4, CELL - 4)
      }
    }
    this.rimPulse = rims
    this.tweens.add({ targets: rims, alpha: { from: 1, to: 0.6 }, duration: 700, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' })
    for (const item of run.bag.items) if (!(this.press?.dragging && item.uid === this.press.uid)) this.renderPlaced(item, add, text)

    const s = loadoutSummary(run)
    text(VIEW_W / 2, SUMMARY_Y, `피해/초 ${s.dps}   방어 ${s.armor}   체력 ${s.maxHp}${s.regen > 0 ? `   회복 ${s.regen}/초` : ''}`, { ...TEXT_STYLE, color: MUTED }).setOrigin(0.5, 0)
    this.button(ROTATE, '회전 (R)', this.selected !== null, add, text)
    const parked = run.bag.items.some((i) => !isInBag(run.bag, i))
    this.button(NEXT, parked ? '가방 밖 정리 필요' : index < WAVE_COUNT ? `다음 웨이브 ${index + 1} >` : '보스 전투 >', !parked, add, text)
    this.renderFirstPrepHint(run)
  }

  /** Spec §2.11: a finger gliding from the first staged item to the bag until the player places one. */
  private renderFirstPrepHint(run: RunState): void {
    const slot = run.staging.findIndex((s) => s !== null)
    const wanted = !this.press?.dragging && slot >= 0 && showFirstPrepHint(run, this.session.meta.getState())
    if (wanted && this.hint && this.hintSlot === slot) return // keep gliding; unrelated re-renders must not restart it
    this.removeHint()
    if (!wanted) return
    const from = stagingRect(slot)
    const to = cellOrigin({ x: 1, y: 1 })
    const c = this.add.container(0, 0).setDepth(65)
    const label = this.add.text(VIEW_W / 2, BOARD.y + BOARD.h - 12, FIRST_PREP_HINT, { ...TEXT_STYLE, color: GOLD, backgroundColor: '#1a1c2c', padding: { x: 4, y: 1 } }).setOrigin(0.5)
    const finger = this.add.circle(from.x + from.w / 2, from.y + from.h / 2, 7, COLORS.white, 0.85).setStrokeStyle(2, 0x1a1c2c)
    c.add([label, finger])
    this.hintTween = this.tweens.add({ targets: finger, x: to.x + CELL / 2, y: to.y + CELL / 2, duration: 900, delay: 250, hold: 250, repeat: -1, repeatDelay: 300, ease: 'Sine.easeInOut' })
    this.hint = c
    this.hintSlot = slot
  }

  private removeHint(): void {
    this.hintTween?.remove()
    this.hintTween = null
    this.hint?.destroy()
    this.hint = null
    this.hintSlot = -1
  }

  /** Spec §2.11: a one-time bubble over staging when the first accessory is bought. */
  private showAccessoryHint(): void {
    const bubble = this.add.text(VIEW_W / 2, STAGING_Y - 12, ACCESSORY_HINT, { ...TEXT_STYLE, color: '#1a1c2c', backgroundColor: '#ffcd75', padding: { x: 6, y: 3 } }).setOrigin(0.5).setDepth(66)
    this.tweens.add({ targets: bubble, alpha: 0, delay: 2500, duration: 400, onComplete: () => bubble.destroy() })
  }

  private renderCard(
    run: RunState,
    slot: number,
    itemId: ItemId | null,
    add: <T extends Phaser.GameObjects.GameObject>(o: T) => T,
    text: (x: number, y: number, v: string, s?: Phaser.Types.GameObjects.Text.TextStyle) => Phaser.GameObjects.Text,
  ): void {
    const r = cardRect(slot)
    add(this.add.rectangle(r.x, r.y, r.w, r.h, COLORS.panel).setOrigin(0).setStrokeStyle(1, itemId ? 0x5d6b9c : 0x262b40))
    if (!itemId) {
      text(r.x + r.w / 2, r.y + r.h / 2, '구매함', { ...TEXT_STYLE, color: MUTED }).setOrigin(0.5)
      return
    }
    add(this.itemArt(itemId, 0, { x: r.x, y: r.y + 4, w: r.w, h: 52 }))
    text(r.x + r.w / 2, r.y + 60, ITEMS[itemId].name, TEXT_STYLE).setOrigin(0.5, 0)
    const price = priceOf(run, itemId)
    text(r.x + r.w / 2 - 6, r.y + 76, String(price), { ...TEXT_STYLE, color: run.coins >= price ? GOLD : '#ef7d57' }).setOrigin(1, 0)
    add(this.add.image(r.x + r.w / 2 + 4, r.y + 82, 'coin_anim_f0'))
    text(r.x + r.w / 2, r.y + 90, shapeLabel(itemId), { ...TEXT_STYLE, color: MUTED }).setOrigin(0.5, 0)
  }

  private renderPlaced(
    item: PlacedItem,
    add: <T extends Phaser.GameObjects.GameObject>(o: T) => T,
    text: (x: number, y: number, v: string, s?: Phaser.Types.GameObjects.Text.TextStyle) => Phaser.GameObjects.Text,
  ): void {
    const colors = KIND_COLORS[ITEMS[item.itemId].kind]
    const g = add(this.add.graphics())
    for (const c of itemCells(item)) {
      const o = cellOrigin(c)
      g.fillStyle(colors.fill).fillRect(o.x + 3, o.y + 3, CELL - 6, CELL - 6)
    }
    const { w, h } = rotatedSize(item.itemId, item.rot)
    const o = cellOrigin(item)
    const outside = !!this.run && !isInBag(this.run.bag, item)
    g.lineStyle(2, item.uid === this.selected ? 0xffcd75 : outside ? 0xef9f40 : colors.line).strokeRect(o.x + 2, o.y + 2, w * CELL - 4, h * CELL - 4)
    add(this.itemArt(item.itemId, item.rot, { x: o.x, y: o.y, w: w * CELL, h: h * CELL }, ART_SCALE)).setAlpha(outside ? 0.55 : 1)
    if (outside) text(o.x + 4, o.y + 4, '밖', { ...TEXT_STYLE, fontSize: '9px', color: '#ef9f40' })
    if (item.star > 1) text(o.x + w * CELL - 4, o.y + 4, `★${item.star}`, { ...TEXT_STYLE, color: GOLD }).setOrigin(1, 0)
  }

  /** Item art centred in `r`, rotated, at the largest integer scale that fits (min 1, max `maxScale`). Bag pieces draw their cell shape. */
  private itemArt(itemId: ItemId, rot: Rotation, r: Rect, maxScale = Infinity): Phaser.GameObjects.Image | Phaser.GameObjects.Graphics {
    if (isBagPiece(itemId)) return this.pieceArt(itemId, rot, r, PIECE_ICON_CELL)
    const img = this.add.image(r.x + r.w / 2, r.y + r.h / 2, itemTexture(itemId)).setRotation((rot * Math.PI) / 2)
    const sideways = rot % 2 === 1
    const fw = sideways ? img.height : img.width
    const fh = sideways ? img.width : img.height
    img.setScale(Math.max(1, Math.min(maxScale, Math.floor(Math.min((r.w - 6) / fw, (r.h - 6) / fh)))))
    const tint = itemTint(itemId)
    if (tint !== null) img.setTint(tint)
    return img
  }

  /** A bag piece's cells, as large as fits in `r` (up to `maxCell` px each), centred. */
  private pieceArt(itemId: ItemId, rot: Rotation, r: Rect, maxCell: number): Phaser.GameObjects.Graphics {
    const { w, h } = rotatedSize(itemId, rot)
    const size = Math.max(4, Math.min(maxCell, Math.floor(Math.min((r.w - 6) / w, (r.h - 6) / h))))
    const x0 = r.x + Math.round((r.w - w * size) / 2)
    const y0 = r.y + Math.round((r.h - h * size) / 2)
    const g = this.add.graphics()
    for (const c of shapeCells(itemId, rot)) {
      const x = x0 + c.x * size
      const y = y0 + c.y * size
      g.fillStyle(KIND_COLORS.bagPiece.fill).fillRect(x + 1, y + 1, size - 2, size - 2)
      g.lineStyle(1, KIND_COLORS.bagPiece.line).strokeRect(x + 1, y + 1, size - 2, size - 2)
    }
    return g
  }

  private button(
    r: Rect,
    label: string,
    enabled: boolean,
    add: <T extends Phaser.GameObjects.GameObject>(o: T) => T,
    text: (x: number, y: number, v: string, s?: Phaser.Types.GameObjects.Text.TextStyle) => Phaser.GameObjects.Text,
  ): void {
    add(this.add.rectangle(r.x, r.y, r.w, r.h, enabled ? COLORS.panel : 0x1a1c2c).setOrigin(0).setStrokeStyle(1, enabled ? COLORS.white : 0x3b4252))
    text(r.x + r.w / 2, r.y + r.h / 2, label, { ...TEXT_STYLE, color: enabled ? '#f4f4f4' : MUTED }).setOrigin(0.5)
  }

  // --- input -----------------------------------------------------------------

  private onDown(p: Phaser.Input.Pointer): void {
    const run = this.run
    if (!run) return
    this.clearHover()
    if (this.quitPanel) return this.onQuitDown(p)
    if (this.press?.dragging && p.id !== this.press.pointer.id) return this.rotate()
    if (this.press) return
    if (contains(NEXT, p.x, p.y)) {
      // Items parked outside the bag must come in (or be sold) first.
      if (run.bag.items.some((i) => !isInBag(run.bag, i))) return this.toast(REJECT_MESSAGES.itemsOutsideBag)
      return this.goTo(this.session.nextWave())
    }
    if (contains(GIVE_UP_HIT, p.x, p.y)) return this.openQuit(run)
    if (contains(ROTATE, p.x, p.y)) return this.rotate()
    if (contains(REROLL, p.x, p.y)) return this.dispatch({ type: 'reroll' })
    for (let slot = 0; slot < run.shop.offers.length; slot++) {
      if (contains(cardRect(slot), p.x, p.y)) {
        const itemId = run.shop.offers[slot]
        if (itemId) this.dispatch({ type: 'buy', slot })
        return
      }
    }
    const stagingSlot = stagingSlotAt(p.x, p.y, run.staging.length)
    const staged = stagingSlot >= 0 ? run.staging[stagingSlot] : null
    if (staged) return this.beginPress(p, staged.uid, 'staging', this.stagingRot.get(staged.uid) ?? 0, CELL / 2, CELL / 2)
    const cell = boardCellAt(p.x, p.y)
    const placed = cell ? run.bag.items.find((i) => itemCells(i).some((c) => c.x === cell.x && c.y === cell.y)) : undefined
    if (placed) {
      this.selected = placed.uid
      const o = cellOrigin(placed)
      this.beginPress(p, placed.uid, 'bag', placed.rot, p.x - o.x, p.y - o.y)
      this.render()
      return
    }
    // A bag piece attached in this prep (no item on top): select it, so it can be turned or dragged elsewhere.
    const piece = cell ? attachedPieceAt(run, cell.x, cell.y) : null
    if (piece && pieceBlocked(run, piece)) return this.toast(REJECT_MESSAGES.pieceHoldsItems)
    if (piece) {
      this.selected = piece.uid
      const o = cellOrigin(piece)
      this.beginPress(p, piece.uid, 'piece', piece.rot, p.x - o.x, p.y - o.y)
      this.render()
      return
    }
    // Empty board cell or empty area: drop the selection.
    if (this.selected !== null) {
      this.selected = null
      this.render()
    }
  }

  private beginPress(p: Phaser.Input.Pointer, uid: string, from: Press['from'], rot: Rotation, grabX: number, grabY: number): void {
    const press: Press = { uid, from, rot, grabX, grabY, startX: p.x, startY: p.y, pointer: p, dragging: false, ghost: null, timer: null }
    press.timer = this.time.delayedCall(LONG_PRESS_MS, () => {
      if (this.press === press && !press.dragging) this.showOwnedTooltip(uid)
    })
    this.press = press
  }

  private onMove(p: Phaser.Input.Pointer): void {
    if (this.quitPanel) return
    const press = this.press
    if (!press) return this.onHover(p)
    if (p.id !== press.pointer.id) return
    if (!press.dragging) {
      if (Math.hypot(p.x - press.startX, p.y - press.startY) < DRAG_THRESHOLD) return
      press.dragging = true
      press.timer?.remove()
      this.hideTooltip()
      this.render()
      this.buildGhost()
    }
    this.updateDrag(p)
  }

  private onUp(p: Phaser.Input.Pointer): void {
    const press = this.press
    if (!press || p.id !== press.pointer.id) return
    press.timer?.remove()
    this.hideTooltip()
    this.press = null
    press.ghost?.destroy()
    this.overlay.clear()
    this.overlayText.setText('')
    // A cancelled touch (touchcancel) never drops anything.
    if (press.dragging && !p.wasCanceled) this.drop(press, p)
    else {
      // A tap on a staged item selects it, so it can be rotated before it is dragged into the bag.
      if (!press.dragging && press.from === 'staging') this.selected = press.uid
      this.render()
    }
  }

  private drop(press: Press, p: Phaser.Input.Pointer): void {
    const run = this.run
    // Dropped on another staged item: combine when it is the same item and star.
    const target = run ? this.stagingTargetAt(run, press.uid, p.x, p.y) : null
    if (target && canCombine(run, press.uid, target.uid)) return this.dispatch({ type: 'combine', uid: press.uid, targetUid: target.uid })
    // A bag item dropped on a same-shaped staged item trades places with it.
    if (target && run && press.from === 'bag' && canSwap(run, press.uid, target.uid, press.rot)) {
      return this.dispatch({ type: 'swap', uid: press.uid, targetUid: target.uid, rot: press.rot })
    }
    if (target && press.from === 'staging') return this.render()
    if (contains(SELL, p.x, p.y)) {
      if (this.selected === press.uid) this.selected = null
      return this.dispatch({ type: 'sell', uid: press.uid })
    }
    if (boardCellAt(p.x, p.y)) {
      const a = anchorCell(p.x, p.y, press.grabX, press.grabY)
      return this.dispatch({ type: 'place', uid: press.uid, x: a.x, y: a.y, rot: press.rot })
    }
    if ((press.from === 'bag' || press.from === 'piece') && p.y >= STAGING_Y - 8 && p.y < BOARD.y - 4) {
      this.stagingRot.set(press.uid, press.rot) // keep the orientation it had in the bag
      return this.dispatch({ type: 'unplace', uid: press.uid })
    }
    this.render()
  }

  /** The staged item under (x, y) other than the dragged one, if any. */
  private stagingTargetAt(run: RunState, uid: string, x: number, y: number): OwnedItem | null {
    const slot = stagingSlotAt(x, y, run.staging.length)
    const item = slot >= 0 ? run.staging[slot] : null
    return item && item.uid !== uid ? item : null
  }

  /** Rotates the dragged item, or the selected bag item in place. */
  private rotate(): void {
    if (this.quitPanel) return
    const press = this.press
    if (press?.dragging) {
      press.rot = ((press.rot + 1) % 4) as Rotation
      const run = this.run
      const owned = run && findOwned(run, press.uid)
      if (owned) {
        const { w, h } = rotatedSize(owned.itemId, press.rot)
        press.grabX = Math.min(press.grabX, w * CELL - CELL / 2)
        press.grabY = Math.min(press.grabY, h * CELL - CELL / 2)
      }
      this.buildGhost()
      this.updateDrag(press.pointer)
      return
    }
    const run = this.run
    const uid = this.selected
    if (!run || !uid) return
    if (run.staging.some((s) => s?.uid === uid)) {
      this.stagingRot.set(uid, nextRotation(this.stagingRot.get(uid) ?? 0))
      return this.render()
    }
    // A piece attached in this prep: the same, by the piece rules.
    if (run.pieces.some((pc) => pc.uid === uid)) {
      const r = rotatePiece(run, uid)
      if (r.kind === 'place') return this.dispatch({ type: 'place', uid, x: r.x, y: r.y, rot: r.rot })
      // a piece stays where it is when it cannot turn (never back to staging)
      return this.toast(r.kind === 'none' && r.reason ? REJECT_MESSAGES[r.reason] : '돌릴 자리가 없어요')
    }
    // In the bag: turn in place, else nudge to the nearest spot that fits, else back to staging (turned).
    const r = rotateInBag(run, uid)
    if (r.kind === 'place') return this.dispatch({ type: 'place', uid, x: r.x, y: r.y, rot: r.rot })
    if (r.kind === 'staging') {
      this.stagingRot.set(uid, r.rot)
      this.dispatch({ type: 'unplace', uid })
      this.selected = uid
      this.toast('자리가 없어 대기칸으로 옮겼어요')
      return this.render()
    }
    this.toast(REJECT_MESSAGES.stagingFull)
  }

  private buildGhost(): void {
    const press = this.press
    const owned = press && this.run && findOwned(this.run, press.uid)
    if (!press || !owned) return
    press.ghost?.destroy()
    const { w, h } = rotatedSize(owned.itemId, press.rot)
    const colors = KIND_COLORS[ITEMS[owned.itemId].kind]
    const g = this.add.graphics()
    if (!isBagPiece(owned.itemId)) g.fillStyle(colors.fill, 0.7).fillRect(2, 2, w * CELL - 4, h * CELL - 4).lineStyle(2, colors.line).strokeRect(2, 2, w * CELL - 4, h * CELL - 4)
    // Bag pieces get 3px of slack on each side so their cells come out exactly board-cell sized.
    const img = isBagPiece(owned.itemId)
      ? this.pieceArt(owned.itemId, press.rot, { x: -3, y: -3, w: w * CELL + 6, h: h * CELL + 6 }, CELL)
      : this.itemArt(owned.itemId, press.rot, { x: 0, y: 0, w: w * CELL, h: h * CELL }, ART_SCALE)
    press.ghost = this.add.container(0, 0, [g, img]).setDepth(60).setAlpha(0.9)
  }

  private updateDrag(p: Phaser.Input.Pointer): void {
    const press = this.press
    const run = this.run
    if (!press?.ghost || !run) return
    press.ghost.setPosition(p.x - press.grabX, p.y - press.grabY)
    this.overlay.clear()
    this.overlayText.setText('')
    if (contains(SELL, p.x, p.y)) {
      const owned = findOwned(run, press.uid)
      this.overlay.fillStyle(0xb13e53, 0.5).fillRect(SELL.x, SELL.y, SELL.w, SELL.h)
      if (owned) this.overlayText.setPosition(SELL.x + SELL.w / 2, SELL.y - 10).setText(`판매 +${sellRefund(owned, run.mods.sellRate)}`)
      return
    }
    const target = this.stagingTargetAt(run, press.uid, p.x, p.y)
    const ok = !!target && canCombine(run, press.uid, target.uid)
    const swap = !!target && !ok && press.from === 'bag' && canSwap(run, press.uid, target.uid, press.rot)
    // A bag item dropped on a staged item it cannot combine or swap with just goes back to staging (no red mark).
    if (target && (ok || swap || press.from === 'staging')) {
      const r = stagingRect(run.staging.findIndex((s) => s?.uid === target.uid))
      this.overlay.fillStyle(ok ? 0xffcd75 : swap ? SWAP_COLOR : 0xb13e53, 0.45).fillRect(r.x, r.y, r.w, r.h)
      if (ok) this.overlayText.setPosition(r.x + r.w / 2, r.y - 10).setText(`★${target.star + 1}`)
      if (swap) this.overlayText.setPosition(r.x + r.w / 2, r.y - 10).setText('교체')
      return
    }
    if (!boardCellAt(p.x, p.y)) return
    const a = anchorCell(p.x, p.y, press.grabX, press.grabY)
    const preview = previewDrop(run, press.uid, a.x, a.y, press.rot)
    // Amber: allowed in the workspace outside the bag, but it must move in before the next wave.
    const color =
      preview.kind === 'reject' ? 0xb13e53 : preview.kind === 'merge' ? 0xffcd75 : preview.kind === 'swap' ? SWAP_COLOR : preview.outside ? 0xef9f40 : 0x38b764
    this.overlay.fillStyle(color, 0.4)
    for (const c of preview.cells) {
      if (c.x < 0 || c.y < 0 || c.x >= BOARD_W || c.y >= BOARD_H) continue
      const o = cellOrigin(c)
      this.overlay.fillRect(o.x + 1, o.y + 1, CELL - 2, CELL - 2)
    }
    if (preview.kind === 'merge' && preview.star) {
      const o = cellOrigin(preview.cells[0] ?? a)
      this.overlayText.setPosition(o.x + CELL / 2, o.y - 10).setText(`★${preview.star}`)
    }
    if (preview.kind === 'swap') {
      const o = cellOrigin(preview.cells[0] ?? a)
      this.overlayText.setPosition(o.x + CELL / 2, o.y - 10).setText('교체')
    }
    const centerX = p.x - press.grabX + CELL / 2
    const centerY = p.y - press.grabY + CELL / 2
    this.overlay.lineStyle(2, 0xffcd75, 0.9)
    for (const uid of preview.links) {
      const target = run.bag.items.find((i) => i.uid === uid)
      if (!target) continue
      const { w, h } = rotatedSize(target.itemId, target.rot)
      const o = cellOrigin(target)
      this.overlay.lineBetween(centerX, centerY, o.x + (w * CELL) / 2, o.y + (h * CELL) / 2)
    }
  }

  // --- give up -----------------------------------------------------------------

  private openQuit(run: RunState): void {
    if (this.quitPanel || run.phase.type !== 'prep') return
    this.hideTooltip()
    const q = this.add.container(0, 0).setDepth(90)
    const P = QUIT_PANEL
    const mid = P.x + P.w / 2
    q.add(this.add.rectangle(0, 0, VIEW_W, 640, COLORS.ink, 0.8).setOrigin(0))
    q.add(this.add.rectangle(P.x, P.y, P.w, P.h, COLORS.panel).setOrigin(0).setStrokeStyle(1, COLORS.white))
    q.add(this.add.text(mid, P.y + 28, '스테이지를 포기할까요?', { ...TEXT_STYLE, fontFamily: 'Galmuri11', fontSize: '12px' }).setOrigin(0.5))
    q.add(this.add.text(mid, P.y + 76, `지금까지 도달한 정비 ${run.phase.index}까지로 정산됩니다`, { ...TEXT_STYLE, color: MUTED, align: 'center', wordWrap: { width: P.w - 32 } }).setOrigin(0.5))
    const button = (r: Rect, label: string, color: string): void => {
      q.add(this.add.rectangle(r.x, r.y, r.w, r.h, 0x1a1c2c).setOrigin(0).setStrokeStyle(1, COLORS.white))
      q.add(this.add.text(r.x + r.w / 2, r.y + r.h / 2, label, { ...TEXT_STYLE, color }).setOrigin(0.5))
    }
    button(QUIT_CANCEL, '취소', '#f4f4f4')
    button(QUIT_CONFIRM, '포기', '#ef7d57')
    this.quitPanel = q
  }

  private onQuitDown(p: Phaser.Input.Pointer): void {
    if (contains(QUIT_CONFIRM, p.x, p.y)) {
      this.quitPanel?.destroy()
      this.quitPanel = null
      this.goTo(this.session.abandonRun())
    } else if (contains(QUIT_CANCEL, p.x, p.y)) {
      this.quitPanel?.destroy()
      this.quitPanel = null
    }
  }

  // --- feedback ---------------------------------------------------------------

  private dispatch(command: PrepCommand): void {
    const before = this.summary()
    const fromStaging = command.type === 'place' && this.run?.staging.some((s) => s?.uid === command.uid) === true
    const placedBefore = new Map((this.run?.bag.items ?? []).map((i) => [i.uid, i.rot] as const))
    const events: RunEvent[] = this.session.dispatchPrep(command)
    const meta = this.session.meta.getState()
    const bag = this.run?.bag
    const landedInBag = events.some(
      (e) => ((e.type === 'placed' || e.type === 'swapped') && !!bag && bag.items.some((i) => i.uid === e.uid && isInBag(bag, i))) || e.type === 'merged',
    )
    if (fromStaging && !meta.tutorial.firstPrep && landedInBag) {
      this.session.meta.dispatch({ type: 'tutorialSeen', key: 'firstPrep' })
    }
    if (firstAccessoryBought(events, meta)) {
      this.session.meta.dispatch({ type: 'tutorialSeen', key: 'firstAccessory' })
      this.showAccessoryHint()
    }
    for (const e of events) {
      if (e.type === 'rejected') this.toast(REJECT_MESSAGES[e.reason])
      if ((e.type === 'sold' || e.type === 'unplaced') && this.selected === e.uid) this.selected = null
      if (e.type === 'swapped') {
        // Whichever item left the bag keeps the orientation it had there.
        for (const uid of [e.uid, e.targetUid]) {
          const rot = placedBefore.get(uid)
          if (rot !== undefined && this.run?.staging.some((st) => st?.uid === uid)) this.stagingRot.set(uid, rot)
        }
      }
    }
    if (this.selected !== null && !(this.run && findOwned(this.run, this.selected))) this.selected = null
    this.render()
    const after = this.summary()
    if (before && after) this.flashChanges(before, after)
  }

  private summary(): LoadoutSummary | null {
    const run = this.run
    return run ? loadoutSummary(run) : null
  }

  /** Floats the changed loadout numbers above the summary line: green when better, red when worse. */
  private flashChanges(before: LoadoutSummary, after: LoadoutSummary): void {
    const changes = summaryChanges(before, after)
    if (changes.length === 0) return
    const labels = changes.map((c) => this.add.text(0, SUMMARY_Y - 14, c.label, { ...TEXT_STYLE, color: c.better ? '#a7f070' : '#ef7d57' }).setDepth(60))
    const gap = 10
    const total = labels.reduce((w, l) => w + l.width, 0) + gap * (labels.length - 1)
    let x = (VIEW_W - total) / 2
    for (const label of labels) {
      label.setX(x)
      x += label.width + gap
    }
    this.tweens.add({ targets: labels, y: SUMMARY_Y - 26, alpha: 0, delay: 500, duration: 600, onComplete: () => labels.forEach((l) => l.destroy()) })
  }

  private showOwnedTooltip(uid: string): void {
    const run = this.run
    const owned = run && findOwned(run, uid)
    if (!owned) return
    this.showTooltip(itemTitle(owned.itemId, owned.star), itemLines(owned.itemId, owned.star, run.mods), `판매 ${sellRefund(owned, run.mods.sellRate)}`)
  }

  private showOfferTooltip(slot: number): void {
    const run = this.run
    const itemId = run?.shop.offers[slot]
    if (!run || !itemId) return
    this.showTooltip(itemTitle(itemId, 1), itemLines(itemId, 1, run.mods), `가격 ${priceOf(run, itemId)}`)
  }

  private showTooltip(title: string, lines: string[], right: string): void {
    this.hideTooltip()
    const c = this.add.container(0, 0).setDepth(70)
    c.add(this.add.rectangle(10, 34, VIEW_W - 20, 34 + lines.length * 14, COLORS.panel, 0.97).setOrigin(0).setStrokeStyle(1, COLORS.white))
    c.add(this.add.text(20, 40, title, { ...TEXT_STYLE, fontFamily: 'Galmuri11', fontSize: '12px' }))
    lines.forEach((line, i) => c.add(this.add.text(20, 58 + i * 14, line, { ...TEXT_STYLE, color: MUTED })))
    c.add(this.add.text(VIEW_W - 20, 40, right, { ...TEXT_STYLE, color: GOLD }).setOrigin(1, 0))
    this.tooltip = c
  }

  /** Mouse-only hover tooltip (spec §2.2); touch pointers use the long press. */
  private onHover(p: Phaser.Input.Pointer): void {
    if (this.quitPanel) return
    const target = p.wasTouch ? null : this.hoverTargetAt(p.x, p.y)
    const key = target ? (target.kind === 'offer' ? `offer:${target.slot}` : `owned:${target.uid}`) : null
    if (key === this.hoverKey) return
    this.clearHover()
    if (!target) return
    this.hoverKey = key
    this.hoverTimer = this.time.delayedCall(HOVER_MS, () => (target.kind === 'offer' ? this.showOfferTooltip(target.slot) : this.showOwnedTooltip(target.uid)))
  }

  private hoverTargetAt(x: number, y: number): HoverTarget | null {
    const run = this.run
    if (!run) return null
    for (let slot = 0; slot < run.shop.offers.length; slot++) {
      if (run.shop.offers[slot] && contains(cardRect(slot), x, y)) return { kind: 'offer', slot }
    }
    const staged = run.staging[stagingSlotAt(x, y, run.staging.length)]
    if (staged) return { kind: 'owned', uid: staged.uid }
    const cell = boardCellAt(x, y)
    const placed = cell ? run.bag.items.find((i) => itemCells(i).some((c) => c.x === cell.x && c.y === cell.y)) : undefined
    return placed ? { kind: 'owned', uid: placed.uid } : null
  }

  private clearHover(): void {
    this.hoverTimer?.remove()
    this.hoverTimer = null
    if (this.hoverKey !== null) this.hideTooltip()
    this.hoverKey = null
  }

  private hideTooltip(): void {
    this.tooltip?.destroy()
    this.tooltip = null
  }

  private toast(message: string): void {
    const y = 600 - this.toasts * 16
    this.toasts += 1
    const label = this.add.text(VIEW_W / 2, y, message, { ...TEXT_STYLE, backgroundColor: '#1a1c2c', padding: { x: 6, y: 2 } }).setOrigin(0.5).setDepth(80)
    this.tweens.add({
      targets: label,
      alpha: 0,
      delay: 1500,
      duration: 400,
      onComplete: () => {
        label.destroy()
        this.toasts -= 1
      },
    })
  }
}
