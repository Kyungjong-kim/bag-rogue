import type Phaser from 'phaser'
import { STRUCTURE_COINS, structureMaxHp } from '../../battle/camp'
import { candlesIn, chestsIn } from '../../battle/dungeon'
import { edgeArrow } from '../../battle/field'
import {
  CHEST_ARROW_RANGE, CHEST_GEM_VALUE, CHEST_GLINT_STAGGER, CHEST_SHINE, CHEST_GOLD_COINS, CHEST_OPEN_TIME, TOMB_CLOCK, TOMB_RANGE, admitChests, chestGlint, chestOpens,
  chestOutcome, curseMult, glyphClock, glyphPulse, stepTomb, type ChestOutcome, type GlyphClock, type TombClock,
} from '../../battle/dungeonGimmicks'
import type { Round } from '../../battle/enemies'
import { tombsIn } from '../../battle/fieldDeco'
import { footPoint, type Point } from '../../battle/geometry'
import { obstacleExtent, type RectObstacle } from '../../battle/obstacles'
import type { StageId } from '../../core/types'
import { DUNGEON_CANDLES, DUNGEON_GLYPH_SLICES, DUNGEON_PROPS, DUNGEON_TOMBS } from '../art/custom/dungeon'
import { DEPTH, entityDepth } from '../depth'
import { drawEdgeArrow, edgeArrowAlpha } from './marker'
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
/** Gem pickup texture (`custom/dungeonUnits.ts`) and its sparkle loop (`createAnimations`). */
export const GEM_TEXTURE = 'dungeon_gem'
const GEM_SPARKLE = 'dungeon_gem_sparkle'
/** Tomb warning: a bone hand (18×22, pivot 9, 19) claws up out of the floor where the skeleton will stand. */
const TOMB_HAND_ORIGIN = [9 / 18, 19 / 22] as const

/** Glint spot on a closed chest's lid, from its pivot (bottom centre), and the glint's arm length. */
/** Glint stars on a closed chest (from its pivot, the bottom centre of the 16×16 art), in the order they light up. */
const GLINT_STARS = [{ dx: 4, dy: -11 }, { dx: -4, dy: -8 }, { dx: 1, dy: -5 }] as const
const GLINT_ARM = 3
/** Off-screen chest candidates are looked up this often (s). */
const CHEST_LOOKUP_EVERY = 0.25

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
  /** White copy of the closed chest's art, faded in and out with its glint. */
  shine: Phaser.GameObjects.Image | null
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
  warning: Phaser.GameObjects.Sprite | null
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
  /** The glyph's pulse light in its 12 slices, over the floor glyph while the ring is lit (none once broken). */
  glow: Phaser.GameObjects.Image[]
  clock: GlyphClock
}

/** The pulse light sits just over the floor (the glyph is baked into the floor chunks), under puddles and entities. */
const GLOW_DEPTH = DEPTH.floor + 1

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
  /** Chest glints and edge arrows, redrawn each update; round time for the glint; the nearby closed chests to point at. */
  private marks: Phaser.GameObjects.Graphics | null = null
  private time = 0
  private lookupLeft = 0
  private pointAt: Point[] = []

  constructor(
    private readonly scene: Phaser.Scene,
    private readonly world: BattleWorld,
    private readonly seed: number,
    private readonly stageId: StageId,
    private readonly round: Round,
  ) {}

  update(dt: number, player: Point, view: { x: number; y: number; width: number; height: number }): void {
    if (this.round.kind !== 'boss') this.admitChests(view)
    for (const c of this.chests.values()) this.tickChest(c, dt, player)
    this.markChests(dt, player, view)
    const rect = { x: view.x - SYNC_MARGIN, y: view.y - SYNC_MARGIN, w: view.width + 2 * SYNC_MARGIN, h: view.height + 2 * SYNC_MARGIN }
    this.syncTombs(rect)
    for (const site of this.tombs.values()) this.tickTomb(site, dt, player)
    this.syncRings(rect)
    this.lit = [...this.rings.values()].filter((r) => r.enemy).map((r) => r.center)
    for (const site of this.rings.values()) this.pulseGlyph(site)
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

  /**
   * The world reports a destroyed tomb or candelabrum (already out of its enemy list): keep it broken for the round.
   * Returns the wreck (the world shows it once the collapse has played).
   */
  broken(e: Enemy): Phaser.GameObjects.Image | null {
    const s = e.structure
    let wreck: Phaser.GameObjects.Image | null = null
    if (!s) return null
    if (s.kind === 'tomb') {
      this.tombStateOf(s.key).broken = true
      const site = this.tombs.get(s.key)
      if (site) {
        this.endWarning(site)
        site.enemy = null
        site.art = wreck = this.tombWreck(site)
      }
    } else if (s.kind === 'candelabrum') {
      this.ringStateOf(s.key).broken = true
      const site = this.rings.get(s.key)
      if (site) {
        site.enemy = null
        this.snuff(site)
        wreck = site.art
      }
      this.lit = [...this.rings.values()].filter((r) => r.enemy).map((r) => r.center)
    }
    e.sprite.destroy()
    return wreck
  }

  /** Round over: tomb warnings go (chests, tombs and rings stay as art). */
  clear(): void {
    this.marks?.clear()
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
      // an additive copy on exactly the same spot and origin brightens the colours; the dark outline stays dark (QA result 14: a white fill read as a ghost)
      const shine = this.scene.add.image(sprite.x, sprite.y, sprite.texture.key, sprite.frame.name).setOrigin(sprite.originX, sprite.originY).setDepth(sprite.depth + 0.1).setBlendMode('ADD').setAlpha(0)
      this.chests.set(c.key, {
        key: c.key, pivot: { x: c.x, y: c.y }, box: { x: c.collider.x, y: c.collider.y }, collider: { ...c.collider }, sprite,
        phase: 'closed', outcome: chestOutcome(c.key, this.seed), openLeft: 0, shine,
      })
    }
  }

  /**
   * Closed chests glint now and then; the ones within CHEST_ARROW_RANGE that are off screen get a gold arrow at the view
   * edge: placed closed chests, plus the candidates that would be placed next (the 2-per-round cap is kept).
   */
  private markChests(dt: number, player: Point, view: { x: number; y: number; width: number; height: number }): void {
    this.time += dt
    this.marks ??= this.scene.add.graphics().setDepth(DEPTH.text - 1)
    const g = this.marks.clear()
    this.lookupLeft -= dt
    if (this.lookupLeft <= 0) {
      this.lookupLeft = CHEST_LOOKUP_EVERY
      const near = (p: Point) => Math.hypot(p.x - player.x, p.y - player.y) <= CHEST_ARROW_RANGE
      const placed = [...this.chests.values()].filter((c) => c.phase === 'closed' && near(c.pivot)).map((c) => c.pivot)
      let next: Point[] = []
      if (this.round.kind !== 'boss') {
        const r = CHEST_ARROW_RANGE
        const cands = chestsIn({ x: player.x - r, y: player.y - r, w: 2 * r, h: 2 * r }, this.seed)
          .filter((c) => !this.chests.has(c.key) && near(c))
          .sort((a, b) => Math.hypot(a.x - player.x, a.y - player.y) - Math.hypot(b.x - player.x, b.y - player.y))
        const keys = admitChests([...this.chests.keys()], cands.map((c) => c.key))
        next = cands.filter((c) => keys.includes(c.key))
      }
      this.pointAt = [...placed, ...next]
    }
    for (const c of this.chests.values()) {
      if (c.phase !== 'closed') continue
      // the whole chest brightens with the first star (a white copy of its art on top), then 2-3 stars light up in turn
      c.shine?.setAlpha(CHEST_SHINE * chestGlint(this.time, c.key, this.seed))
      GLINT_STARS.forEach((star, i) => {
        const k = chestGlint(this.time - i * CHEST_GLINT_STAGGER, c.key, this.seed)
        if (k <= 0) return
        const x = c.pivot.x + star.dx
        const y = c.pivot.y + star.dy
        const a = Math.round(GLINT_ARM * k)
        g.fillStyle(0xffcc68, k).fillRect(x - a, y, 2 * a + 1, 1).fillRect(x, y - a, 1, 2 * a + 1)
        g.fillStyle(0xfdf7ed, k).fillRect(x, y, 1, 1)
      })
    }
    for (const p of this.pointAt) {
      const at = edgeArrow(view, p)
      if (at) drawEdgeArrow(g, at, edgeArrowAlpha(this.time))
    }
  }

  private tickChest(c: ChestSite, dt: number, player: Point): void {
    if (c.phase === 'closed') {
      if (!chestOpens(footPoint(player), c.box)) return
      c.phase = 'opening'
      c.openLeft = CHEST_OPEN_TIME
      c.shine?.destroy()
      c.shine = null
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
      // the rarest prize sparkles until picked up
      gem.play(GEM_SPARKLE)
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

  /** The tell: a bone hand (the skeleton king's legion art) claws up where the skeleton will stand (0-2 once, then 2-3 loops). */
  private startWarning(site: TombSite): void {
    if (site.warning) return
    const hand = this.scene.add.sprite(site.rise.x, site.rise.y, 'bone_hand_0').setOrigin(TOMB_HAND_ORIGIN[0], TOMB_HAND_ORIGIN[1]).setDepth(entityDepth(site.rise.y)).play('bone_hand')
    hand.chain('bone_hand_loop')
    site.warning = hand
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
      const site: RingSite = { key, center: { x: q.x, y: q.y }, candlePoints: q.candles, enemy: null, art: null, candles: [], glow: [], clock: glyphClock(this.seed, key) }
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
    site.glow = Array.from({ length: DUNGEON_GLYPH_SLICES }, (_, i) => this.scene.add.image(x, y, `dungeon_glyph_ring_glow_${i}`).setDepth(GLOW_DEPTH).setAlpha(0))
    this.pulseGlyph(site)
  }

  /** The lit ring's glyph light (spec §3 「문양 맥동」): each slice's alpha from the ring's own seeded pulse. */
  private pulseGlyph(site: RingSite): void {
    if (site.glow.length === 0) return
    const alpha = glyphPulse(this.time, site.clock)
    site.glow.forEach((g, i) => g.setAlpha(alpha[i] ?? 0))
  }

  private dropGlow(site: RingSite): void {
    for (const g of site.glow) g.destroy()
    site.glow = []
  }

  /** The broken candelabrum and its candles, snuffed out. */
  private snuff(site: RingSite): void {
    for (const c of site.candles) c.destroy()
    this.dropGlow(site)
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
    this.dropGlow(site)
  }
}
