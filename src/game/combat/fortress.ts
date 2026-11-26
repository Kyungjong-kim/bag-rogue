import type Phaser from 'phaser'
import { STRUCTURE_COINS, stepFireBurn, structureMaxHp } from '../../battle/camp'
import type { Round } from '../../battle/enemies'
import { spikesIn, towerHitPoint, towersIn, type SpikePlate } from '../../battle/fortress'
import { structureDamageStage } from '../../battle/structureFeedback'
import {
  OIL_POUR_DAMAGE, OIL_RADIUS, OIL_SLOW, OIL_TICK_DAMAGE, OIL_TOWER_RANGE, OIL_WARN, SPIKE_DAMAGE, SPIKE_ZONE_R, TOWER_AIM, TOWER_ARROW_DAMAGE,
  TOWER_ARROW_RANGE, TOWER_ARROW_SPEED, TOWER_EVERY, TOWER_RANGE, inOilCircle, oilArc, oilDue, oilPool, oilTargets, onPlate, spikeHits, spikeOffset,
  spikePhase, stepTower, towerClock, type OilPool, type SpikePhase, type TowerClock,
} from '../../battle/fortressGimmicks'
import { aimLane, flightLane, type DangerLane, type DangerZone } from '../../battle/autopilot'
import { PLAYER_RADIUS } from '../../battle/constants'
import { footPoint, type Point } from '../../battle/geometry'
import { blockedBy, type Obstacle } from '../../battle/obstacles'
import { inPuddle } from '../../battle/puddles'
import { createRandom, hashSeed } from '../../core/rng'
import { stageDef } from '../../core/data/stages'
import type { StageId } from '../../core/types'
import { FORTRESS_OIL, FORTRESS_SPIKES, FORTRESS_TOWER } from '../art/custom/fortress'
import { TOWER_COLLAPSE } from '../art/custom/towerDamage'
import { DEPTH, entityDepth } from '../depth'
import type { BattleWorld, Enemy } from './world'

/** Texture of a tower arrow in flight (`custom/fortressFx.ts`, faces +x, turned to its heading); it sparks where it stops. */
export const TOWER_ARROW_TEXTURE = 'fortress_arrow'
export const ARROW_HIT_FX = 'fortress_arrow_hit'
/** A tower arrow hits the player within this distance (player radius + arrow 3 px). */
const ARROW_HIT_RADIUS = PLAYER_RADIUS + 3
/** The oil glob a tower throws (4-frame loop along the arc). */
const OIL_GLOB = 'fortress_oil_glob'

/** Towers and spike plates this far outside the view are live; farther ones are dropped (towers keep their state). */
const SYNC_MARGIN = 192
const SPIKE_MARGIN = 64
/** Body radius of a tower as a target. */
const TOWER_TARGET_RADIUS = 12
/** Aim line: thin, red, see-through. */
const AIM_LINE = { width: 1, color: 0xe43b44, alpha: 0.85 }
const WARN_COLOR = 0xe43b44
/** Puddles fade out over their last seconds. */
const OIL_FADE = 0.5

interface TowerState {
  hp: number | null
  broken: boolean
  clock: TowerClock
}

/** The tower's frame per damage stage (`structureDamageStage`). */
const TOWER_FRAMES = [FORTRESS_TOWER.intact.key, 'fortress_tower_d60', 'fortress_tower_d30'] as const

interface TowerSite {
  key: string
  pivot: Point
  /** Footprint centre (range centre, own collider to skip for its arrows). */
  base: Point
  muzzle: Point
  enemy: Enemy | null
  /** The broken tower, or its collapse while it plays. */
  art: Phaser.GameObjects.Image | Phaser.GameObjects.Sprite | null
  /** Damage frame shown (0 intact, 1 below 60 % HP, 2 below 30 %) and hits taken, for the chips' spots. */
  stage: 0 | 1 | 2
  hits: number
  /** Locked aim target and its line while aiming. */
  aimAt: Point | null
  line: Phaser.GameObjects.Graphics | null
}

interface Arrow {
  sprite: Phaser.GameObjects.Image
  vx: number
  vy: number
  traveled: number
  /** The firing tower's collider centre (its own stone does not stop the arrow). */
  own: Point
}

interface Plate {
  plate: SpikePlate
  sprite: Phaser.GameObjects.Sprite
  phase: SpikePhase | null
}

interface OilWarning {
  at: Point
  /** Round time the oil lands. */
  lands: number
  ring: Phaser.GameObjects.Graphics
  glob: Phaser.GameObjects.Sprite | null
  from: Point | null
}

interface OilPuddle {
  pool: OilPool
  sprite: Phaser.GameObjects.Sprite
}

/**
 * Fortress gimmicks in battle (spec §4): arrow towers (static structure targets that aim and shoot), spike plate
 * cycles and hits, boiling oil pours and puddles. Towers keep HP and broken state per key for the round.
 */
export class FortressGimmicks {
  private readonly towers = new Map<string, TowerSite>()
  private readonly towerStates = new Map<string, TowerState>()
  private readonly arrows: Arrow[] = []
  private readonly plates = new Map<string, Plate>()
  /** Spike groups the player stood on while raised last step. */
  private raisedUnder = new Set<string>()
  private readonly warnings: OilWarning[] = []
  private readonly puddles: OilPuddle[] = []
  private burnTimer = 0
  private prevTime = 0
  private readonly rand: () => number
  private readonly hpScale: number

  constructor(
    private readonly scene: Phaser.Scene,
    private readonly world: BattleWorld,
    private readonly seed: number,
    private readonly stageId: StageId,
    private readonly round: Round,
    /** Obstacles near a point (the arrows stop on them). */
    private readonly obstacles: (x: number, y: number, range: number) => readonly Obstacle[],
    /** Hits the player for `raw` damage (armor, i-frames and feedback on the scene's side). */
    private readonly hurtPlayer: (raw: number) => void,
  ) {
    this.rand = createRandom(hashSeed(seed, 0x0f17))
    this.hpScale = stageDef(stageId).hpScale
  }

  update(dt: number, now: number, player: Point, view: { x: number; y: number; width: number; height: number }): void {
    this.syncTowers(view)
    for (const site of this.towers.values()) this.tickTower(site, dt, player)
    this.moveArrows(dt, player)
    this.syncPlates(view)
    this.tickSpikes(now, player)
    this.tickOil(dt, now, player)
    this.prevTime = now
  }

  /** Movement multiplier for the player (oil puddles, tested at the feet). */
  speedMult(player: Point): number {
    return inPuddle(footPoint(player), this.puddles.map((p) => p.pool)) ? OIL_SLOW : 1
  }

  /** Bot: leave rattling or raised plates and oil warning circles. */
  dangerZones(): DangerZone[] {
    const zones: DangerZone[] = []
    for (const p of this.plates.values()) if (p.phase === 'rattle' || p.phase === 'up') zones.push({ x: p.plate.x, y: p.plate.y, r: SPIKE_ZONE_R })
    for (const w of this.warnings) zones.push({ x: w.at.x, y: w.at.y, r: OIL_RADIUS })
    return zones
  }

  /** Bot: tower arrows in flight and a tower's locked aim line (the arrow's whole path, leaving when the aim runs out). */
  dangerLanes(): DangerLane[] {
    const lanes: DangerLane[] = []
    for (const a of this.arrows) lanes.push(flightLane(a.sprite, a.vx, a.vy, TOWER_ARROW_RANGE - a.traveled, ARROW_HIT_RADIUS))
    for (const site of this.towers.values()) {
      if (!site.aimAt) continue
      const d = Math.hypot(site.aimAt.x - site.muzzle.x, site.aimAt.y - site.muzzle.y) || 1
      const left = TOWER_EVERY - this.stateOf(site.key).clock.timer
      lanes.push(aimLane(site.muzzle, { x: (site.aimAt.x - site.muzzle.x) / d, y: (site.aimAt.y - site.muzzle.y) / d }, TOWER_ARROW_RANGE, TOWER_ARROW_SPEED, left, ARROW_HIT_RADIUS))
    }
    return lanes
  }

  /** Bot: drift out of oil puddles. */
  softZones(): DangerZone[] {
    return this.puddles.map((p) => ({ x: p.pool.x, y: p.pool.y, r: p.pool.rx }))
  }

  /** The world reports a destroyed tower (already out of its enemy list): keep it broken for the round. */
  broken(e: Enemy): void {
    const key = e.structure?.key
    if (!key) return
    this.stateOf(key).broken = true
    const site = this.towers.get(key)
    if (site) {
      this.endAim(site)
      site.enemy = null
      site.art = this.collapse(site)
    }
    e.sprite.destroy()
  }

  /** A hit on a tower: stone chips where it landed (on the drum, the side facing `from`). */
  hit(e: Enemy, from: Point): void {
    const site = e.structure ? this.towers.get(e.structure.key) : undefined
    if (!site?.enemy) return
    const p = towerHitPoint(site.pivot, from, site.hits++)
    this.world.playFx('fortress_tower_hit', p.x, p.y, entityDepth(site.pivot.y) + 1)
  }

  /** Round over: arrows, warnings and puddles go (towers and plates stay as art). */
  clear(): void {
    for (const a of this.arrows) a.sprite.destroy()
    this.arrows.length = 0
    for (const site of this.towers.values()) this.endAim(site)
    for (const w of this.warnings) this.dropWarning(w)
    this.warnings.length = 0
    for (const p of this.puddles) p.sprite.destroy()
    this.puddles.length = 0
  }

  // ---------------------------------------------------------------- towers

  private stateOf(key: string): TowerState {
    let s = this.towerStates.get(key)
    if (!s) {
      s = { hp: null, broken: false, clock: towerClock(key, this.seed) }
      this.towerStates.set(key, s)
    }
    return s
  }

  private syncTowers(view: { x: number; y: number; width: number; height: number }): void {
    const rect = { x: view.x - SYNC_MARGIN, y: view.y - SYNC_MARGIN, w: view.width + 2 * SYNC_MARGIN, h: view.height + 2 * SYNC_MARGIN }
    const want = new Map(towersIn(rect, this.seed).map((t) => [t.key, t]))
    for (const [key, site] of this.towers) {
      if (want.has(key)) continue
      this.dropTower(site)
      this.towers.delete(key)
    }
    for (const [key, t] of want) {
      if (this.towers.has(key)) continue
      const site: TowerSite = { key, pivot: { x: t.x, y: t.y }, base: { x: t.collider.x, y: t.collider.y }, muzzle: t.muzzle, enemy: null, art: null, stage: 0, hits: 0, aimAt: null, line: null }
      const state = this.stateOf(key)
      if (state.broken) site.art = this.wreck(site)
      else {
        const [, h] = FORTRESS_TOWER.intact.size
        const sprite = this.scene.add.sprite(t.x, t.y - h / 2, FORTRESS_TOWER.intact.key).setDepth(entityDepth(t.y))
        const maxHp = structureMaxHp('tower', this.stageId, this.round)
        site.enemy = this.world.addStructure('tower', key, sprite, state.hp ?? maxHp, maxHp, TOWER_TARGET_RADIUS, STRUCTURE_COINS.tower)
      }
      this.towers.set(key, site)
    }
  }

  /** The tower falls (TOWER_COLLAPSE, on its own pivot), then the broken tower stays. Collider and targeting are as before. */
  private collapse(site: TowerSite): Phaser.GameObjects.Sprite {
    const c = this.scene.add.sprite(site.pivot.x, site.pivot.y, 'fortress_tower_collapse_0')
      .setOrigin(TOWER_COLLAPSE.pivot[0] / TOWER_COLLAPSE.size[0], TOWER_COLLAPSE.pivot[1] / TOWER_COLLAPSE.size[1])
      .setDepth(entityDepth(site.pivot.y))
    c.once('animationcomplete', () => {
      if (site.art !== c) return
      c.destroy()
      site.art = this.wreck(site)
    })
    return c.play('fortress_tower_collapse')
  }

  private wreck(site: TowerSite): Phaser.GameObjects.Image {
    return this.scene.add.image(site.pivot.x, site.pivot.y, FORTRESS_TOWER.broken.key).setOrigin(0.5, 1).setDepth(entityDepth(site.pivot.y))
  }

  private dropTower(site: TowerSite): void {
    this.endAim(site)
    if (site.enemy) {
      this.stateOf(site.key).hp = site.enemy.hp
      this.world.removeEnemy(site.enemy)
      site.enemy = null
    }
    site.art?.destroy()
    site.art = null
  }

  /** A standing tower aims at the player in range (target locked for TOWER_AIM s), then shoots along the line. */
  private tickTower(site: TowerSite, dt: number, player: Point): void {
    if (!site.enemy) return
    // damage art below 60 % and 30 % HP (same size and pivot as the intact tower)
    const stage = structureDamageStage(site.enemy.hp, site.enemy.stats.maxHp)
    if (stage !== site.stage) {
      site.stage = stage
      site.enemy.sprite.setTexture(TOWER_FRAMES[stage])
    }
    const state = this.stateOf(site.key)
    const inRange = Math.hypot(player.x - site.base.x, player.y - site.base.y) <= TOWER_RANGE
    const step = stepTower(state.clock, dt, inRange)
    state.clock = step.clock
    if (step.aim) {
      site.aimAt = { x: player.x, y: player.y }
      site.line = this.scene.add.graphics().setDepth(DEPTH.projectile - 1)
      site.line.lineStyle(AIM_LINE.width, AIM_LINE.color, AIM_LINE.alpha).lineBetween(site.muzzle.x, site.muzzle.y, site.aimAt.x, site.aimAt.y)
      this.scene.tweens.add({ targets: site.line, alpha: 0.4, duration: (TOWER_AIM * 1000) / 4, yoyo: true, repeat: -1 })
    }
    if (step.fire && site.aimAt) {
      this.shoot(site, site.aimAt)
      this.endAim(site)
    }
  }

  private endAim(site: TowerSite): void {
    site.aimAt = null
    if (!site.line) return
    this.scene.tweens.killTweensOf(site.line)
    site.line.destroy()
    site.line = null
  }

  private shoot(site: TowerSite, at: Point): void {
    const dx = at.x - site.muzzle.x
    const dy = at.y - site.muzzle.y
    const d = Math.hypot(dx, dy) || 1
    const sprite = this.scene.add.image(site.muzzle.x, site.muzzle.y, TOWER_ARROW_TEXTURE).setRotation(Math.atan2(dy, dx)).setDepth(DEPTH.projectile)
    this.arrows.push({ sprite, vx: (dx / d) * TOWER_ARROW_SPEED, vy: (dy / d) * TOWER_ARROW_SPEED, traveled: 0, own: site.base })
  }

  /** Arrows fly straight, hit the player or stop on an obstacle (not their own tower's stone), sparking, or vanish after their range. */
  private moveArrows(dt: number, player: Point): void {
    for (const a of [...this.arrows]) {
      const s = a.sprite
      s.x += a.vx * dt
      s.y += a.vy * dt
      a.traveled += TOWER_ARROW_SPEED * dt
      const gone = a.traveled >= TOWER_ARROW_RANGE
      let hit = false
      if (Math.hypot(player.x - s.x, player.y - s.y) < ARROW_HIT_RADIUS) {
        this.hurtPlayer(TOWER_ARROW_DAMAGE * this.hpScale)
        hit = true
      } else if (!gone) {
        const near = this.obstacles(s.x, s.y, 2).filter((c) => Math.abs(c.x - a.own.x) > 0.5 || Math.abs(c.y - a.own.y) > 0.5)
        hit = blockedBy(s, 1, near)
      }
      if (hit) this.world.playFx(ARROW_HIT_FX, s.x, s.y, DEPTH.weaponFx)
      if (!gone && !hit) continue
      s.destroy()
      this.arrows.splice(this.arrows.indexOf(a), 1)
    }
  }

  // ---------------------------------------------------------------- spikes

  private syncPlates(view: { x: number; y: number; width: number; height: number }): void {
    const plates = spikesIn({ x: view.x - SPIKE_MARGIN, y: view.y - SPIKE_MARGIN, w: view.width + 2 * SPIKE_MARGIN, h: view.height + 2 * SPIKE_MARGIN }, this.seed)
    const live = new Set(plates.map((p) => p.key))
    for (const [key, p] of this.plates) {
      if (live.has(key)) continue
      p.sprite.destroy()
      this.plates.delete(key)
    }
    const [w, h] = FORTRESS_SPIKES.size
    const [px, py] = FORTRESS_SPIKES.pivot
    for (const plate of plates) {
      if (this.plates.has(plate.key)) continue
      const sprite = this.scene.add.sprite(plate.x, plate.y, FORTRESS_SPIKES.down).setOrigin(px / w, py / h).setDepth(DEPTH.puddle)
      this.plates.set(plate.key, { plate, sprite, phase: null })
    }
  }

  /** Plates follow their group's cycle; the player is hit once when spikes rise under them or they step onto raised spikes. */
  private tickSpikes(now: number, player: Point): void {
    const feet = footPoint(player)
    const raised = new Set<string>()
    for (const p of this.plates.values()) {
      const phase = spikePhase(now, spikeOffset(p.plate.group, this.seed))
      if (phase !== p.phase) {
        if (phase === 'rattle') p.sprite.play('fortress_spikes_rattle')
        else p.sprite.stop().setTexture(phase === 'up' ? FORTRESS_SPIKES.up : FORTRESS_SPIKES.down)
        p.phase = phase
      }
      if (phase === 'up' && onPlate(feet, p.plate)) raised.add(p.plate.group)
    }
    for (const group of raised) if (spikeHits(this.raisedUnder.has(group), true)) this.hurtPlayer(SPIKE_DAMAGE * this.hpScale)
    this.raisedUnder = raised
  }

  // ---------------------------------------------------------------- boiling oil

  private tickOil(dt: number, now: number, player: Point): void {
    if (oilDue(this.prevTime, now)) for (const at of oilTargets(player, this.rand)) this.warn(at, now)
    for (const w of [...this.warnings]) {
      if (w.glob && w.from) {
        const t = Math.min(1, 1 - (w.lands - now) / OIL_WARN)
        const p = oilArc(w.from, w.at, t)
        w.glob.setPosition(p.x, p.y)
      }
      if (now < w.lands) continue
      this.dropWarning(w)
      this.warnings.splice(this.warnings.indexOf(w), 1)
      this.pour(w.at, now, player)
    }
    for (const p of [...this.puddles]) {
      const left = p.pool.until - now
      if (left > 0) {
        p.sprite.setAlpha(Math.min(1, left / OIL_FADE))
        continue
      }
      p.sprite.destroy()
      this.puddles.splice(this.puddles.indexOf(p), 1)
    }
    const step = stepFireBurn(this.burnTimer, dt, inPuddle(footPoint(player), this.puddles.map((p) => p.pool)))
    this.burnTimer = step.timer
    for (let i = 0; i < step.ticks; i++) this.hurtPlayer(OIL_TICK_DAMAGE * this.hpScale)
  }

  /** Warning circle at `at` for OIL_WARN s; the nearest standing tower in range throws the glob (looping sprite on the arc). */
  private warn(at: Point, now: number): void {
    const ring = this.scene.add.graphics().setDepth(DEPTH.coin - 1)
    ring.fillStyle(WARN_COLOR, 0.15).fillCircle(at.x, at.y, OIL_RADIUS).lineStyle(1, WARN_COLOR, 0.8).strokeCircle(at.x, at.y, OIL_RADIUS)
    this.scene.tweens.add({ targets: ring, alpha: 0.5, duration: 140, yoyo: true, repeat: -1 })
    let from: Point | null = null
    let best = OIL_TOWER_RANGE
    for (const site of this.towers.values()) {
      const d = Math.hypot(site.base.x - at.x, site.base.y - at.y)
      if (!site.enemy || d > best) continue
      best = d
      from = site.muzzle
    }
    const glob = from ? this.scene.add.sprite(from.x, from.y, `${OIL_GLOB}_0`).setDepth(DEPTH.projectile).play(OIL_GLOB) : null
    this.warnings.push({ at, lands: now + OIL_WARN, ring, glob, from })
  }

  private dropWarning(w: OilWarning): void {
    this.scene.tweens.killTweensOf(w.ring)
    w.ring.destroy()
    w.glob?.destroy()
  }

  /** The oil lands: splash one-shot, a hit if the player is in the circle, then the looping puddle for its time. */
  private pour(at: Point, now: number, player: Point): void {
    const { pour, pool } = FORTRESS_OIL
    // the puddle hurts and slows from the pour on, but shows once the splash (which ends as the full pool) is done
    const sprite = this.scene.add.sprite(at.x, at.y, 'fortress_oil_0').setOrigin(pool.center[0] / pool.size[0], pool.center[1] / pool.size[1]).setDepth(DEPTH.puddle).setVisible(false)
    sprite.play({ key: 'fortress_oil', startFrame: Math.floor(this.rand() * pool.frames) })
    const splash = this.scene.add.sprite(at.x, at.y, 'fortress_oil_pour_0').setOrigin(pour.pivot[0] / pour.size[0], pour.pivot[1] / pour.size[1]).setDepth(entityDepth(at.y))
    splash.once('animationcomplete', () => {
      splash.destroy()
      if (sprite.active) sprite.setVisible(true)
    })
    splash.play('fortress_oil_pour')
    if (inOilCircle(player, at)) this.hurtPlayer(OIL_POUR_DAMAGE * this.hpScale)
    this.puddles.push({ pool: oilPool(at, now), sprite })
  }
}
