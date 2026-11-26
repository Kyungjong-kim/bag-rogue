import type Phaser from 'phaser'
import type { DangerZone } from '../../battle/autopilot'
import { STRUCTURE_COINS, structureMaxHp } from '../../battle/camp'
import type { Round } from '../../battle/enemies'
import { footPoint, type Point } from '../../battle/geometry'
import {
  ALTAR_CLOCK, ALTAR_RANGE, ALTAR_SUMMON_MARK, CRACK_BURN, CRACK_HALF_WIDTH, VENT_DAMAGE, VENT_RADIUS, altarSummonPoint, fissureVent, onCrack, stepAltar, ventCycle, ventOffset,
  type AltarClock, type VentPhase,
} from '../../battle/hellGimmicks'
import { altarsIn, cracksIn, lavaIn, ventsIn, type DemonAltar, type FireVent, type LavaCrack, type LavaPool } from '../../battle/hellField'
import { FX_ANIMS } from '../art/gen/fx'
import { HELL_ALTAR, HELL_CRACK_LINES, HELL_LAVA, HELL_VENT } from '../art/custom/hell'
import type { Obstacle } from '../../battle/obstacles'
import { PLAYER_RADIUS } from '../../battle/constants'
import type { StageId } from '../../core/types'
import { DEPTH, entityDepth } from '../depth'
import type { BattleWorld, Enemy } from './world'

/** Gimmicks this far outside the view are live; farther ones are dropped (altars keep their state). */
const SYNC_MARGIN = 192
/** The altar's lit loop (its two fire frames) and its floor sigil, centred on the footprint. */
const ALTAR_ANIM = 'hell_altar'
/** Body radius of an altar as a target. */
const ALTAR_RADIUS = 14

interface AltarSite {
  altar: DemonAltar
  enemy: Enemy | null
  art: Phaser.GameObjects.Image | null
  /** The floor sigil round the altar; it glows red through the summon warning. */
  sigil: Phaser.GameObjects.Image
  glowing: boolean
}

interface AltarState {
  hp: number | null
  broken: boolean
  clock: AltarClock
}

/**
 * Hell gimmicks in battle (hell spec §1-§3): lava pools and rivers (obstacles), lava cracks (feet on one burn the
 * player), fire vents (a fissure cracks open, erupts on everyone inside, cools), demon altars (structures that summon
 * imps). Art: the pixelfx lava, cracks and fissure (`fx_hell_*`) and the hand-drawn altar (`hell_altar_*`, its sigil);
 * `BattleScene` calls `update`, `colliders`, `broken`,
 * `dangerZones`, `softZones` and `clear`.
 */
export class HellGimmicks {
  private readonly pools = new Map<string, { pool: LavaPool; g: Phaser.GameObjects.Sprite }>()
  private readonly cracks = new Map<string, { crack: LavaCrack; g: Phaser.GameObjects.Sprite }>()
  private readonly vents = new Map<string, { vent: FireVent; offset: number; g: Phaser.GameObjects.Image; hit: Set<Enemy | 'player'>; cycle: number }>()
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
    this.makeAnims()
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

  /** The world reports a destroyed altar (already out of its enemy list): keep it broken for the round; returns the wreck. */
  broken(e: Enemy): Phaser.GameObjects.Image | null {
    const key = e.structure?.key
    if (!key) return null
    this.altarStateOf(key).broken = true
    const site = this.altars.get(key)
    const wreck = site ? this.wreck(site.altar) : null
    if (site) {
      this.endGlow(site)
      site.enemy = null
      site.art = wreck
    }
    e.sprite.destroy()
    return wreck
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
      (vent) => ({ vent, offset: ventOffset(vent.key, this.seed), g: this.ventImage(vent), hit: new Set(), cycle: -1 }),
      (s) => s.g.destroy(),
    )
    // no altar in the boss round (spec §3)
    const want = this.round.kind === 'boss' ? [] : altarsIn(rect, this.seed)
    syncMap(this.altars, want, (altar) => this.placeAltar(altar), (s) => this.dropAltar(s))
  }

  // ---------------------------------------------------------------- lava

  /** A lava pool or river stretch: the looping art centred on its body, the loop's start set by its key. */
  private drawPool(pool: LavaPool): Phaser.GameObjects.Sprite {
    return this.loop(HELL_LAVA[pool.art].key, pool.key, pool.x, pool.y)
  }

  /** A walkable crack: its art centred where the burn line was moved to. */
  private drawCrack(crack: LavaCrack): Phaser.GameObjects.Sprite {
    return this.loop(HELL_CRACK_LINES[crack.art].key, crack.key, crack.x, crack.y)
  }

  /** A looping fx sheet on the floor (under the units), pivot from the sheet. */
  private loop(key: string, id: string, x: number, y: number): Phaser.GameObjects.Sprite {
    const fx = FX_ANIMS[key]
    const frames = fx?.frames ?? 1
    const sprite = this.scene.add.sprite(x, y, `${key}_0`).setDepth(DEPTH.puddle)
    if (fx) sprite.setOrigin(fx.pivot[0] / fx.size[0], fx.pivot[1] / fx.size[1]).play({ key, startFrame: keyHash(id) % frames })
    return sprite
  }

  // ---------------------------------------------------------------- vents

  /** Draws the vent's phase; during the eruption everyone inside takes VENT_DAMAGE once per eruption. */
  private tickVent(v: { vent: FireVent; offset: number; g: Phaser.GameObjects.Image; hit: Set<Enemy | 'player'>; cycle: number }, player: Point): void {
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

  /** The vent's art at its pivot (the fissure's centre), on the floor until it erupts. */
  private ventImage(vent: FireVent): Phaser.GameObjects.Image {
    const [w, h] = HELL_VENT.size
    return this.scene.add.image(vent.x, vent.y, `${HELL_VENT.key}_${HELL_VENT.healed}`).setOrigin(HELL_VENT.pivot[0] / w, HELL_VENT.pivot[1] / h).setDepth(DEPTH.coin - 1)
  }

  /**
   * The vent's frame for its phase: the healed scar; the split growing in three steps (the spot shaking); the
   * eruption's three frames over its 0.6 s (standing among the units); cooling.
   */
  private drawVent(g: Phaser.GameObjects.Image, c: Point, phase: VentPhase, k: number): void {
    const step = phase === 'crack1' ? 1 : phase === 'crack2' ? 2 : phase === 'crack3' ? 3 : 0
    const frame =
      phase === 'idle' ? HELL_VENT.healed
        : phase === 'cool' ? HELL_VENT.cool
          : phase === 'erupt' ? (HELL_VENT.erupt[Math.min(2, Math.floor(k * 3))] ?? HELL_VENT.cool)
            : (HELL_VENT.crack[step - 1] ?? HELL_VENT.healed)
    g.setTexture(`${HELL_VENT.key}_${frame}`)
    const shake = step > 0 ? Math.round(Math.sin(this.now * 70) * 0.5 * step) : 0
    g.setPosition(c.x + shake, c.y)
    g.setDepth(phase === 'erupt' ? entityDepth(c.y) : DEPTH.coin - 1)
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
    const sigil = this.scene.add.image(altar.collider.x, altar.collider.y, 'hell_altar_glyph').setDepth(DEPTH.puddle)
    const site: AltarSite = { altar, enemy: null, art: null, sigil, glowing: false }
    const state = this.altarStateOf(altar.key)
    if (state.broken) site.art = this.wreck(altar)
    else {
      const [, h] = HELL_ALTAR.size
      const sprite = this.scene.add.sprite(altar.x, altar.y - h / 2, 'hell_altar_0').setDepth(entityDepth(altar.y)).play({ key: ALTAR_ANIM, startFrame: keyHash(altar.key) % HELL_ALTAR.frames })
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
    site.sigil.destroy()
  }

  private wreck(altar: DemonAltar): Phaser.GameObjects.Image {
    return this.scene.add.image(altar.x, altar.y, 'hell_altar_broken').setOrigin(0.5, 1).setDepth(entityDepth(altar.y))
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
      const p = altarSummonPoint(site.altar, i)
      this.world.summonMark(p, ALTAR_SUMMON_MARK.ms)
      out.add(this.world.spawnEnemy('imp', p.x, p.y))
    }
  }

  /** The warning: the floor sigil round the altar glows red and pulses. */
  private glow(site: AltarSite): void {
    if (site.glowing) return
    site.glowing = true
    site.sigil.setTint(0xff7a5a)
    this.scene.tweens.add({ targets: site.sigil, alpha: 0.45, duration: 150, yoyo: true, repeat: -1 })
  }

  private endGlow(site: AltarSite): void {
    if (!site.glowing) return
    site.glowing = false
    this.scene.tweens.killTweensOf(site.sigil)
    site.sigil.clearTint().setAlpha(1)
  }

  /** The altar's lit loop: its two fire frames. */
  private makeAnims(): void {
    const anims = this.scene.anims
    if (anims.exists(ALTAR_ANIM)) return
    anims.create({ key: ALTAR_ANIM, frames: Array.from({ length: HELL_ALTAR.frames }, (_, i) => ({ key: `hell_altar_${i}` })), frameRate: HELL_ALTAR.fps, repeat: -1 })
  }
}

/** A stable small number from a key, to stagger loops. */
function keyHash(key: string): number {
  let h = 2166136261
  for (let i = 0; i < key.length; i++) h = Math.imul(h ^ key.charCodeAt(i), 16777619)
  return h >>> 0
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
