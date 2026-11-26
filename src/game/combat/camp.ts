import type Phaser from 'phaser'
import { DRUM_HASTE_TIME, DRUM_RADIUS, STRUCTURE_COINS, TENT_SPAWN_RANGE, drumBeat, drumOffset, drumWarnLeft, drumsIn, stepTentSpawn, structureMaxHp, tentsIn, type StructureKind } from '../../battle/camp'
import type { Round } from '../../battle/enemies'
import type { Point } from '../../battle/geometry'
import type { StageId } from '../../core/types'
import { CAMP_DRUM, CAMP_TENT } from '../art/custom/camp'
import { DEPTH, entityDepth } from '../depth'
import type { BattleWorld, Enemy } from './world'

/** The camp's own structures (towers belong to the fortress gimmicks, tombs and candelabrums to the dungeon's). */
type CampKind = Extract<StructureKind, 'tent' | 'drum'>

/** Tents and drums this far outside the view are live (spawning, beating, targetable); farther ones are dropped. */
const SYNC_MARGIN = 192
/** Body radius of a structure as a target (projectile hit range). */
const STRUCTURE_RADIUS: Readonly<Record<CampKind, number>> = { tent: 16, drum: 10 }
/** Goblins stepping out of one tent together stand this far apart (px), just below the doorway. */
const GOBLIN_STEP = 6
const GOBLIN_DROP = 4

const ART = { tent: CAMP_TENT, drum: CAMP_DRUM } as const

/** What a tent or drum keeps for the whole round, even while it is out of range. */
interface SiteState {
  /** HP left (null: untouched, full). */
  hp: number | null
  broken: boolean
  spawnTimer: number
}

/** A tent or drum near the view. */
interface Site {
  kind: CampKind
  key: string
  /** Bottom centre of the sprite. */
  pivot: Point
  /** Footprint centre: drum ring centre, tent range centre. */
  center: Point
  entrance: Point | null
  /** The live target (null when wrecked, or for a boss-round tent, which is only art). */
  enemy: Enemy | null
  /** Wreck or plain art when there is no target. */
  art: Phaser.GameObjects.Image | null
  /** Drum beat warning ring. */
  ring: Phaser.GameObjects.Graphics | null
  /** Drum beat clock offset. */
  offset: number
}

/** Camp tents and war drums in battle (spec §4.1-4.2): static targets, art, goblin spawning, drum beats; state per key for the round. */
export class CampGimmicks {
  private readonly sites = new Map<string, Site>()
  private readonly states = new Map<string, SiteState>()
  /** Goblins each tent has sent out (pruned as they die). */
  private readonly goblins = new Map<string, Set<Enemy>>()
  private prevTime = 0

  constructor(
    private readonly scene: Phaser.Scene,
    private readonly world: BattleWorld,
    private readonly seed: number,
    private readonly stageId: StageId,
    private readonly round: Round,
    /** A drum starts its warning with the player inside its ring (the UI pulses the screen edge). */
    private readonly onDrumWarning: () => void,
  ) {}

  update(dt: number, now: number, player: Point, view: { x: number; y: number; width: number; height: number }): void {
    this.sync(view)
    for (const site of this.sites.values()) {
      if (site.kind === 'tent') this.tickTent(site, dt, player)
      else this.tickDrum(site, now, player)
    }
    this.prevTime = now
  }

  /** The world reports a destroyed tent or drum (already out of its enemy list): keep it wrecked for the round; returns the wreck. */
  broken(e: Enemy): Phaser.GameObjects.Image | null {
    const key = e.structure?.key
    if (!key) return null
    this.stateOf(key).broken = true
    const site = this.sites.get(key)
    const wreck = site ? this.wreck(site) : null
    if (site) {
      this.endBeat(site)
      site.enemy = null
      site.art = wreck
    }
    e.sprite.destroy()
    return wreck
  }

  private stateOf(key: string): SiteState {
    let s = this.states.get(key)
    if (!s) {
      s = { hp: null, broken: false, spawnTimer: 0 }
      this.states.set(key, s)
    }
    return s
  }

  /** Brings tents and drums around the view in, and drops the ones left behind (saving their HP). */
  private sync(view: { x: number; y: number; width: number; height: number }): void {
    const rect = { x: view.x - SYNC_MARGIN, y: view.y - SYNC_MARGIN, w: view.width + 2 * SYNC_MARGIN, h: view.height + 2 * SYNC_MARGIN }
    const want = new Map<string, Omit<Site, 'enemy' | 'art' | 'ring'>>()
    for (const t of tentsIn(rect, this.seed)) want.set(t.key, { kind: 'tent', key: t.key, pivot: { x: t.x, y: t.y }, center: { x: t.collider.x, y: t.collider.y }, entrance: t.entrance, offset: 0 })
    for (const d of drumsIn(rect, this.seed)) want.set(d.key, { kind: 'drum', key: d.key, pivot: { x: d.x, y: d.y }, center: { x: d.collider.x, y: d.collider.y }, entrance: null, offset: drumOffset(d.key, this.seed) })
    for (const [key, site] of this.sites) {
      if (want.has(key)) continue
      this.drop(site)
      this.sites.delete(key)
    }
    for (const [key, w] of want) if (!this.sites.has(key)) this.sites.set(key, this.place(w))
  }

  private place(w: Omit<Site, 'enemy' | 'art' | 'ring'>): Site {
    const site: Site = { ...w, enemy: null, art: null, ring: null }
    const state = this.stateOf(w.key)
    const art = ART[w.kind]
    if (state.broken) site.art = this.wreck(site)
    else if (w.kind === 'tent' && this.round.kind === 'boss') {
      // no tent spawns in the boss round: art and collider only
      site.art = this.scene.add.image(w.pivot.x, w.pivot.y, art.intact.key).setOrigin(0.5, 1).setDepth(entityDepth(w.pivot.y))
    } else {
      const sprite = this.scene.add.sprite(w.pivot.x, w.pivot.y - art.intact.size[1] / 2, art.intact.key).setDepth(entityDepth(w.pivot.y))
      const maxHp = structureMaxHp(w.kind, this.stageId, this.round)
      site.enemy = this.world.addStructure(w.kind, w.key, sprite, state.hp ?? maxHp, maxHp, STRUCTURE_RADIUS[w.kind], STRUCTURE_COINS[w.kind])
    }
    return site
  }

  private wreck(site: Site): Phaser.GameObjects.Image {
    return this.scene.add.image(site.pivot.x, site.pivot.y, ART[site.kind].broken.key).setOrigin(0.5, 1).setDepth(entityDepth(site.pivot.y))
  }

  private drop(site: Site): void {
    if (site.enemy) {
      this.stateOf(site.key).hp = site.enemy.hp
      this.endBeat(site)
      this.world.removeEnemy(site.enemy)
      site.enemy = null
    }
    site.art?.destroy()
    site.art = null
    site.ring?.destroy()
    site.ring = null
  }

  /** While the player is near, a standing tent sends out goblins at its doorway (none in the boss round). */
  private tickTent(site: Site, dt: number, player: Point): void {
    if (!site.enemy || !site.entrance || this.round.kind === 'boss') return
    let out = this.goblins.get(site.key)
    if (!out) {
      out = new Set()
      this.goblins.set(site.key, out)
    }
    for (const g of out) if (g.hp <= 0 || !this.world.enemies.includes(g)) out.delete(g)
    const state = this.stateOf(site.key)
    const near = Math.hypot(player.x - site.center.x, player.y - site.center.y) <= TENT_SPAWN_RANGE
    const step = stepTentSpawn(state.spawnTimer, dt, near, out.size)
    state.spawnTimer = step.timer
    for (let i = 0; i < step.spawn; i++) {
      const dx = (i - (step.spawn - 1) / 2) * GOBLIN_STEP
      out.add(this.world.spawnEnemy('goblin', site.entrance.x + dx, site.entrance.y + GOBLIN_DROP))
    }
  }

  /** A standing drum warns (beat shake, ring, screen edge if the player is inside), then hastes the enemies in its ring. */
  private tickDrum(site: Site, now: number, player: Point): void {
    if (!site.enemy) return
    const warning = drumWarnLeft(now, site.offset) !== null
    if (warning && !site.ring) this.startBeat(site, player)
    if (drumBeat(this.prevTime, now, site.offset)) {
      this.endBeat(site)
      // on the ground layer, so the dust puff stays under the drum and everyone near it
      this.world.playFx('fx_drum_beat', site.center.x, site.center.y, DEPTH.coin - 2)
      this.world.hasteAround(site.center, DRUM_RADIUS, 'drum', now + DRUM_HASTE_TIME)
    } else if (!warning && site.ring) this.endBeat(site)
  }

  private startBeat(site: Site, player: Point): void {
    site.enemy?.sprite.play('camp_drum_beat')
    const g = this.scene.add.graphics().setDepth(DEPTH.coin - 1)
    g.fillStyle(0xe43b44, 0.12).fillCircle(site.center.x, site.center.y, DRUM_RADIUS).lineStyle(2, 0xe43b44, 0.8).strokeCircle(site.center.x, site.center.y, DRUM_RADIUS)
    this.scene.tweens.add({ targets: g, alpha: 0.5, duration: 160, yoyo: true, repeat: -1 })
    site.ring = g
    if (Math.hypot(player.x - site.center.x, player.y - site.center.y) <= DRUM_RADIUS) this.onDrumWarning()
  }

  private endBeat(site: Site): void {
    if (!site.ring) return
    this.scene.tweens.killTweensOf(site.ring)
    site.ring.destroy()
    site.ring = null
    const s = site.enemy?.sprite
    if (s?.active) s.stop().setTexture(CAMP_DRUM.intact.key)
  }
}
