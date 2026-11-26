import Phaser from 'phaser'
import { autopilotMove, shortestWeaponReach } from '../../battle/autopilot'
import { bossIntroLeft, bossTimeLeft } from '../../battle/bossClock'
import { TONGUE_PULL_TIME, pullPosition } from '../../battle/bossAi'
import { footPoint, type Point } from '../../battle/geometry'
import { BOSS_ENTRY_MARGIN, CAMERA_ZOOM, PLAYER_RADIUS } from '../../battle/constants'
import { edgeArrow, pointOutside } from '../../battle/field'
import { GATE_DEBRIS, GATE_DELAY, GATE_FLOOR_TONES, GATE_THUMP_RING, gateArt, gateCrackFrame, gateDebrisFrame, GATE_PULL, GATE_FADE, GATE_RADIUS, GATE_RISE, gateDebris, gateEntered, gateFor, gateOnHazard, gatePhase, gatePull, gateRise, pickGateSpot } from '../../battle/gate'
import { hellHazardNear } from '../../battle/hellField'
import { obstacleExtent, pushOut, type Obstacle } from '../../battle/obstacles'
import { NO_KNOCK, stepKnock, type Knock } from '../../battle/knockback'
import { MUD_SLOW, inPuddle, puddlesIn, type Puddle } from '../../battle/puddles'
import { FIRE_TICK_DAMAGE, firesIn, stepFireBurn, type Campfire } from '../../battle/camp'
import { CAMP_FIRE } from '../art/custom/camp'
import { spikesIn } from '../../battle/fortress'
import { FORTRESS_SPIKES } from '../art/custom/fortress'
import { BATTLE_ENDED, type BattleConfig } from '../../battle/config'
import { HIT_STOP, NO_HIT_STOP, requestHitStop, tickHitStop, type HitStopState } from '../../battle/impact'
import { createPlayerState, hurt, isDead, tickPlayer, type PlayerState } from '../../battle/player'
import type { BattleResult } from '../../battle/result'
import { endPlan, type EndStep } from '../../battle/endPlan'
import { createSpawner, type Spawner } from '../../battle/spawner'
import { createDpsMeter, meterDps, recordDamage, type DpsMeter } from '../../battle/training'
import type { Loadout } from '../../core/bag/loadout'
import { copySlots, createWeaponTimers, tickWeapons } from '../../battle/volley'
import { WAVE_COUNT } from '../../core/constants'
import { stageDef, type EnemyId } from '../../core/data/stages'
import { createRandom } from '../../core/rng'
import { CHARACTER_ANIMS, firstFrame } from '../assets'
import { FX_ANIMS } from '../art/gen/fx'
import { heroAnim, hitUntil } from '../art/originalCast'
import { DEATH_POP, deathTime } from '../combat/death'
import { VIEW_H, VIEW_W } from '../view'
import { fireWeapon } from '../combat/weapons'
import { BattleWorld, type Enemy } from '../combat/world'
import { CampGimmicks } from '../combat/camp'
import { FortressGimmicks } from '../combat/fortress'
import { DungeonGimmicks } from '../combat/dungeon'
import { HellGimmicks } from '../combat/hell'
import { ChunkFloor } from '../field/chunks'
import { drawEdgeArrow, edgeArrowAlpha } from '../combat/marker'
import { DEPTH, entityDepth } from '../depth'

/** Side of the random floor pattern (world px) and how far the floor reaches past the view on each side. */
const PUDDLE_FX = ['fx_mud_s', 'fx_mud_m', 'fx_mud_l'] as const

/** Small deterministic string hash (FNV-1a), so a puddle always starts on the same frame and flip. */
function keyHash(key: string): number {
  let h = 0x811c9dc5
  for (let i = 0; i < key.length; i++) h = Math.imul(h ^ key.charCodeAt(i), 0x01000193)
  return h >>> 0
}

const FLOOR_PATTERN = 256
const FLOOR_SEED = 0x0f100d
const FLOOR_PAD = 32

export interface HudState {
  hp: number
  maxHp: number
  label: string
  /** null = no clock (dev training room). */
  timeLeft: number | null
  coins: number
  bossHp: number | null
  /** Seconds of boss warning left (boss rounds only; 0 otherwise). */
  bossIntro: number
}

const MAX_DT = 0.05
/** How far around the player the dev bot looks for props to steer around. */
const AUTOPILOT_PROP_RANGE = 70
/** Seconds the training room's DPS readout averages over. */
const TRAINING_DPS_WINDOW = 5
/** Most enemies the training room adds per step, so a refill trickles in instead of popping all at once. */
const TRAINING_SPAWNS_PER_STEP = 2

export class BattleScene extends Phaser.Scene {
  private config!: BattleConfig
  private world!: BattleWorld
  private player!: Phaser.GameObjects.Sprite
  private floor: Phaser.GameObjects.TileSprite | null = null
  /** Layered floor (chunks + obstacle props) on stages that have one. */
  private field: ChunkFloor | null = null
  private state!: PlayerState
  private spawner!: Spawner
  private timers: { left: number }[] = []
  private keys!: Record<'up' | 'down' | 'left' | 'right' | 'w' | 'a' | 's' | 'd', Phaser.Input.Keyboard.Key>
  private elapsed = 0
  /** Scene time (ms, runs through hit-stop) until which the player shows its hit frame. */
  private hitFrameUntil = 0
  private over = false
  /** Dev bot drives the movement (`?bot=1`). */
  private autopilot = false
  /** Stage gate after the boss falls (null otherwise): its clock, spot once it appears, drawing, the pull-in once entered. */
  private gate: {
    t: number
    at: Point | null
    color: number
    g: Phaser.GameObjects.Graphics
    /** The standing frame that rises out of the floor (temporary art), sorted with the field. */
    /** The gate picture (risen out of the floor under `mask`), the floor crack under it, the debris chips. */
    frame: Phaser.GameObjects.Sprite | null
    crack: Phaser.GameObjects.Image | null
    chips: Phaser.GameObjects.Image[]
    /** Round time of the last camera shake; the thump has played (and when); the floor-line mask of the rising picture. */
    shookAt: number
    landed: boolean
    landedAt: number
    mask: Phaser.Display.Masks.GeometryMask | null
    entered: { t: number; from: Point } | null
    fading: boolean
  } | null = null
  /** Shortest damaging weapon range (bot's boss distance) and the boss-fight counters for the dev overlay. */
  private reach = 0
  private bossSeconds = 0
  private inReachSeconds = 0
  private hitStop: HitStopState = NO_HIT_STOP
  private puddles: Puddle[] = []
  private puddleImages = new Map<string, Phaser.GameObjects.Sprite>()
  /** Camp: campfires around the view (burn the player, avoided by the bot). */
  private fires: Campfire[] = []
  private fireImages = new Map<string, Phaser.GameObjects.Sprite>()
  /** Seconds the player has stood in a campfire since the last burn tick. */
  private fireTimer = 0
  /** Fortress: spike plates around the view (retracted art only for now). */
  private spikeImages = new Map<string, Phaser.GameObjects.Image>()
  /** Camp: tents and war drums (not in the training room). */
  private camp: CampGimmicks | null = null
  /** Fortress: arrow towers, spike cycle, boiling oil (not in the training room). */
  private fortress: FortressGimmicks | null = null
  /** Dungeon: treasure chests, living tombs, cursed candle rings (not in the training room). */
  private dungeon: DungeonGimmicks | null = null
  private hell: HellGimmicks | null = null
  /** Simulation steps per frame (dev `?speed=N`, 1 in normal play). */
  private devSpeed = 1
  private bossPending = false
  /** Tongue pull in progress: the player slides to `to` and cannot steer. */
  private pull: { from: Point; to: Point; t: number } | null = null
  /** Push on the player from a boss hit (ogre hammer swing), decaying like enemy knockback. */
  private knock: Knock = NO_KNOCK
  private lastStandShown = false
  /** Dev training room: damage over the last few seconds. */
  private dps: DpsMeter = createDpsMeter(TRAINING_DPS_WINDOW)
  /** Joystick vector in [-1, 1], written by the UI scene. */
  move = { x: 0, y: 0 }
  paused = false

  constructor() {
    super('battle')
  }

  init(config: BattleConfig): void {
    this.config = config
    this.elapsed = 0
    this.reach = shortestWeaponReach(config.loadout.weapons)
    this.bossSeconds = 0
    this.inReachSeconds = 0
    this.over = false
    this.gate = null
    this.pull = null
    this.knock = NO_KNOCK
    this.paused = false
    this.move = { x: 0, y: 0 }
    this.hitStop = NO_HIT_STOP
    this.puddles = []
    this.puddleImages = new Map()
    this.fires = []
    this.fireImages = new Map()
    this.fireTimer = 0
    this.spikeImages = new Map()
    this.camp = null
    this.fortress = null
    this.dungeon = null
    this.hell = null
    this.floor = null
    this.field = null
    this.bossPending = false
    this.lastStandShown = false
    this.dps = createDpsMeter(TRAINING_DPS_WINDOW)
  }

  create(): void {
    const { stageId, round, loadout, characterId, seed } = this.config
    const rand = createRandom(seed)
    this.autopilot = this.registry.get('autopilot') === true
    this.devSpeed = Math.max(1, Math.floor(Number(this.registry.get('devSpeed') ?? 1)))
    this.drawFloor()

    const anims = CHARACTER_ANIMS[characterId]
    this.player = this.add.sprite(0, 0, firstFrame(anims.idle)).play(anims.idle)
    if (anims.origin) this.player.setOrigin(anims.origin[0], anims.origin[1])
    this.state = createPlayerState(loadout.player)
    this.world = new BattleWorld({
      scene: this,
      stageId,
      round,
      rand,
      player: this.state,
      magnetRadius: loadout.player.magnetRadius,
      onPlayerHit: (damage) => this.onPlayerHit(damage),
      onPlayerPull: (to) => (this.pull = { from: { x: this.player.x, y: this.player.y }, to, t: 0 }),
      onPlayerKnock: (knock) => (this.knock = knock),
      obstacles: (x, y, range) => this.obstaclesNear(x, y, range),
      onImpact: (seconds, force) => (this.hitStop = requestHitStop(this.hitStop, seconds, this.elapsed, force)),
      bossDamagePct: loadout.player.bossDamagePct,
      onDamage: (amount) => recordDamage(this.dps, this.elapsed, amount),
      onStructureBroken: (e) => this.structureBroken(e),
      onStructureHit: (e, from) => {
        if (e.structure?.kind === 'tower') this.fortress?.hit(e, from)
      },
      damageTakenMult: (e) => this.dungeon?.damageMult(e) ?? 1,
    })
    if (this.campGimmicks()) this.camp = new CampGimmicks(this, this.world, seed, stageId, round, () => this.events.emit('drum-warning'))
    if (this.fortressGimmicks()) this.fortress = new FortressGimmicks(this, this.world, seed, stageId, round, (x, y, range) => this.field?.near(x, y, range) ?? [], (raw) => this.hitPlayer(raw))
    if (this.dungeonGimmicks()) this.dungeon = new DungeonGimmicks(this, this.world, seed, stageId, round)
    if (this.hellGimmicks()) this.hell = new HellGimmicks(this, this.world, seed, stageId, round, (raw) => this.hitPlayer(raw))
    if (this.config.training) this.debugInvincible()

    const stage = stageDef(stageId)
    const lastWave = stage.waves[WAVE_COUNT - 1]
    if (round.kind === 'boss') {
      this.spawner = createSpawner(stage.boss.minions, lastWave?.maxAlive ?? 200)
      // The boss appears after a warning (see step), so the round never opens with it on top of the player.
      this.bossPending = true
    } else {
      const wave = stage.waves[round.index - 1]
      if (!wave) throw new Error(`No wave ${round.index}`)
      this.spawner = createSpawner(wave.spawns, wave.maxAlive)
    }
    this.timers = createWeaponTimers(loadout.weapons)

    const camera = this.cameras.main
    camera.setZoom(CAMERA_ZOOM).startFollow(this.player, true, 0.2, 0.2)

    const keyboard = this.input.keyboard
    if (!keyboard) throw new Error('Keyboard plugin missing')
    const K = Phaser.Input.Keyboard.KeyCodes
    this.keys = {
      up: keyboard.addKey(K.UP), down: keyboard.addKey(K.DOWN), left: keyboard.addKey(K.LEFT), right: keyboard.addKey(K.RIGHT),
      w: keyboard.addKey(K.W), a: keyboard.addKey(K.A), s: keyboard.addKey(K.S), d: keyboard.addKey(K.D),
    }

    this.scene.launch('battle-ui', { battle: this })
    const onHidden = () => this.setPaused(true)
    this.game.events.on(Phaser.Core.Events.HIDDEN, onHidden)
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.game.events.off(Phaser.Core.Events.HIDDEN, onHidden)
      this.scene.stop('battle-ui')
      // removeAllKeys on shutdown keeps the captures, which would keep preventDefault on arrows/WASD in the menus.
      this.input.keyboard?.removeCapture([K.UP, K.DOWN, K.LEFT, K.RIGHT, K.W, K.A, K.S, K.D])
      if (this.paused) this.anims.resumeAll()
    })
  }

  /**
   * Endless floor: the stage's layered chunk floor, or else a random 256 px pattern of the 0x72 floor tiles (made once, with its own
   * fixed seed so battle randomness is untouched) repeated by a TileSprite that follows the camera; its tile
   * offset equals its world position, so tiles stay put.
   */
  private drawFloor(): void {
    const layers = stageDef(this.config.stageId).theme.layers
    if (layers) {
      this.field = new ChunkFloor(this, layers, this.config.seed, !this.campGimmicks() && !this.fortressGimmicks() && !this.dungeonGimmicks())
      this.field.update({ x: -VIEW_W / CAMERA_ZOOM / 2, y: -VIEW_H / CAMERA_ZOOM / 2, width: VIEW_W / CAMERA_ZOOM, height: VIEW_H / CAMERA_ZOOM }, true)
      this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
        this.field?.destroy()
        this.field = null
      })
      return
    }
    const key = `floor-pattern-${this.config.stageId}`
    if (!this.textures.exists(key)) {
      // A canvas texture (TileSprite cannot repeat a RenderTexture-backed one).
      const rand = createRandom(FLOOR_SEED)
      const canvas = this.textures.createCanvas(key, FLOOR_PATTERN, FLOOR_PATTERN)
      const ctx = canvas?.getContext()
      if (!canvas || !ctx) throw new Error('Cannot create the floor texture')
      ctx.imageSmoothingEnabled = false
      for (let y = 0; y < FLOOR_PATTERN; y += 16) {
        for (let x = 0; x < FLOOR_PATTERN; x += 16) {
          const frame = this.textures.getFrame(`floor_${1 + Math.floor(rand() * 8)}`)
          ctx.drawImage(frame.source.image as CanvasImageSource, frame.cutX, frame.cutY, frame.cutWidth, frame.cutHeight, x, y, 16, 16)
        }
      }
      canvas.refresh()
    }
    const w = VIEW_W / CAMERA_ZOOM + 2 * FLOOR_PAD
    const h = VIEW_H / CAMERA_ZOOM + 2 * FLOOR_PAD
    // The player starts at (0, 0); centre the floor there until the camera reports its first view.
    this.floor = this.add.tileSprite(-w / 2, -h / 2, w, h, key).setOrigin(0).setDepth(DEPTH.floor).setTilePosition(-w / 2, -h / 2)
  }

  /** Tents and war drums fight on the camp floor (the training room keeps them as plain art). */
  private campGimmicks(): boolean {
    return stageDef(this.config.stageId).theme.layers === 'camp' && !this.config.training
  }

  /** Arrow towers, spike cycles and boiling oil on the fortress floor (the training room keeps towers and plates as plain art). */
  private fortressGimmicks(): boolean {
    return stageDef(this.config.stageId).theme.layers === 'fortress' && !this.config.training
  }

  /** Chests and mimics, living tombs and cursed candle rings on the dungeon floor (the training room keeps them as plain art). */
  private dungeonGimmicks(): boolean {
    return stageDef(this.config.stageId).theme.layers === 'dungeon' && !this.config.training
  }

  /** Lava, cracks, fire vents and demon altars (hell spec §1-§3), in every hell battle but the training room. */
  private hellGimmicks(): boolean {
    return this.config.stageId === 'hell' && !this.config.training
  }

  /** A destroyed structure goes back to the gimmicks that own it (they swap in the wreck, returned for the collapse). */
  private structureBroken(e: Enemy): Phaser.GameObjects.Image | null {
    const kind = e.structure?.kind
    if (kind === 'tower') {
      this.fortress?.broken(e) // the tower plays its own collapse
      return null
    }
    if (kind === 'tomb' || kind === 'candelabrum') return this.dungeon?.broken(e) ?? null
    if (kind === 'altar') return this.hell?.broken(e) ?? null
    return this.camp?.broken(e) ?? null
  }

  /** Obstacle props near the player as soft zones for the dev bot: a circle round each footprint (a rect's corners too), 8 px wider. */
  private propZones(): { x: number; y: number; r: number }[] {
    const zone = (c: Obstacle): number => {
      const { hx, hy } = obstacleExtent(c)
      return (c.kind === 'rect' ? Math.hypot(hx, hy) : Math.max(hx, hy)) + 8
    }
    return this.obstaclesNear(this.player.x, this.player.y, AUTOPILOT_PROP_RANGE).map((c) => ({ x: c.x, y: c.y, r: zone(c) }))
  }

  /** Floor props near a point, and the dungeon's placed chests (they block the player and enemies). */
  private obstaclesNear(x: number, y: number, range: number): readonly Obstacle[] {
    const near = this.field?.near(x, y, range) ?? []
    const chests = this.dungeon?.chestColliders(x, y, range) ?? []
    const hell = this.hell?.colliders(x, y, range) ?? []
    return chests.length > 0 || hell.length > 0 ? [...near, ...chests, ...hell] : near
  }

  /** Keeps the floor under the camera; called every frame after the player moved. */
  private followFloor(): void {
    const view = this.cameras.main.worldView
    if (this.field) {
      this.field.update(view)
      return
    }
    if (!this.floor) return
    const x = Math.floor(view.x) - FLOOR_PAD
    const y = Math.floor(view.y) - FLOOR_PAD
    this.floor.setPosition(x, y).setTilePosition(x, y)
  }

  isOver(): boolean {
    return this.over
  }

  setPaused(paused: boolean): void {
    if (this.over || this.paused === paused) return
    this.paused = paused
    if (paused) {
      this.tweens.pauseAll()
      this.anims.pauseAll()
    } else {
      this.tweens.resumeAll()
      this.anims.resumeAll()
    }
    this.events.emit('paused-changed', paused)
  }

  /** Pause menu "end run": the round ends as a loss. */
  abandon(): void {
    this.setPaused(false)
    // the boss is already down: leaving before the gate still counts as a clear
    if (this.gate) {
      this.world.collectAll()
      return this.finish({ kind: 'cleared', coins: this.world.collected, lastStandUsed: this.state.lastStandUsed })
    }
    this.finish({ kind: 'abandoned' })
  }

  hudState(): HudState {
    const round = this.config.round
    const stage = stageDef(this.config.stageId)
    const duration = stage.waves[round.kind === 'wave' ? round.index - 1 : 0]?.duration ?? 0
    const boss = this.world.enemies.find((e) => e.stats.boss)
    return {
      hp: Math.ceil(this.state.hp),
      maxHp: this.state.maxHp,
      label: this.config.training ? `연습  DPS ${meterDps(this.dps, this.elapsed).toFixed(1)}` : round.kind === 'boss' ? 'BOSS' : `W${round.index}`,
      timeLeft: this.config.training || this.gate ? null : round.kind === 'boss' ? bossTimeLeft(this.elapsed) : Math.max(0, duration - this.elapsed),
      coins: this.world.collected,
      bossHp: boss ? Math.max(0, boss.hp) / boss.stats.maxHp : null,
      bossIntro: round.kind === 'boss' && this.bossPending ? bossIntroLeft(this.elapsed) : 0,
    }
  }

  update(_time: number, deltaMs: number): void {
    const dt = Math.min(deltaMs / 1000, MAX_DT)
    // Dev fast-forward (?speed=N): N fixed-size steps per frame, so collisions keep their usual precision.
    for (let i = 0; i < this.devSpeed && !this.over && !this.paused; i++) this.step(dt)
  }

  private step(dt: number): void {
    // Hit-stop: the battle holds still for a moment; effects keep drifting slowly so it reads as impact, not lag.
    if (this.hitStop.left > 0) {
      this.hitStop = tickHitStop(this.hitStop, dt)
      this.tweens.timeScale = 0.15
      return
    }
    this.tweens.timeScale = 1
    this.elapsed += dt
    this.syncPuddles()
    this.syncFires()
    this.syncSpikes()
    if (this.autopilot && this.gate) this.move = this.gateHeading()
    else if (this.autopilot) {
      const zones = this.world.dangerZones().concat(this.fortress?.dangerZones() ?? [], this.hell?.dangerZones() ?? [])
      const soft = [...this.puddles, ...this.fires, ...this.world.poisonPools()].map((p) => ({ x: p.x, y: p.y, r: p.rx })).concat(this.propZones(), this.fortress?.softZones() ?? [], this.hell?.softZones() ?? [])
      const lanes = this.world.dangerLanes().concat(this.fortress?.dangerLanes() ?? [])
      this.move = autopilotMove(this.player, this.world.mobPositions(), this.world.coinPositions(), this.elapsed, zones, soft, lanes, this.moveSpeed(), this.world.bossKites(this.reach))
    }
    this.countBossTime(dt)
    this.movePlayer(dt)
    tickPlayer(this.state, dt)
    this.burnInFire(dt)

    if (this.bossPending && bossIntroLeft(this.elapsed) <= 0) {
      if (this.config.devGate) this.devOpenGate()
      else this.spawnBoss()
    }
    if (this.config.training) this.refillTraining()
    else if (!this.bossPending && !this.gate) {
      for (const id of this.spawner.tick(dt, this.world.mobCount())) {
        const p = this.world.spawnPoint(this.cameras.main.worldView)
        this.world.spawnEnemy(id, p.x, p.y)
      }
    }
    const ctx = { scene: this, world: this.world, player: this.player, now: this.elapsed }
    const weapons = this.config.loadout.weapons
    const slots = copySlots(weapons)
    tickWeapons(weapons, this.timers, dt, (i) => {
      const w = weapons[i]
      return w ? fireWeapon(ctx, w, slots[i] ?? { index: 0, count: 1 }) : false
    })
    // the stage gate stops the gimmicks (no spawns, shots or beats while it is open)
    if (!this.gate) {
      this.camp?.update(dt, this.elapsed, this.player, this.cameras.main.worldView)
      this.fortress?.update(dt, this.elapsed, this.player, this.cameras.main.worldView)
      this.dungeon?.update(dt, this.player, this.cameras.main.worldView)
      this.hell?.update(dt, this.elapsed, this.player, this.cameras.main.worldView)
    }
    this.world.update(dt, this.elapsed, this.player, this.cameras.main.worldView, this.move)
    // Blink while invulnerable so a hit reads at a glance.
    this.player.setAlpha(!this.config.training && !this.gate && this.state.iframes > 0 && Math.floor(this.elapsed * 16) % 2 === 0 ? 0.25 : 1)
    this.followFloor()
    if (this.gate) this.tickGate(dt)
    else if (!this.config.training) this.checkEnd()
  }

  /** Training room: tops the field back up to the chosen enemy count with the stage's first-wave enemies. */
  private refillTraining(): void {
    const target = this.config.training?.enemies ?? 0
    const only = this.config.training?.enemyId ?? null
    const kinds = stageDef(this.config.stageId).waves[0]?.spawns ?? []
    for (let i = 0; i < TRAINING_SPAWNS_PER_STEP && this.world.mobCount() < target; i++) {
      const enemyId = only ?? kinds[Math.floor(Math.random() * kinds.length)]?.enemyId
      if (!enemyId) return
      const p = this.world.spawnPoint(this.cameras.main.worldView)
      this.world.spawnEnemy(enemyId, p.x, p.y)
    }
  }

  /** Training room: swaps in a new loadout (weapon cooldowns restart) and resets the DPS meter. */
  setTrainingLoadout(loadout: Loadout): void {
    this.config = { ...this.config, loadout }
    this.timers = createWeaponTimers(loadout.weapons)
    this.dps = createDpsMeter(TRAINING_DPS_WINDOW)
  }

  setTrainingEnemies(enemies: number, enemyId: EnemyId | null): void {
    if (this.config.training) this.config = { ...this.config, training: { enemies, enemyId } }
  }

  /** Player hit feedback: red damage number, red flash, short shake; the UI adds the edge flash and HP ghost. */
  private onPlayerHit(damage: number): void {
    if (this.state.lastStandUsed && !this.lastStandShown) {
      this.lastStandShown = true
      this.world.floatNumber(this.player.x, this.player.y - 28, 0, { color: '#ffcd75', size: 12, label: '버티기!', force: true, pop: true })
    }
    this.world.floatNumber(this.player.x, this.player.y - 16, damage, { color: '#ff5d5d', size: 10, prefix: '-', force: true })
    this.player.setTint(0xff3b3b)
    this.time.delayedCall(110, () => this.player.clearTint())
    // the hit frame starts at the hurt, through the hit-stop that follows, so it shows under the red flash (QA 20)
    const anims = CHARACTER_ANIMS[this.config.characterId]
    if (anims.hit) {
      this.hitFrameUntil = hitUntil(this.time.now, anims.hit)
      this.player.play(anims.hit, true)
    }
    this.cameras.main.shake(120, 0.006)
    this.hitStop = requestHitStop(this.hitStop, HIT_STOP.playerHit, this.elapsed)
    this.events.emit('player-hit', damage)
  }

  /** Swamp only: keeps puddle sprites for the area around the view and the list used for mud slow. */
  private syncPuddles(): void {
    if (!stageDef(this.config.stageId).theme.puddles) return
    const v = this.cameras.main.worldView
    this.puddles = puddlesIn({ x: v.x - 64, y: v.y - 64, w: v.width + 128, h: v.height + 128 }, this.config.seed)
    const live = new Set(this.puddles.map((p) => p.key))
    for (const [key, img] of this.puddleImages) {
      if (live.has(key)) continue
      img.destroy()
      this.puddleImages.delete(key)
    }
    for (const p of this.puddles) {
      if (this.puddleImages.has(p.key)) continue
      const key = PUDDLE_FX[p.variant] ?? 'fx_mud_s'
      const fx = FX_ANIMS[key]
      if (!fx) continue
      const h = keyHash(p.key)
      this.puddleImages.set(
        p.key,
        this.add.sprite(p.x, p.y, `${key}_0`).setOrigin(fx.pivot[0] / fx.size[0], fx.pivot[1] / fx.size[1]).setDepth(DEPTH.puddle).setFlipX((h & 1) === 1).play({ key, startFrame: (h >>> 1) % fx.frames }),
      )
    }
  }

  /** Camp only: keeps looping campfire sprites around the view (start frame and flip from the fire's key), like the mud. */
  private syncFires(): void {
    if (!stageDef(this.config.stageId).theme.campfires) return
    const v = this.cameras.main.worldView
    this.fires = firesIn({ x: v.x - 64, y: v.y - 64, w: v.width + 128, h: v.height + 128 }, this.config.seed)
    const live = new Set(this.fires.map((f) => f.key))
    for (const [key, img] of this.fireImages) {
      if (live.has(key)) continue
      img.destroy()
      this.fireImages.delete(key)
    }
    for (const f of this.fires) {
      if (this.fireImages.has(f.key)) continue
      const size = f.variant === 0 ? 's' : 'l'
      const spec = CAMP_FIRE[size]
      const key = `camp_fire_${size}`
      const h = keyHash(f.key)
      this.fireImages.set(
        f.key,
        this.add.sprite(f.x, f.y, `${key}_0`).setOrigin(spec.center[0] / spec.size[0], spec.center[1] / spec.size[1]).setDepth(DEPTH.puddle).setFlipX((h & 1) === 1).play({ key, startFrame: (h >>> 1) % spec.frames }),
      )
    }
  }

  /** Fortress training room: keeps the spike plates around the view, drawn retracted (in battle the fortress gimmicks own them). */
  private syncSpikes(): void {
    if (!stageDef(this.config.stageId).theme.spikes || this.fortress) return
    const v = this.cameras.main.worldView
    const plates = spikesIn({ x: v.x - 64, y: v.y - 64, w: v.width + 128, h: v.height + 128 }, this.config.seed)
    const live = new Set(plates.map((p) => p.key))
    for (const [key, img] of this.spikeImages) {
      if (live.has(key)) continue
      img.destroy()
      this.spikeImages.delete(key)
    }
    const [w, h] = FORTRESS_SPIKES.size
    const [px, py] = FORTRESS_SPIKES.pivot
    for (const p of plates) {
      if (this.spikeImages.has(p.key)) continue
      this.spikeImages.set(p.key, this.add.image(p.x, p.y, FORTRESS_SPIKES.down).setOrigin(px / w, py / h).setDepth(DEPTH.puddle))
    }
  }

  /** Camp: standing in a campfire burns every FIRE_TICK s (like poison: through `hurt`, no slow; enemies are unaffected). */
  private burnInFire(dt: number): void {
    if (this.fires.length === 0) {
      this.fireTimer = 0
      return
    }
    const step = stepFireBurn(this.fireTimer, dt, inPuddle(footPoint(this.player), this.fires))
    this.fireTimer = step.timer
    for (let i = 0; i < step.ticks; i++) this.hitPlayer(FIRE_TICK_DAMAGE * stageDef(this.config.stageId).hpScale)
  }

  /** A hazard hit on the player through `hurt` (armor, i-frames) with the usual feedback. */
  private hitPlayer(raw: number): void {
    const taken = hurt(this.state, raw)
    if (taken > 0) this.onPlayerHit(taken)
  }

  /** Player move speed here (mud and oil slow it). */
  private moveSpeed(): number {
    return this.config.loadout.player.moveSpeed * (inPuddle(footPoint(this.player), this.puddles) ? MUD_SLOW : 1) * (this.fortress?.speedMult(this.player) ?? 1)
  }

  // --- stage gate (stage-gate spec §1) -----------------------------------------

  /** The boss is down: the rest of the field vanishes, every coin flies in, and the gate starts its clock. */
  private openGate(): void {
    this.world.vanishMobs()
    this.world.magnetAll = true
    this.fortress?.clear()
    this.dungeon?.clear()
    this.hell?.clear()
    this.state.iframes = Number.POSITIVE_INFINITY
    this.gate = { t: 0, at: null, color: gateFor(this.config.stageId).color, g: this.add.graphics().setDepth(DEPTH.coin - 1), frame: null, crack: null, chips: [], shookAt: 0, landed: false, landedAt: 0, mask: null, entered: null, fading: false }
  }

  /** Dev (`&gate=1`): no boss; the gate opens as if one had fallen just above the player. */
  private devOpenGate(): void {
    this.bossPending = false
    this.world.bossFellAt = { x: this.player.x, y: this.player.y - 120 }
    this.openGate()
  }

  /** Bot: walk straight to the open gate (stand still until it is there). */
  private gateHeading(): Point {
    const at = this.gate?.at
    if (!at || this.gate?.entered) return { x: 0, y: 0 }
    const feet = footPoint(this.player)
    const d = Math.hypot(at.x - feet.x, at.y - feet.y) || 1
    return { x: (at.x - feet.x) / d, y: (at.y - feet.y) / d }
  }

  private tickGate(dt: number): void {
    const gate = this.gate
    if (!gate) return
    gate.t += dt
    if (gatePhase(gate.t) === 'waiting') return
    // off obstacles and, in hell, off the floor hazards (cracks, vents, lava, altar sigils) like any obstacle (QA 22)
    const onHazard = (p: Point): boolean => this.hell !== null && gateOnHazard(p, (q, r) => hellHazardNear(q, r, this.config.seed, this.config.round.kind !== 'boss'))
    gate.at ??= pickGateSpot(this.world.bossFellAt ?? { x: this.player.x, y: this.player.y - 120 }, this.player, (p) => this.obstaclesNear(p.x, p.y, GATE_RADIUS).length > 0 || onHazard(p), this.cameras.main.worldView)
    const at = gate.at
    this.drawGate(gate, at)
    const arrow = edgeArrow(this.cameras.main.worldView, at)
    if (arrow && !gate.entered) drawEdgeArrow(gate.g, arrow, edgeArrowAlpha(gate.t))
    if (!gate.entered) {
      if (gatePhase(gate.t) === 'open' && gateEntered(footPoint(this.player), at)) gate.entered = { t: 0, from: { x: this.player.x, y: this.player.y } }
      return
    }
    gate.entered.t += dt
    const pull = gatePull(gate.entered.from, at, gate.entered.t)
    this.player.setPosition(pull.x, pull.y).setScale(pull.scale).setDepth(entityDepth(pull.y))
    if (gate.entered.t < GATE_PULL || gate.fading) return
    gate.fading = true
    const c = Phaser.Display.Color.IntegerToColor(gate.color)
    this.cameras.main.fade(GATE_FADE * 1000, c.red, c.green, c.blue, false, (_cam: Phaser.Cameras.Scene2D.Camera, progress: number) => {
      if (progress >= 1) this.leaveThroughGate()
    })
  }

  /**
   * The gate (spec §1.3 timeline from `gateRise`, art user-approved 2026-11-26): the floor cracks (the theme's
   * `gate-crack` frames 0-2), the gate picture rises out of the floor line under a mask (shaking strong → weak, the
   * theme's `gate-debris` chips on gravity arcs, faint dust, camera shake strong → weak), overshoots 2 px and thumps down
   * (a thin floor ring behind it, a short shake) and the crack turns into the torn scar (frame 3). Gates that lead down
   * rise as their standing frame alone and open (stairs, hole, ladder) when the rise ends.
   */
  private drawGate(gate: NonNullable<BattleScene['gate']>, at: Point): void {
    const r = gate.t - GATE_DELAY
    const rise = gateRise(r)
    const stageId = this.config.stageId
    const [, light] = GATE_FLOOR_TONES[stageId]
    const landed = rise.stage === 'land' || rise.stage === 'idle'
    gate.crack ??= this.add.image(at.x, at.y, gateCrackFrame(stageId, 1, false)).setDepth(DEPTH.coin - 1)
    gate.crack.setTexture(gateCrackFrame(stageId, rise.crack, landed))
    const g = gate.g.clear()
    if (rise.stage === 'crack') return
    if (rise.stage === 'up') {
      if (gate.t - gate.shookAt >= 0.1 && rise.quake > 0) {
        gate.shookAt = gate.t
        this.cameras.main.shake(120, 0.006 * rise.quake)
      }
      // faint dust at the foot, only a hint under the chips
      g.fillStyle(light, 0.2 * (1 - rise.risen)).fillEllipse(at.x, at.y, 48, 8)
    }
    // stone chips in the floor's colours
    for (let i = 0; i < GATE_DEBRIS.count; i++) {
      const p = gateDebris(i, r - GATE_RISE.crack, { x: at.x + (i - (GATE_DEBRIS.count - 1) / 2) * 3, y: at.y })
      gate.chips[i] ??= this.add.image(at.x, at.y, gateDebrisFrame(stageId, i)).setDepth(DEPTH.projectile - 1).setVisible(false)
      gate.chips[i]?.setVisible(!!p).setPosition(Math.round(p?.x ?? at.x), Math.round(p?.y ?? at.y))
    }
    // the thump: a thin ring on the floor, behind the gate, quick
    if (landed) {
      if (!gate.landed) {
        gate.landed = true
        gate.landedAt = gate.t
        this.cameras.main.shake(150, 0.008)
      }
      const k = (gate.t - gate.landedAt) / GATE_THUMP_RING.time
      if (k < 1) {
        const rr = GATE_THUMP_RING.from + (GATE_THUMP_RING.to - GATE_THUMP_RING.from) * k
        g.lineStyle(1, light, 1 - k).strokeEllipse(at.x, at.y, rr * 2, rr)
      }
    }
    // the gate picture on its pivot (the foot), risen out of the floor line (the mask hides what is still below it)
    const art = gateArt(gateFor(stageId).kind)
    const fx = FX_ANIMS[art.idle]
    if (!fx) return
    const height = fx.pivot[1]
    if (!gate.frame) {
      gate.frame = this.add.sprite(at.x, at.y, art.rising).setOrigin(fx.pivot[0] / fx.size[0], fx.pivot[1] / fx.size[1]).setDepth(entityDepth(at.y))
      // the art's few rows under the pivot (its ground shadow) stay visible: the cut sits at the art's bottom edge
      gate.mask = this.gateMask({ x: at.x, y: at.y + fx.size[1] - fx.pivot[1] }, fx.size[0], fx.size[1])
      gate.frame.setMask(gate.mask)
    }
    const open = rise.stage === 'overshoot' || landed
    if (open && !gate.frame.anims.isPlaying) gate.frame.play(art.idle)
    gate.frame.setPosition(at.x + rise.shakeX, at.y + height * (1 - rise.risen) + rise.hopY)
  }

  /** Clips the rising gate at the floor line (everything below `at.y` is hidden). `w`, `h`: the art's size. */
  private gateMask(at: Point, w: number, h: number): Phaser.Display.Masks.GeometryMask {
    const m = this.make.graphics({}, false)
    m.fillStyle(0xffffff, 1).fillRect(at.x - w, at.y - h * 3, w * 2, h * 3)
    return m.createGeometryMask()
  }

  /** The screen has turned: settle the coins and go straight to the result (no end banner). */
  private leaveThroughGate(): void {
    if (this.over) return
    this.over = true
    this.world.collectAll()
    const result: BattleResult = { kind: 'cleared', coins: this.world.collected, lastStandUsed: this.state.lastStandUsed }
    this.world.clear()
    this.fortress?.clear()
    this.dungeon?.clear()
    this.hell?.clear()
    this.game.events.emit(BATTLE_ENDED, result)
  }

  private movePlayer(dt: number): void {
    // entering the gate: the pull-in owns the player
    if (this.gate?.entered) return
    if (this.pull) {
      this.pull.t = Math.min(1, this.pull.t + dt / TONGUE_PULL_TIME)
      const p = pullPosition(this.pull.from, this.pull.to, this.pull.t)
      this.player.setPosition(p.x, p.y).setDepth(entityDepth(p.y))
      if (this.pull.t >= 1) this.pull = null
      return
    }
    const k = this.keys
    let x = this.move.x + (k.right.isDown || k.d.isDown ? 1 : 0) - (k.left.isDown || k.a.isDown ? 1 : 0)
    let y = this.move.y + (k.down.isDown || k.s.isDown ? 1 : 0) - (k.up.isDown || k.w.isDown ? 1 : 0)
    const len = Math.hypot(x, y)
    if (len > 1) {
      x /= len
      y /= len
    }
    const speed = this.moveSpeed()
    const pushed = stepKnock(this.knock, dt)
    this.knock = pushed.knock
    this.player.x += x * speed * dt + pushed.dx
    this.player.y += y * speed * dt + pushed.dy
    const near = this.obstaclesNear(this.player.x, this.player.y, PLAYER_RADIUS)
    if (near.length > 0) {
      const out = pushOut(this.player, PLAYER_RADIUS, near)
      this.player.setPosition(out.x, out.y)
    }
    this.player.setDepth(entityDepth(this.player.y))
    const anims = CHARACTER_ANIMS[this.config.characterId]
    if (len > 0.1 && Math.abs(x) > 0.05) this.player.setFlipX(x < 0)
    // the original knight holds its hit frame for a moment after a hit (manual 12 §5)
    this.player.play(heroAnim(this.time.now, this.hitFrameUntil, len > 0.1, anims), true)
  }

  /** The boss walks in from just above the view; minions start spawning from now on. */
  private spawnBoss(): void {
    this.bossPending = false
    const p = pointOutside(this.cameras.main.worldView, 2, 0.5, BOSS_ENTRY_MARGIN)
    this.world.spawnEnemy(stageDef(this.config.stageId).boss.enemyId, p.x, p.y)
    this.cameras.main.shake(300, 0.006)
  }

  private checkEnd(): void {
    const round = this.config.round
    if (isDead(this.state)) return this.finish({ kind: 'died' }, false, CHARACTER_ANIMS[this.config.characterId].death === true)
    if (round.kind === 'boss') {
      if (this.world.bossDefeated) return this.openGate()
      if (!this.bossPending && bossTimeLeft(this.elapsed) <= 0) return this.finish({ kind: 'died' }, true)
      return
    }
    const duration = stageDef(this.config.stageId).waves[round.index - 1]?.duration ?? 0
    if (this.elapsed >= duration) {
      this.world.collectAll()
      this.finish({ kind: 'cleared', coins: this.world.collected, lastStandUsed: this.state.lastStandUsed })
    }
  }

  /** Ends the battle along `endPlan`; `death`: the hero plays the death look, which the banner waits for. */
  private finish(result: BattleResult, timedOut = false, death = false): void {
    if (this.over) return
    this.over = true
    this.tweens.timeScale = 1
    const steps: Record<EndStep, () => void> = {
      clear: () => {
        this.world.clear()
        this.fortress?.clear()
        this.dungeon?.clear()
        this.hell?.clear()
        if (timedOut) {
          this.cameras.main.shake(600, 0.01)
          this.cameras.main.flash(300, 177, 62, 83)
        }
      },
      death: () => this.heroDeath(),
      banner: () => this.events.emit('battle-finishing', result, { timedOut }),
      ended: () => this.game.events.emit(BATTLE_ENDED, result),
    }
    for (const { step, at } of endPlan(death ? deathTime() : 0)) {
      if (at > 0) this.time.delayedCall(at, steps[step])
      else steps[step]()
    }
  }

  /** The hero dies like the bodies on the field: white flash, a pop that fades out, and the puff on its position. */
  private heroDeath(): void {
    const p = this.player
    this.tweens.killTweensOf(p)
    p.stop().setTintFill(0xffffff)
    this.world.playFx(DEATH_POP.fx, p.x, p.y, DEPTH.weaponFx)
    this.tweens.add({ targets: p, scale: DEATH_POP.scale, alpha: 0, duration: DEATH_POP.ms, onComplete: () => p.setVisible(false) })
  }



  /** Dev overlay: seconds a boss was on the field, and of those, seconds one stood within the shortest weapon's reach. */
  private countBossTime(dt: number): void {
    const bosses = this.world.bossKites(this.reach)
    if (bosses.length === 0) return
    this.bossSeconds += dt
    if (bosses.some((b) => Math.hypot(b.x - this.player.x, b.y - this.player.y) <= this.reach)) this.inReachSeconds += dt
  }

  /** Boss fight numbers for the dev overlay: boss HP taken off, seconds with a boss up, seconds within reach of it. */
  debugBossStats(): { bossDamage: number; bossSeconds: number; inReachSeconds: number; reach: number } {
    return { bossDamage: Math.round(this.world.bossDamageDealt), bossSeconds: Math.round(this.bossSeconds * 10) / 10, inReachSeconds: Math.round(this.inReachSeconds * 10) / 10, reach: this.reach }
  }

  /** Dev/test hooks. */
  debugState(): { elapsed: number; enemies: number; hp: number; coins: number; over: boolean } {
    return { elapsed: this.elapsed, enemies: this.world.mobCount(), hp: this.state.hp, coins: this.world.collected, over: this.over }
  }

  debugSpawn(count: number): void {
    const ids = this.config.round.kind === 'boss' ? stageDef(this.config.stageId).boss.minions : (stageDef(this.config.stageId).waves[this.config.round.index - 1]?.spawns ?? [])
    for (let i = 0; i < count; i++) {
      const rule = ids[i % ids.length]
      if (!rule) return
      const p = this.world.spawnPoint(this.cameras.main.worldView)
      this.world.spawnEnemy(rule.enemyId, p.x, p.y)
    }
  }

  /** Ends the round as if its timer ran out (boss rounds end as a timeout loss). */
  debugSkip(): void {
    this.elapsed = 1e6
    this.state.iframes = 1e6
  }

  /** Makes the player ignore damage (performance tests). */
  debugInvincible(): void {
    this.state.iframes = 1e9
  }
}
