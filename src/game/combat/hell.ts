import type Phaser from 'phaser'
import type { DangerZone } from '../../battle/autopilot'
import { STRUCTURE_COINS, structureMaxHp } from '../../battle/camp'
import type { Round } from '../../battle/enemies'
import { footPoint, type Point } from '../../battle/geometry'
import {
  ALTAR_CLOCK, ALTAR_RANGE, CRACK_BURN, CRACK_HALF_WIDTH, VENT_DAMAGE, VENT_RADIUS, fissureVent, onCrack, stepAltar, ventCycle, ventOffset,
  type AltarClock, type VentPhase,
} from '../../battle/hellGimmicks'
import { altarsIn, cracksIn, lavaIn, ventsIn, type DemonAltar, type FireVent, type LavaCrack, type LavaPool } from '../../battle/hellField'
import type { Obstacle } from '../../battle/obstacles'
import { PLAYER_RADIUS } from '../../battle/constants'
import type { StageId } from '../../core/types'
import { DEPTH, entityDepth } from '../depth'
import type { BattleWorld, Enemy } from './world'

/** Gimmicks this far outside the view are live; farther ones are dropped (altars keep their state). */
const SYNC_MARGIN = 192
/** Temporary art (dev battles only, until the map session's hell art is approved): altar textures made from shapes. */
const ALTAR_TEX = { intact: 'hell_altar_tmp', broken: 'hell_altar_tmp_broken', w: 20, h: 22 } as const
/** Body radius of an altar as a target. */
const ALTAR_RADIUS = 9

interface AltarSite {
  altar: DemonAltar
  enemy: Enemy | null
  art: Phaser.GameObjects.Image | null
  glow: Phaser.GameObjects.Graphics | null
}

interface AltarState {
  hp: number | null
  broken: boolean
  clock: AltarClock
}

/**
 * Hell gimmicks in battle (hell spec §1-§3): lava pools and rivers (obstacles), lava cracks (feet on one burn the
 * player), fire vents (a fissure cracks open, erupts on everyone inside, cools), demon altars (structures that summon
 * imps). Drawn with plain shapes until the art is approved; `BattleScene` calls `update`, `colliders`, `broken`,
 * `dangerZones`, `softZones` and `clear`.
 */
export class HellGimmicks {
  private readonly pools = new Map<string, { pool: LavaPool; g: Phaser.GameObjects.Graphics }>()
  private readonly cracks = new Map<string, { crack: LavaCrack; g: Phaser.GameObjects.Graphics }>()
  private readonly vents = new Map<string, { vent: FireVent; offset: number; g: Phaser.GameObjects.Graphics; hit: Set<Enemy | 'player'>; cycle: number }>()
  private readonly altars = new Map<string, AltarSite>()
  private readonly altarStates = new Map<string, AltarState>()
  /** Imps each altar has summoned (pruned as they die). */
  private readonly summoned = new Map<string, Set<Enemy>>()
  private now = 0

  constructor(
    private readonly scene: Phaser.Scene,
    private readonly world: BattleWorld,
    private readonly seed: number,
    private readonly stageId: StageId,
    private readonly round: Round,
    /** A hazard hit on the player (through `hurt`, with the usual feedback). */
    private readonly hitPlayer: (raw: number) => void,
  ) {
    this.makeTextures()
  }

  update(dt: number, now: number, player: Point, view: { x: number; y: number; width: number; height: number }): void {
    this.now = now
    const rect = { x: view.x - SYNC_MARGIN, y: view.y - SYNC_MARGIN, w: view.width + 2 * SYNC_MARGIN, h: view.height + 2 * SYNC_MARGIN }
    this.sync(rect)
    const feet = footPoint(player)
    for (const { crack } of this.cracks.values()) if (onCrack(feet, crack.points)) this.world.burnPlayer(CRACK_BURN.dps, CRACK_BURN.duration)
    for (const v of this.vents.values()) this.tickVent(v, player)
    for (const site of this.altars.values()) this.tickAltar(site, dt, player)
  }

  /** Lava pools / rivers and altars (standing or broken) near a point: they block the player and enemies. */
  colliders(x: number, y: number, range: number): Obstacle[] {
    const out: Obstacle[] = []
    const add = (c: Obstacle) => {
      const hx = c.kind === 'rect' ? c.hw : c.r
      const hy = c.kind === 'rect' ? c.hh : (c.ry ?? c.r)
      if (Math.abs(c.x - x) <= range + hx && Math.abs(c.y - y) <= range + hy) out.push(c)
    }
    for (const { pool } of this.pools.values()) add(pool.collider)
    for (const { altar } of this.altars.values()) add(altar.collider)
    return out
  }

  /** Bot: vents about to erupt or erupting. */
  dangerZones(): DangerZone[] {
    const zones: DangerZone[] = []
    for (const v of this.vents.values()) {
      const { phase } = fissureVent(this.now + v.offset)
      if (phase === 'crack2' || phase === 'crack3' || phase === 'erupt') zones.push({ x: v.vent.x, y: v.vent.y, r: VENT_RADIUS + PLAYER_RADIUS })
    }
    return zones
  }

  /** Bot: drift off the lava cracks (a circle every few px along each). */
  softZones(): DangerZone[] {
    const zones: DangerZone[] = []
    for (const { crack } of this.cracks.values()) for (const p of crack.points) zones.push({ x: p.x, y: p.y, r: CRACK_HALF_WIDTH + 10 })
    return zones
  }

  /** The world reports a destroyed altar (already out of its enemy list): keep it broken for the round. */
  broken(e: Enemy): void {
    const key = e.structure?.key
    if (!key) return
    this.altarStateOf(key).broken = true
    const site = this.altars.get(key)
    if (site) {
      this.endGlow(site)
      site.enemy = null
      site.art = this.wreck(site.altar)
    }
    e.sprite.destroy()
  }

  /** Round over: glows go (pools, cracks, vents and altars stay as art). */
  clear(): void {
    for (const site of this.altars.values()) this.endGlow(site)
  }

  // ---------------------------------------------------------------- sync

  private sync(rect: { x: number; y: number; w: number; h: number }): void {
    syncMap(this.pools, lavaIn(rect, this.seed), (pool) => ({ pool, g: this.drawPool(pool) }), (s) => s.g.destroy())
    syncMap(this.cracks, cracksIn(rect, this.seed), (crack) => ({ crack, g: this.drawCrack(crack) }), (s) => s.g.destroy())
    syncMap(
      this.vents,
      ventsIn(rect, this.seed),
      (vent) => ({ vent, offset: ventOffset(vent.key, this.seed), g: this.scene.add.graphics().setDepth(DEPTH.coin - 1), hit: new Set(), cycle: -1 }),
      (s) => s.g.destroy(),
    )
    // no altar in the boss round (spec §3)
    const want = this.round.kind === 'boss' ? [] : altarsIn(rect, this.seed)
    syncMap(this.altars, want, (altar) => this.placeAltar(altar), (s) => this.dropAltar(s))
  }

  // ---------------------------------------------------------------- lava

  private drawPool(pool: LavaPool): Phaser.GameObjects.Graphics {
    const c = pool.collider
    const g = this.scene.add.graphics().setDepth(DEPTH.puddle)
    if (c.kind === 'rect') {
      g.fillStyle(0x3b1b24, 1).fillRect(c.x - c.hw - 2, c.y - c.hh - 2, c.hw * 2 + 4, c.hh * 2 + 4)
      g.fillStyle(0xe46e33, 1).fillRect(c.x - c.hw, c.y - c.hh, c.hw * 2, c.hh * 2)
      g.fillStyle(0xfacb3e, 1).fillRect(c.x - c.hw + 3, c.y - 1, c.hw * 2 - 6, 2)
    } else {
      const ry = c.ry ?? c.r
      g.fillStyle(0x3b1b24, 1).fillEllipse(c.x, c.y, c.r * 2 + 4, ry * 2 + 4)
      g.fillStyle(0xe46e33, 1).fillEllipse(c.x, c.y, c.r * 2, ry * 2)
      g.fillStyle(0xfacb3e, 1).fillEllipse(c.x, c.y, c.r, ry)
    }
    return g
  }

  private drawCrack(crack: LavaCrack): Phaser.GameObjects.Graphics {
    const g = this.scene.add.graphics().setDepth(DEPTH.puddle)
    g.lineStyle(CRACK_HALF_WIDTH * 2, 0x3b1b24, 1).strokePoints(crack.points)
    g.lineStyle(CRACK_HALF_WIDTH, 0xe46e33, 1).strokePoints(crack.points)
    g.lineStyle(1, 0xfacb3e, 1).strokePoints(crack.points)
    return g
  }

  // ---------------------------------------------------------------- vents

  /** Draws the vent's phase; during the eruption everyone inside takes VENT_DAMAGE once per eruption. */
  private tickVent(v: { vent: FireVent; offset: number; g: Phaser.GameObjects.Graphics; hit: Set<Enemy | 'player'>; cycle: number }, player: Point): void {
    const { phase, k } = fissureVent(this.now + v.offset)
    const cycle = ventCycle(this.now, v.offset)
    if (cycle !== v.cycle) {
      v.cycle = cycle
      v.hit.clear()
    }
    this.drawVent(v.g, v.vent, phase, k)
    if (phase !== 'erupt') return
    const c = v.vent
    if (!v.hit.has('player') && Math.hypot(player.x - c.x, player.y - c.y) <= VENT_RADIUS + PLAYER_RADIUS) {
      v.hit.add('player')
      this.hitPlayer(VENT_DAMAGE)
    }
    for (const e of [...this.world.enemies]) {
      if (e.structure || e.hp <= 0 || v.hit.has(e)) continue
      if (Math.hypot(e.sprite.x - c.x, e.sprite.y - c.y) > VENT_RADIUS + e.radius) continue
      v.hit.add(e)
      this.world.damage(e, VENT_DAMAGE, null, true, { color: 0xe46e33, sparks: 0 })
    }
  }

  /** Temporary art: a healed dark scar; cracking open in 3 steps with orange light (the spot shaking); a fire column; cooling. */
  private drawVent(g: Phaser.GameObjects.Graphics, c: Point, phase: VentPhase, k: number): void {
    g.clear()
    const step = phase === 'crack1' ? 1 : phase === 'crack2' ? 2 : phase === 'crack3' ? 3 : phase === 'erupt' ? 3 : 0
    const shake = step > 0 && phase !== 'erupt' ? Math.round(Math.sin(this.now * 70) * 0.5 * step) : 0
    const x = c.x + shake
    const len = phase === 'idle' || phase === 'cool' ? 8 : 6 + step * 5
    for (const a of [0.3, 1.5, 2.6, 3.9, 5.1]) {
      const ex = x + Math.cos(a) * len
      const ey = c.y + Math.sin(a) * len * 0.5
      g.lineStyle(step > 0 ? 3 : 1, 0x222222, 1).lineBetween(x, c.y, ex, ey)
      if (step > 0) g.lineStyle(1, step === 3 ? 0xfacb3e : 0xe46e33, 0.6 + 0.13 * step).lineBetween(x, c.y, ex, ey)
      else if (phase === 'cool') g.lineStyle(1, 0xe46e33, 1 - k).lineBetween(x, c.y, ex, ey)
    }
    if (phase === 'crack3' || phase === 'erupt') g.fillStyle(0xe46e33, phase === 'erupt' ? 0.35 : 0.15).fillCircle(x, c.y, VENT_RADIUS)
    if (phase === 'erupt') {
      const h = 34 * Math.sin(Math.PI * Math.min(1, k * 1.2))
      g.fillStyle(0xe46e33, 0.9).fillEllipse(x, c.y - h / 2, 14, h + 6)
      g.fillStyle(0xfacb3e, 1).fillEllipse(x, c.y - h / 2, 6, h)
      g.setDepth(entityDepth(c.y))
    } else g.setDepth(DEPTH.coin - 1)
  }

  // ---------------------------------------------------------------- altars

  private altarStateOf(key: string): AltarState {
    let s = this.altarStates.get(key)
    if (!s) {
      s = { hp: null, broken: false, clock: ALTAR_CLOCK }
      this.altarStates.set(key, s)
    }
    return s
  }

  private placeAltar(altar: DemonAltar): AltarSite {
    const site: AltarSite = { altar, enemy: null, art: null, glow: null }
    const state = this.altarStateOf(altar.key)
    if (state.broken) site.art = this.wreck(altar)
    else {
      const sprite = this.scene.add.sprite(altar.x, altar.y - ALTAR_TEX.h / 2, ALTAR_TEX.intact).setDepth(entityDepth(altar.y))
      const maxHp = structureMaxHp('altar', this.stageId, this.round)
      site.enemy = this.world.addStructure('altar', altar.key, sprite, state.hp ?? maxHp, maxHp, ALTAR_RADIUS, STRUCTURE_COINS.altar)
    }
    return site
  }

  private dropAltar(site: AltarSite): void {
    this.endGlow(site)
    if (site.enemy) {
      this.altarStateOf(site.altar.key).hp = site.enemy.hp
      this.world.removeEnemy(site.enemy)
      site.enemy = null
    }
    site.art?.destroy()
    site.art = null
  }

  private wreck(altar: DemonAltar): Phaser.GameObjects.Image {
    return this.scene.add.image(altar.x, altar.y, ALTAR_TEX.broken).setOrigin(0.5, 1).setDepth(entityDepth(altar.y))
  }

  /** While the player is near, a standing altar glows ALTAR_WARN s, then imps stand up beside it. */
  private tickAltar(site: AltarSite, dt: number, player: Point): void {
    if (!site.enemy) return
    const key = site.altar.key
    let out = this.summoned.get(key)
    if (!out) {
      out = new Set()
      this.summoned.set(key, out)
    }
    for (const s of out) if (s.hp <= 0 || !this.world.enemies.includes(s)) out.delete(s)
    const state = this.altarStateOf(key)
    const near = Math.hypot(player.x - site.altar.collider.x, player.y - site.altar.collider.y) <= ALTAR_RANGE
    const step = stepAltar(state.clock, dt, near, out.size)
    state.clock = step.clock
    if (state.clock.warning) this.glow(site)
    else this.endGlow(site)
    for (let i = 0; i < step.summon; i++) {
      const x = site.altar.x + (i % 2 === 0 ? -14 : 14)
      const y = site.altar.y + 6
      this.world.playFx('fx_fire_burst', x, y, DEPTH.weaponFx)
      out.add(this.world.spawnEnemy('imp', x, y))
    }
  }

  /** The warning: the floor sigil round the altar glows red. */
  private glow(site: AltarSite): void {
    if (site.glow) return
    const { x, y } = site.altar
    const g = this.scene.add.graphics().setDepth(DEPTH.coin - 1)
    g.lineStyle(2, 0xe43b44, 0.9).strokeEllipse(x, y, 44, 22).lineStyle(1, 0xff5b5b, 0.7).strokeEllipse(x, y, 30, 15)
    this.scene.tweens.add({ targets: g, alpha: 0.4, duration: 150, yoyo: true, repeat: -1 })
    site.glow = g
  }

  private endGlow(site: AltarSite): void {
    if (!site.glow) return
    this.scene.tweens.killTweensOf(site.glow)
    site.glow.destroy()
    site.glow = null
  }

  /** Temporary altar textures: a dark stone block with a red top and an orange flame; broken = a low cracked stump. */
  private makeTextures(): void {
    const t = this.scene.textures
    const { w, h } = ALTAR_TEX
    if (!t.exists(ALTAR_TEX.intact)) {
      const g = this.scene.make.graphics({}, false)
      g.fillStyle(0x222222, 1).fillRect(1, 6, w - 2, h - 6)
      g.fillStyle(0x3b1b24, 1).fillRect(2, 7, w - 4, h - 8)
      g.fillStyle(0x9b1a0a, 1).fillRect(2, 7, w - 4, 2)
      g.fillStyle(0xe46e33, 1).fillRect(w / 2 - 2, 1, 4, 6)
      g.fillStyle(0xfacb3e, 1).fillRect(w / 2 - 1, 3, 2, 3)
      g.generateTexture(ALTAR_TEX.intact, w, h)
      g.destroy()
    }
    if (!t.exists(ALTAR_TEX.broken)) {
      const g = this.scene.make.graphics({}, false)
      g.fillStyle(0x222222, 1).fillRect(1, 12, w - 2, 10)
      g.fillStyle(0x3b1b24, 1).fillRect(2, 13, w - 4, 8)
      g.lineStyle(1, 0x222222, 1).lineBetween(6, 13, 9, 20)
      g.generateTexture(ALTAR_TEX.broken, w, h)
      g.destroy()
    }
  }
}

/** Brings the wanted items (by key) in and drops the ones gone from `want`. */
function syncMap<T extends { key: string }, S>(map: Map<string, S>, want: readonly T[], make: (t: T) => S, drop: (s: S) => void): void {
  const keys = new Set(want.map((t) => t.key))
  for (const [key, s] of map) {
    if (keys.has(key)) continue
    drop(s)
    map.delete(key)
  }
  for (const t of want) if (!map.has(t.key)) map.set(t.key, make(t))
}
