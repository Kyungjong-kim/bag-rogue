import type Phaser from 'phaser'
import { STRUCTURE_COINS, structureMaxHp } from '../../battle/camp'
import { candlesIn, chestsIn } from '../../battle/dungeon'
import {
  CHEST_GEM_VALUE, CHEST_GOLD_COINS, CHEST_OPEN_TIME, TOMB_CLOCK, TOMB_RANGE, TOMB_WARN, admitChests, chestOpens, chestOutcome, curseMult,
  stepTomb, type ChestOutcome, type TombClock,
} from '../../battle/dungeonGimmicks'
import type { Round } from '../../battle/enemies'
import { tombsIn } from '../../battle/fieldDeco'
import { footPoint, type Point } from '../../battle/geometry'
import { obstacleExtent, type RectObstacle } from '../../battle/obstacles'
import type { StageId } from '../../core/types'
import { DUNGEON_CANDLES, DUNGEON_PROPS, DUNGEON_TOMBS } from '../art/custom/dungeon'
import { DEPTH, entityDepth } from '../depth'
import type { BattleWorld, Enemy } from './world'

/** Tombs and candle rings this far outside the view are live (raising, targetable); farther ones are dropped. */
const SYNC_MARGIN = 192
/** A chest candidate is placed once its collider comes this close to the view (just off screen, so it never pops in). */
const CHEST_ADMIT_MARGIN = 24
/** Body radius of a structure as a target (projectile hit range). */
const TOMB_RADIUS: Readonly<Record<string, number>> = { tombstone: 8, coffin: 12 }
const CANDELABRUM_RADIUS = 8
/** A raised skeleton steps out this far below the tomb's footprint. */
const RISE_DROP = 6
/** Gold coins pop out to these offsets in front of the chest; the gem to the middle one. */
const COIN_SPREAD = [-7, 0, 7] as const
const LOOT_DROP = 9
/**
 * Gem pickup texture. No gem icon is converted from the item packs yet, so a placeholder is drawn here (0x72 colours)
 * unless a sprite with this key already exists; character design can replace it by adding `dungeon_gem` to the art.
 */
export const GEM_TEXTURE = 'dungeon_gem'
/** Bone-warning colours: ground crack, bone tips (0x72 `#222222`, skeleton white). */
const CRACK = 0x222222
const BONE = 0xdeeed6

type ChestPhase = 'closed' | 'opening' | 'open' | 'gone'

/** One of the round's few chests (it lives for the whole round once placed). */
interface ChestSite {
  key: string
  pivot: Point
  /** Box centre: the opening range and where the loot or mimic comes from. */
  box: Point
  collider: RectObstacle | null
  sprite: Phaser.GameObjects.Sprite | null
  phase: ChestPhase
  outcome: ChestOutcome
  /** Seconds of opening animation left. */
  openLeft: number
}

interface TombState {
  hp: number | null
  broken: boolean
  clock: TombClock
}

interface TombSite {
  key: string
  kind: string
  pivot: Point
  /** Footprint centre: the range centre. */
  center: Point
  /** Where skeletons rise. */
  rise: Point
  /** The live target (null when broken, or in the boss round, when the tomb is only art). */
  enemy: Enemy | null
  art: Phaser.GameObjects.Image | Phaser.GameObjects.Sprite | null
  warning: Phaser.GameObjects.Graphics | null
}

interface RingState {
  hp: number | null
  broken: boolean
}

interface RingSite {
  key: string
  /** Ring centre = the candelabrum's pivot. */
  center: Point
  candlePoints: Point[]
  enemy: Enemy | null
  art: Phaser.GameObjects.Image | null
  candles: (Phaser.GameObjects.Image | Phaser.GameObjects.Sprite)[]
}

/** Small deterministic string hash (FNV-1a): start frames of the loops. */
function keyHash(key: string): number {
  let h = 0x811c9dc5
  for (let i = 0; i < key.length; i++) h = Math.imul(h ^ key.charCodeAt(i), 0x01000193)
  return h >>> 0
}

/**
 * Dungeon gimmicks in battle (spec §1-§3): the round's treasure chests (gold, mimic or gem), living tombs (structure
 * targets that raise skeletons), cursed candle rings (structure targets; enemies inside a lit ring take less damage).
 * Chests, tombs and rings keep their state per key for the round.
 */
export class DungeonGimmicks {
  /** Placed chests in the order they came into view (at most CHEST_PER_ROUND). */
  private readonly chests = new Map<string, ChestSite>()
  private readonly tombs = new Map<string, TombSite>()
  private readonly tombStates = new Map<string, TombState>()
  /** Skeletons each tomb has raised (pruned as they die). */
  private readonly raised = new Map<string, Set<Enemy>>()
  private readonly rings = new Map<string, RingSite>()
  private readonly ringStates = new Map<string, RingState>()
  /** Centres of the lit rings around the view, refreshed each update. */
  private lit: Point[] = []

  constructor(
    private readonly scene: Phaser.Scene,
    private readonly world: BattleWorld,
    private readonly seed: number,
    private readonly stageId: StageId,
    private readonly round: Round,
  ) {
    if (!scene.textures.exists(GEM_TEXTURE)) {
      // placeholder gem, 9×9: outlined diamond, light facet top-left, one white glint
      const g = scene.make.graphics({}, false)
      const row = (y: number, x0: number, x1: number, color: number): void => {
        g.fillStyle(color).fillRect(x0, y, x1 - x0 + 1, 1)
      }
      for (let y = 0; y < 9; y++) row(y, Math.abs(4 - y), 8 - Math.abs(4 - y), CRACK)
      for (let y = 1; y < 8; y++) row(y, 1 + Math.abs(4 - y), 7 - Math.abs(4 - y), 0x3978a8)
      for (let y = 1; y < 5; y++) row(y, 1 + Math.abs(4 - y), 4, 0x73eff7)
      g.fillStyle(0xffffff).fillRect(3, 3, 1, 1)
      g.generateTexture(GEM_TEXTURE, 9, 9)
      g.destroy()
    }
  }

  update(dt: number, player: Point, view: { x: number; y: number; width: number; height: number }): void {
    if (this.round.kind !== 'boss') this.admitChests(view)
    for (const c of this.chests.values()) this.tickChest(c, dt, player)
    const rect = { x: view.x - SYNC_MARGIN, y: view.y - SYNC_MARGIN, w: view.width + 2 * SYNC_MARGIN, h: view.height + 2 * SYNC_MARGIN }
    this.syncTombs(rect)
    for (const site of this.tombs.values()) this.tickTomb(site, dt, player)
    this.syncRings(rect)
    this.lit = [...this.rings.values()].filter((r) => r.enemy).map((r) => r.center)
  }

  /** Colliders of the placed, unopened-or-emptied chests near a point (a mimic takes its chest's away). */
  chestColliders(x: number, y: number, range: number): RectObstacle[] {
    const out: RectObstacle[] = []
    for (const c of this.chests.values()) {
      const k = c.collider
      if (k && Math.abs(k.x - x) <= range + k.hw && Math.abs(k.y - y) <= range + k.hh) out.push(k)
    }
    return out
  }

  /** Damage multiplier for an enemy (structures are never cursed): less inside a lit candle ring. */
  damageMult(e: Enemy): number {
    if (e.structure || this.lit.length === 0) return 1
    return curseMult(e.sprite, this.lit)
  }

  /** The world reports a destroyed tomb or candelabrum (already out of its enemy list): keep it broken for the round. */
  broken(e: Enemy): void {
    const s = e.structure
    if (!s) return
    if (s.kind === 'tomb') {
      this.tombStateOf(s.key).broken = true
      const site = this.tombs.get(s.key)
      if (site) {
        this.endWarning(site)
        site.enemy = null
        site.art = this.tombWreck(site)
      }
    } else if (s.kind === 'candelabrum') {
      this.ringStateOf(s.key).broken = true
      const site = this.rings.get(s.key)
      if (site) {
        site.enemy = null
        this.snuff(site)
      }
      this.lit = [...this.rings.values()].filter((r) => r.enemy).map((r) => r.center)
    }
    e.sprite.destroy()
  }

  /** Round over: tomb warnings go (chests, tombs and rings stay as art). */
  clear(): void {
    for (const site of this.tombs.values()) this.endWarning(site)
  }

  // ---------------------------------------------------------------- chests

  /** Places the first candidates to come into view, up to the round's limit; later ones are never drawn. */
  private admitChests(view: { x: number; y: number; width: number; height: number }): void {
    const seen = chestsIn({ x: view.x - CHEST_ADMIT_MARGIN, y: view.y - CHEST_ADMIT_MARGIN, w: view.width + 2 * CHEST_ADMIT_MARGIN, h: view.height + 2 * CHEST_ADMIT_MARGIN }, this.seed)
    if (seen.length === 0) return
    const keys = admitChests([...this.chests.keys()], seen.map((c) => c.key))
    for (const c of seen) {
      if (this.chests.has(c.key) || !keys.includes(c.key)) continue
      const sprite = this.scene.add.sprite(c.x, c.y, 'chest_full_open_anim_f0').setOrigin(0.5, 1).setDepth(entityDepth(c.y))
      this.chests.set(c.key, {
        key: c.key, pivot: { x: c.x, y: c.y }, box: { x: c.collider.x, y: c.collider.y }, collider: { ...c.collider }, sprite,
        phase: 'closed', outcome: chestOutcome(c.key, this.seed), openLeft: 0,
      })
    }
  }

  private tickChest(c: ChestSite, dt: number, player: Point): void {
    if (c.phase === 'closed') {
      if (!chestOpens(footPoint(player), c.box)) return
      c.phase = 'opening'
      c.openLeft = CHEST_OPEN_TIME
      c.sprite?.play(c.outcome === 'mimic' ? 'chest_mimic_open' : 'chest_full_open_anim')
      return
    }
    if (c.phase !== 'opening') return
    c.openLeft -= dt
    if (c.openLeft > 0) return
    if (c.outcome === 'mimic') {
      // the chest itself comes alive: its art and collider go, the mimic hops off from the box
      c.phase = 'gone'
      c.sprite?.destroy()
      c.sprite = null
      c.collider = null
      this.world.spawnEnemy('mimic', c.box.x, c.pivot.y - 8)
      return
    }
    c.phase = 'open'
    c.sprite?.stop().setTexture('chest_empty_open_anim_f2')
    if (c.outcome === 'gold') {
      for (const dx of COIN_SPREAD.slice(0, CHEST_GOLD_COINS)) this.popLoot(c, dx, 1, null)
    } else {
      const gem = this.popLoot(c, 0, CHEST_GEM_VALUE, GEM_TEXTURE)
      // the rarest prize twinkles until picked up
      this.scene.tweens.add({ targets: gem, scale: 1.25, alpha: 0.75, duration: 260, yoyo: true, repeat: -1, delay: 200 })
    }
  }

  /** A pickup hops out of the chest to just in front of it. */
  private popLoot(c: ChestSite, dx: number, value: number, texture: string | null): Phaser.GameObjects.Sprite {
    const sprite = this.world.dropLoot(c.box.x, c.box.y, value, texture)
    this.scene.tweens.add({ targets: sprite, x: c.box.x + dx, y: c.pivot.y + LOOT_DROP, duration: 200, ease: 'Quad.easeOut' })
    return sprite
  }

  // ---------------------------------------------------------------- living tombs

  private tombStateOf(key: string): TombState {
    let s = this.tombStates.get(key)
    if (!s) {
      s = { hp: null, broken: false, clock: TOMB_CLOCK }
      this.tombStates.set(key, s)
    }
    return s
  }

  private syncTombs(rect: { x: number; y: number; w: number; h: number }): void {
    const want = new Map(tombsIn(rect, this.seed).map((t) => [t.key, t]))
    for (const [key, site] of this.tombs) {
      if (want.has(key)) continue
      this.dropTomb(site)
      this.tombs.delete(key)
    }
    for (const [key, t] of want) {
      if (this.tombs.has(key)) continue
      const { hy } = obstacleExtent(t.collider)
      const site: TombSite = {
        key, kind: t.kind, pivot: { x: t.x, y: t.y }, center: { x: t.collider.x, y: t.collider.y }, rise: { x: t.collider.x, y: t.collider.y + hy + RISE_DROP },
        enemy: null, art: null, warning: null,
      }
      const state = this.tombStateOf(key)
      const glow = `dungeon_tomb_${t.kind}`
      if (state.broken) site.art = this.tombWreck(site)
      else if (this.round.kind === 'boss') {
        // no tomb rises in the boss round: glowing art and collider only
        site.art = this.scene.add.sprite(t.x, t.y, `${glow}_0`).setOrigin(0.5, 1).setDepth(entityDepth(t.y)).play({ key: glow, startFrame: keyHash(key) % DUNGEON_TOMBS.frames })
      } else {
        const h = DUNGEON_PROPS[t.kind as keyof typeof DUNGEON_PROPS].size[1]
        const sprite = this.scene.add.sprite(t.x, t.y - h / 2, `${glow}_0`).setDepth(entityDepth(t.y)).play({ key: glow, startFrame: keyHash(key) % DUNGEON_TOMBS.frames })
        const maxHp = structureMaxHp('tomb', this.stageId, this.round)
        site.enemy = this.world.addStructure('tomb', key, sprite, state.hp ?? maxHp, maxHp, TOMB_RADIUS[t.kind] ?? 8, STRUCTURE_COINS.tomb)
      }
      this.tombs.set(key, site)
    }
  }

  private tombWreck(site: TombSite): Phaser.GameObjects.Image {
    return this.scene.add.image(site.pivot.x, site.pivot.y, `dungeon_tomb_${site.kind}_broken`).setOrigin(0.5, 1).setDepth(entityDepth(site.pivot.y))
  }

  private dropTomb(site: TombSite): void {
    this.endWarning(site)
    if (site.enemy) {
      this.tombStateOf(site.key).hp = site.enemy.hp
      this.world.removeEnemy(site.enemy)
      site.enemy = null
    }
    site.art?.destroy()
    site.art = null
  }

  /** While the player is near, a standing tomb warns (bones push up through a crack), then raises a skeleton. */
  private tickTomb(site: TombSite, dt: number, player: Point): void {
    if (!site.enemy) return
    let out = this.raised.get(site.key)
    if (!out) {
      out = new Set()
      this.raised.set(site.key, out)
    }
    for (const s of out) if (s.hp <= 0 || !this.world.enemies.includes(s)) out.delete(s)
    const state = this.tombStateOf(site.key)
    const near = Math.hypot(player.x - site.center.x, player.y - site.center.y) <= TOMB_RANGE
    const step = stepTomb(state.clock, dt, near, out.size)
    state.clock = step.clock
    // a tomb synced back in mid-warning (its tell went with it) shows the tell again
    if (step.warn || state.clock.warning) this.startWarning(site)
    if (!state.clock.warning) this.endWarning(site)
    if (step.raise) {
      this.world.playFx('fx_death_poof', site.rise.x, site.rise.y - 6, DEPTH.weaponFx)
      out.add(this.world.spawnEnemy('skeleton', site.rise.x, site.rise.y - 6))
    }
  }

  /** Placeholder tell until the skeleton king's bone-hand art lands: a ground crack with bone tips pushing up. */
  private startWarning(site: TombSite): void {
    if (site.warning) return
    const g = this.scene.add.graphics({ x: site.rise.x, y: site.rise.y }).setDepth(DEPTH.coin - 1)
    g.lineStyle(1, CRACK, 0.9)
    g.lineBetween(-7, 0, -2, -1).lineBetween(-2, -1, 2, 1).lineBetween(2, 1, 7, 0).lineBetween(-2, -1, -4, 2).lineBetween(2, 1, 4, -2)
    g.fillStyle(BONE, 1).fillRect(-5, -3, 1, 3).fillRect(-1, -4, 1, 4).fillRect(3, -3, 1, 3).fillRect(-6, -4, 2, 1).fillRect(-2, -5, 2, 1).fillRect(3, -4, 2, 1)
    g.setScale(1, 0.3)
    this.scene.tweens.add({ targets: g, scaleY: 1, duration: TOMB_WARN * 1000, ease: 'Quad.easeOut' })
    this.scene.tweens.add({ targets: g, alpha: 0.55, duration: 90, yoyo: true, repeat: -1 })
    site.warning = g
  }

  private endWarning(site: TombSite): void {
    if (!site.warning) return
    this.scene.tweens.killTweensOf(site.warning)
    site.warning.destroy()
    site.warning = null
  }

  // ---------------------------------------------------------------- cursed candle rings

  private ringStateOf(key: string): RingState {
    let s = this.ringStates.get(key)
    if (!s) {
      s = { hp: null, broken: false }
      this.ringStates.set(key, s)
    }
    return s
  }

  private syncRings(rect: { x: number; y: number; w: number; h: number }): void {
    const want = new Map(candlesIn(rect, this.seed).map((q) => [q.key, q]))
    for (const [key, site] of this.rings) {
      if (want.has(key)) continue
      this.dropRing(site)
      this.rings.delete(key)
    }
    for (const [key, q] of want) {
      if (this.rings.has(key)) continue
      const site: RingSite = { key, center: { x: q.x, y: q.y }, candlePoints: q.candles, enemy: null, art: null, candles: [] }
      if (this.ringStateOf(key).broken) this.snuff(site)
      else this.light(site)
      this.rings.set(key, site)
    }
  }

  /** A standing candelabrum (a structure target) and its lit floor candles. */
  private light(site: RingSite): void {
    const { x, y } = site.center
    const h = DUNGEON_CANDLES.candelabrum.size[1]
    const sprite = this.scene.add.sprite(x, y - h / 2, 'dungeon_candelabrum_0').setDepth(entityDepth(y)).play('dungeon_candelabrum')
    const maxHp = structureMaxHp('candelabrum', this.stageId, this.round)
    site.enemy = this.world.addStructure('candelabrum', site.key, sprite, this.ringStateOf(site.key).hp ?? maxHp, maxHp, CANDELABRUM_RADIUS, STRUCTURE_COINS.candelabrum)
    site.candles = site.candlePoints.map((c, i) =>
      this.scene.add.sprite(c.x, c.y, 'dungeon_ring_candle_0').setOrigin(0.5, 1).setDepth(entityDepth(c.y)).play({ key: 'dungeon_ring_candle', startFrame: (keyHash(site.key) + i) % DUNGEON_CANDLES.frames }),
    )
  }

  /** The broken candelabrum and its candles, snuffed out. */
  private snuff(site: RingSite): void {
    for (const c of site.candles) c.destroy()
    const { x, y } = site.center
    site.art?.destroy()
    site.art = this.scene.add.image(x, y, 'dungeon_candelabrum_out').setOrigin(0.5, 1).setDepth(entityDepth(y))
    site.candles = site.candlePoints.map((c) => this.scene.add.image(c.x, c.y, 'dungeon_ring_candle_out').setOrigin(0.5, 1).setDepth(entityDepth(c.y)))
  }

  private dropRing(site: RingSite): void {
    if (site.enemy) {
      this.ringStateOf(site.key).hp = site.enemy.hp
      this.world.removeEnemy(site.enemy)
      site.enemy = null
    }
    site.art?.destroy()
    site.art = null
    for (const c of site.candles) c.destroy()
    site.candles = []
  }
}
