import type Phaser from 'phaser'
import { ARC_HALF_ANGLE, BOOMERANG_SPEED, CHAIN_HOP_RANGE, PROJECTILE_SPEED, SPEAR_HALF_WIDTH, SPIN_DURATION } from '../../battle/constants'
import type { Point } from '../../battle/geometry'
import type { WeaponLoadout } from '../../core/bag/loadout'
import { chainTargetsAt, type WeaponPattern } from '../../core/data/items'
import { WEAPON_ART } from '../assets'
import { COLORS } from '../view'
import type { BattleWorld } from './world'
import { DEPTH } from '../depth'
import { fanOffset, sweepRotation, thrustMs, thrustPose } from './sweep'
import { boltPoints } from './bolt'
import type { CopySlot } from '../../battle/volley'

export interface WeaponContext {
  scene: Phaser.Scene
  world: BattleWorld
  player: Point
  /** Scene time in seconds. */
  now: number
}

/** Returns false when there was no target (nothing was attacked). */
type Fire = (ctx: WeaponContext, w: WeaponLoadout, slot: CopySlot) => boolean

const angleTo = (from: Point, to: Point): number => Math.atan2(to.y - from.y, to.x - from.x)

/** Spark colour for a weapon's hits: fire orange when it burns, otherwise white. */
const hitColor = (w: WeaponLoadout): number => (w.burn ? COLORS.fire : COLORS.white)

/** Thrust lengths (ms) before the cooldown cap: the dagger jabs, the spear lunges. */
const STAB_MS = 260
const PIERCE_MS = 380
/** Drawn half-width of the spear's lane (px): a thin streak, narrower than the hit width. */
const LANE_HALF_WIDTH = 2

/** Weapon sprite that shoots toward `angle`, holds at full reach, then pulls back, following the player. */
function thrust(ctx: WeaponContext, w: WeaponLoadout, angle: number, reach: number, baseMs: number): number {
  const key = WEAPON_ART[w.weaponId]
  const duration = thrustMs(baseMs, w.cooldown)
  if (!key) return duration
  const img = ctx.scene.add.image(ctx.player.x, ctx.player.y, key).setRotation(angle + Math.PI / 2).setDepth(DEPTH.weaponFx)
  ctx.scene.tweens.addCounter({
    from: 0,
    to: 1,
    duration,
    onUpdate: (tween) => {
      const { out, alpha } = thrustPose(tween.getValue() ?? 1)
      img.setPosition(ctx.player.x + Math.cos(angle) * reach * out, ctx.player.y + Math.sin(angle) * reach * out).setAlpha(alpha)
    },
    onComplete: () => img.destroy(),
  })
  return duration
}

/** Sword sweep length (ms): slow enough to read as a swing, well under the sword's cooldown. */
const SWEEP_MS = 220

/** Last sweep direction per weapon, so consecutive swings alternate left→right and right→left. */
const sweepDirection = new Map<string, 1 | -1>()

/** Sword sweep: the blade pivots at the hilt through the whole cone, following the player. */
function sweep(ctx: WeaponContext, w: WeaponLoadout, angle: number): void {
  const key = WEAPON_ART[w.weaponId]
  if (!key) return
  const dir = sweepDirection.get(w.uid) === 1 ? -1 : 1
  sweepDirection.set(w.uid, dir)
  const img = ctx.scene.add
    .image(ctx.player.x, ctx.player.y, key)
    .setOrigin(0.5, 0.9)
    .setRotation(sweepRotation(angle, ARC_HALF_ANGLE, dir, 0))
    .setDepth(DEPTH.weaponFx)
  // Tween a 0→1 progress, not `rotation` (Phaser wraps rotation, which made some swings spin a full turn).
  ctx.scene.tweens.addCounter({
    from: 0,
    to: 1,
    duration: SWEEP_MS,
    ease: 'Quad.easeInOut',
    onUpdate: (tween) => img.setPosition(ctx.player.x, ctx.player.y).setRotation(sweepRotation(angle, ARC_HALF_ANGLE, dir, tween.getValue() ?? 1)),
    onComplete: () => ctx.scene.tweens.add({ targets: img, alpha: 0, duration: 70, onComplete: () => img.destroy() }),
  })
}

const stab: Fire = (ctx, w) => {
  const target = ctx.world.nearest(ctx.player, w.range)
  if (!target) return false
  thrust(ctx, w, angleTo(ctx.player, target.sprite), w.range * 0.7, STAB_MS)
  ctx.world.damage(target, w.damage, w.burn, true, { color: hitColor(w), knock: 0.8 })
  return true
}

const arc: Fire = (ctx, w, slot) => {
  const target = ctx.world.nearest(ctx.player, w.range)
  if (!target) return false
  // Sword copies fan out around the target, each cone still covering it.
  const angle = angleTo(ctx.player, target.sprite) + fanOffset(slot, ARC_HALF_ANGLE)
  for (const e of ctx.world.inCone(ctx.player, angle, ARC_HALF_ANGLE, w.range)) ctx.world.damage(e, w.damage, w.burn, true, { sparks: 0 })
  const g = ctx.scene.add.graphics().setDepth(DEPTH.weaponFx)
  g.fillStyle(COLORS.white, 0.35)
  g.slice(ctx.player.x, ctx.player.y, w.range, angle - ARC_HALF_ANGLE, angle + ARC_HALF_ANGLE, false)
  g.fillPath()
  ctx.scene.tweens.add({ targets: g, alpha: 0, duration: SWEEP_MS + 60, onComplete: () => g.destroy() })
  sweep(ctx, w, angle)
  return true
}

const projectile: Fire = (ctx, w) => {
  const target = ctx.world.nearest(ctx.player, w.range)
  if (!target) return false
  const angle = angleTo(ctx.player, target.sprite)
  const sprite = ctx.scene.add.image(ctx.player.x, ctx.player.y, 'weapon_arrow').setRotation(angle + Math.PI / 2).setDepth(DEPTH.projectile)
  ctx.world.addProjectile({ sprite, kind: 'arrow', vx: Math.cos(angle) * PROJECTILE_SPEED, vy: Math.sin(angle) * PROJECTILE_SPEED, damage: w.damage, burn: w.burn, range: w.range, color: hitColor(w) })
  return true
}

const pierce: Fire = (ctx, w) => {
  const target = ctx.world.nearest(ctx.player, w.range)
  if (!target) return false
  const angle = angleTo(ctx.player, target.sprite)
  for (const e of ctx.world.inLine(ctx.player, angle, w.range, SPEAR_HALF_WIDTH)) ctx.world.damage(e, w.damage, w.burn, true, { color: hitColor(w), sparks: 2 })
  const duration = thrust(ctx, w, angle, w.range * 0.8, PIERCE_MS)
  // Faint lane along the pierce line, so the reach (and every enemy it passed through) reads at a glance.
  const lane = ctx.scene.add.graphics({ x: ctx.player.x, y: ctx.player.y }).setRotation(angle).setDepth(DEPTH.weaponFx)
  lane.fillStyle(COLORS.white, 0.3)
  lane.fillRect(0, -LANE_HALF_WIDTH, w.range, LANE_HALF_WIDTH * 2)
  ctx.scene.tweens.add({ targets: lane, alpha: 0, duration, ease: 'Quad.easeIn', onComplete: () => lane.destroy() })
  return true
}

const boomerang: Fire = (ctx, w) => {
  const target = ctx.world.nearest(ctx.player, w.range)
  if (!target) return false
  const angle = angleTo(ctx.player, target.sprite)
  const sprite = ctx.scene.add.image(ctx.player.x, ctx.player.y, 'weapon_throwing_axe').setDepth(DEPTH.projectile)
  ctx.world.addProjectile({ sprite, kind: 'axe', vx: Math.cos(angle) * BOOMERANG_SPEED, vy: Math.sin(angle) * BOOMERANG_SPEED, damage: w.damage, burn: w.burn, range: w.range, color: hitColor(w) })
  return true
}

const spin: Fire = (ctx, w) => {
  if (!ctx.world.nearest(ctx.player, w.range * 2)) return false
  const hammer = ctx.scene.add.image(ctx.player.x, ctx.player.y, 'weapon_big_hammer').setDepth(DEPTH.weaponFx)
  ctx.world.addSpin({ start: ctx.now, until: ctx.now + SPIN_DURATION, damage: w.damage, range: w.range, burn: w.burn, hammer })
  return true
}

const explosion: Fire = (ctx, w) => {
  const target = ctx.world.nearest(ctx.player, w.range)
  if (!target) return false
  const angle = angleTo(ctx.player, target.sprite)
  const dist = Math.hypot(target.sprite.x - ctx.player.x, target.sprite.y - ctx.player.y)
  const sprite = ctx.scene.add.circle(ctx.player.x, ctx.player.y, 3, COLORS.fire).setDepth(DEPTH.projectile)
  ctx.world.addProjectile({ sprite, kind: 'fireball', vx: Math.cos(angle) * PROJECTILE_SPEED, vy: Math.sin(angle) * PROJECTILE_SPEED, damage: w.damage, burn: w.burn, range: dist })
  return true
}

/** Lightning look: the bolt holds, re-kinks once (a flicker), then fades; each struck enemy gets a white pop. */
const BOLT_FLICKER_MS = 50
const BOLT_FADE_MS = 170
const ZAP_SPARKS = 6
/** Deeper electric blue than the UI's lightning cyan, so the bolt reads blue around its white core. */
const BOLT_GLOW = 0x41a6f6

/** Short forks that crackle off each struck point. */
const FORKS_PER_HIT = 2
const FORK_LENGTH = 12

/** Draws the jagged bolt through `stops` (plus small forks at each hit): an electric-blue glow under a thin white core. */
function drawBolt(g: Phaser.GameObjects.Graphics, stops: readonly Point[]): void {
  const paths = stops.slice(1).map((to, i) => boltPoints(stops[i] ?? to, to, Math.random))
  for (const at of stops.slice(1)) {
    for (let f = 0; f < FORKS_PER_HIT; f++) {
      const a = Math.random() * Math.PI * 2
      paths.push(boltPoints(at, { x: at.x + Math.cos(a) * FORK_LENGTH, y: at.y + Math.sin(a) * FORK_LENGTH }, Math.random))
    }
  }
  g.clear()
  for (const [width, color, alpha] of [[2, BOLT_GLOW, 0.9], [1, COLORS.white, 1]] as const) {
    g.lineStyle(width, color, alpha)
    g.beginPath()
    for (const pts of paths) {
      const [first, ...rest] = pts
      if (!first) continue
      g.moveTo(first.x, first.y)
      for (const p of rest) g.lineTo(p.x, p.y)
    }
    g.strokePath()
  }
}

/** A white flash that swells and fades where the bolt lands. */
function zap(scene: Phaser.Scene, at: Point): void {
  const flash = scene.add.circle(at.x, at.y, 4, COLORS.white, 0.9).setDepth(DEPTH.weaponFx)
  scene.tweens.add({ targets: flash, scale: 2.4, alpha: 0, duration: 140, ease: 'Quad.easeOut', onComplete: () => flash.destroy() })
}

const chain: Fire = (ctx, w) => {
  const hits = ctx.world.chain(ctx.player, w.range, CHAIN_HOP_RANGE, chainTargetsAt(w.star))
  if (hits.length === 0) return false
  const stops: Point[] = [{ x: ctx.player.x, y: ctx.player.y }, ...hits.map((e) => ({ x: e.sprite.x, y: e.sprite.y }))]
  const g = ctx.scene.add.graphics().setDepth(DEPTH.weaponFx)
  drawBolt(g, stops)
  ctx.scene.time.delayedCall(BOLT_FLICKER_MS, () => g.active && drawBolt(g, stops))
  ctx.scene.tweens.add({ targets: g, alpha: 0, delay: BOLT_FLICKER_MS * 2, duration: BOLT_FADE_MS, onComplete: () => g.destroy() })
  for (const p of stops.slice(1)) zap(ctx.scene, p)
  for (const e of hits) ctx.world.damage(e, w.damage, w.burn, true, { knock: 0.3, color: hitColor(w), sparks: ZAP_SPARKS })
  return true
}

const FIRE: Readonly<Record<WeaponPattern, Fire>> = { stab, arc, projectile, pierce, boomerang, spin, explosion, chain }

export function fireWeapon(ctx: WeaponContext, weapon: WeaponLoadout, slot: CopySlot = { index: 0, count: 1 }): boolean {
  return FIRE[weapon.pattern](ctx, weapon, slot)
}
