import type { EnemyId } from '../core/data/stages'

/**
 * Boss attack rhythm (engine-free): chase → telegraph (a visible warning) → act → recover, cycling through the
 * boss's attack list. Below half HP the boss enrages once: shorter chases and warnings, faster movement.
 */

import type { Point } from './geometry'
import { HAMMER_SWING_HOLD } from './ogre'
import { BONE_SPIKE_ERUPTION, SKELETON_KING_TIMING } from './skeletonKing'
import { BIG_DEMON_TIMING, FISSURE_ERUPTION } from './bigDemon'

export type BossAttack = 'charge' | 'chargeChain' | 'slam' | 'ring' | 'spiral' | 'fan' | 'tongue' | 'spit' | 'warcry' | 'cleave' | 'quake' | 'hammerSwing' | 'boulder'
  | 'boneSpikes' | 'spinSlash' | 'legion'
  | 'flameBreath' | 'lavaFissure' | 'leap' | 'impSummon'

export const BOSS_ATTACKS: Readonly<Partial<Record<EnemyId, readonly BossAttack[]>>> = {
  'giant-slime': ['slam', 'charge', 'slam', 'charge'],
  'giant-frog': ['slam', 'tongue', 'spit', 'charge', 'tongue', 'spit'],
  'big-demon': ['flameBreath', 'lavaFissure', 'leap', 'impSummon', 'lavaFissure'],
  'orc-chief': ['chargeChain', 'cleave', 'slam', 'warcry', 'chargeChain', 'cleave'],
  ogre: ['quake', 'hammerSwing', 'boulder', 'slam', 'hammerSwing', 'boulder'],
  'skeleton-king': ['boneSpikes', 'spinSlash', 'boneSpikes', 'legion', 'spinSlash'],
}

export const BOSS_TIMING = {
  /** Warning before the giant frog's tongue (its lane is locked from the start). */
  tongueTelegraph: 0.7,
  tongueTelegraphEnraged: 0.55,
  /** Warning before the giant frog's mud spit (the target is locked at the start). */
  spitTelegraph: 0.7,
  spitTelegraphEnraged: 0.55,
  chase: 1.8,
  chaseEnraged: 1.1,
  /** Warning before a bullet attack. */
  telegraph: 0.8,
  telegraphEnraged: 0.6,
  /** Warning before a charge (its lane is locked from the start). */
  chargeTelegraph: 0.65,
  chargeTelegraphEnraged: 0.5,
  /** A slam's mark first follows the player, then locks; the lock is the time left to get out. */
  slamTrack: 0.35,
  slamLock: 0.65,
  slamLockEnraged: 0.55,
  /** Chained charge: a short re-aim warning (standing, new lane toward the player) before the 2nd and 3rd charge. */
  chainReaim: 0.55,
  chainReaimEnraged: 0.42,
  /** Warcry: the chief swells with a ring warning around him, then summons and hastes. */
  warcryTelegraph: 1.0,
  warcryTelegraphEnraged: 0.7,
  /** Cleave: the chief stands with the cleaver raised over a circle in front of him (locked toward the player). */
  cleaveTelegraph: 0.8,
  cleaveTelegraphEnraged: 0.6,
  /** Ogre quake: stomping with the three bands faintly on the ground (they then go off inside → out, `QUAKE_GAP` apart). */
  quakeTelegraph: 0.8,
  quakeTelegraphEnraged: 0.6,
  /** Ogre hammer swing: hammer drawn back over the circle around him. */
  hammerSwingTelegraph: 0.9,
  hammerSwingTelegraphEnraged: 0.7,
  /** Ogre boulder: lifting it overhead; the landing circle is locked on the player when this starts. */
  boulderTelegraph: 1.0,
  /** Cleave: the chopped-down frame is held this long at the start of the recovery. */
  cleaveStrikeHold: 0.25,
  /** Charges (each leg of a chained charge too) last this long; other attacks happen at once. */
  charge: 0.5,
  recover: 0.4,
} as const

/** Below this HP fraction the boss enrages (once). */
export const BOSS_ENRAGE_AT = 0.5
/** Enraged bosses move this much faster. */
export const BOSS_ENRAGED_SPEED = 1.3
/** Charge speed in world px/s, the same for every boss (the player walks at 80). */
export const BOSS_CHARGE_SPEED = 230
/** Slam: radius (world px) and damage relative to the boss's contact damage. */
export const BOSS_SLAM_RADIUS = 36
export const BOSS_SLAM_DAMAGE = 1.5

/** Chained charge: charges in one attack, each like a plain `charge` (same lane, speed and damage). */
export const CHAIN_CHARGES = 3
/** Warcry: ring radius (world px), goblins summoned around the boss, and the haste it gives enemies inside the ring. */
export const WARCRY_RADIUS = 160
export const WARCRY_SUMMONS = 5
export const WARCRY_HASTE = 1.3
export const WARCRY_HASTE_TIME = 4

/** Cleave: the hit circle sits this far in front of the boss (along the locked direction), with this radius. */
export const CLEAVE_OFFSET = 64
export const CLEAVE_RADIUS = 48
/** Cleave damage relative to the boss's contact damage. */
export const CLEAVE_DAMAGE = 1.2

/** The cleave's hit circle for a boss at `origin` facing unit direction `dir`. */
export function cleaveArea(origin: Point, dir: Point): { x: number; y: number; r: number } {
  return { x: origin.x + dir.x * CLEAVE_OFFSET, y: origin.y + dir.y * CLEAVE_OFFSET, r: CLEAVE_RADIUS }
}

/** Does a target circle (centre `p`, radius `targetRadius`) overlap the cleave area? */
export function cleaveHits(area: { x: number; y: number; r: number }, p: Point, targetRadius: number): boolean {
  return Math.hypot(p.x - area.x, p.y - area.y) <= area.r + targetRadius
}

/** True while a boss is rushing along a charge lane (a plain charge or one leg of a chained charge). */
export const isCharging = (state: Pick<BossAiState, 'mode' | 'attack'>): boolean => state.mode === 'act' && (state.attack === 'charge' || state.attack === 'chargeChain')

/**
 * A pose a boss can hold during an attack (slam crouch, jump, charge, roar, cleave up/down; ogre stomp, swing
 * up/through/end, lift; skeleton king planted sword, sword raised, spinning, stagger, summon).
 */
export type BossPose = 'slam' | 'jump' | 'charge' | 'roar' | 'cleave' | 'cleaveStrike' | 'quake' | 'swingUp' | 'swing' | 'swingEnd' | 'lift'
  | 'spikes' | 'spinUp' | 'spin' | 'stagger' | 'summon'
  | 'breath' | 'leapCrouch' | 'leapAir'

/**
 * Pose for the current state: slam (crouch) while the slam mark tracks, jump once it locks (the boss is in the air
 * until the slam fires), charge through every chained leg, roar from the warcry warning to the end of its recovery,
 * cleave (raised) through the cleave warning and cleaveStrike (chopped down) for the first `cleaveStrikeHold` s after it.
 */
export function bossPose(state: Pick<BossAiState, 'mode' | 'attack' | 'timer' | 'enraged'>): BossPose | null {
  if (state.mode === 'chase') return null
  if (state.attack === 'slam') return state.mode === 'telegraph' ? (state.timer > slamLockTime(state.enraged) ? 'slam' : 'jump') : null
  if (state.attack === 'charge' || state.attack === 'chargeChain') return state.mode === 'recover' ? null : 'charge'
  if (state.attack === 'warcry') return 'roar'
  if (state.attack === 'cleave') {
    if (state.mode === 'telegraph') return 'cleave'
    return state.mode === 'recover' && state.timer > BOSS_TIMING.recover - BOSS_TIMING.cleaveStrikeHold ? 'cleaveStrike' : null
  }
  if (state.attack === 'quake') return state.mode === 'telegraph' ? 'quake' : null
  if (state.attack === 'boulder') return state.mode === 'telegraph' ? 'lift' : null
  // skeleton king: the planted sword through the warning and the whole eruption; spin up / spin / stagger; summon throughout
  if (state.attack === 'boneSpikes') return 'spikes'
  if (state.attack === 'spinSlash') return state.mode === 'telegraph' ? 'spinUp' : state.mode === 'act' ? 'spin' : 'stagger'
  if (state.attack === 'legion') return 'summon'
  // big demon: breath from the warning to the end of the jet; crouch, then the air frame for the last `leapAir` s; summon throughout
  if (state.attack === 'flameBreath') return state.mode === 'recover' ? null : 'breath'
  if (state.attack === 'leap') return state.mode === 'telegraph' ? (state.timer > BIG_DEMON_TIMING.leapAir ? 'leapCrouch' : 'leapAir') : null
  if (state.attack === 'impSummon') return 'summon'
  if (state.attack === 'hammerSwing') {
    if (state.mode === 'telegraph') return 'swingUp'
    if (state.mode !== 'recover') return 'swing'
    const since = BOSS_TIMING.recover - state.timer
    return since < HAMMER_SWING_HOLD ? 'swing' : since < 2 * HAMMER_SWING_HOLD ? 'swingEnd' : null
  }
  return null
}

/** How long the warning before `attack` lasts (for a chained charge: the first leg; later legs use `chainReaim`). */
export function telegraphTime(attack: BossAttack | null, enraged: boolean): number {
  if (attack === 'charge' || attack === 'chargeChain') return enraged ? BOSS_TIMING.chargeTelegraphEnraged : BOSS_TIMING.chargeTelegraph
  if (attack === 'tongue') return enraged ? BOSS_TIMING.tongueTelegraphEnraged : BOSS_TIMING.tongueTelegraph
  if (attack === 'spit') return enraged ? BOSS_TIMING.spitTelegraphEnraged : BOSS_TIMING.spitTelegraph
  if (attack === 'slam') return BOSS_TIMING.slamTrack + slamLockTime(enraged)
  if (attack === 'warcry') return enraged ? BOSS_TIMING.warcryTelegraphEnraged : BOSS_TIMING.warcryTelegraph
  if (attack === 'cleave') return enraged ? BOSS_TIMING.cleaveTelegraphEnraged : BOSS_TIMING.cleaveTelegraph
  if (attack === 'quake') return enraged ? BOSS_TIMING.quakeTelegraphEnraged : BOSS_TIMING.quakeTelegraph
  if (attack === 'hammerSwing') return enraged ? BOSS_TIMING.hammerSwingTelegraphEnraged : BOSS_TIMING.hammerSwingTelegraph
  if (attack === 'boulder') return BOSS_TIMING.boulderTelegraph
  if (attack === 'boneSpikes') return enraged ? SKELETON_KING_TIMING.boneSpikesTelegraphEnraged : SKELETON_KING_TIMING.boneSpikesTelegraph
  if (attack === 'spinSlash') return SKELETON_KING_TIMING.spinSlashTelegraph
  if (attack === 'legion') return SKELETON_KING_TIMING.legionTelegraph
  if (attack === 'flameBreath') return enraged ? BIG_DEMON_TIMING.flameBreathTelegraphEnraged : BIG_DEMON_TIMING.flameBreathTelegraph
  if (attack === 'lavaFissure') return BIG_DEMON_TIMING.lavaFissureTelegraph
  if (attack === 'leap') return BIG_DEMON_TIMING.leapTelegraph
  if (attack === 'impSummon') return BIG_DEMON_TIMING.impSummonTelegraph
  return enraged ? BOSS_TIMING.telegraphEnraged : BOSS_TIMING.telegraph
}

/** How long `attack` acts: charges (each leg), the skeleton king's spin and the big demon's breath; everything else happens at once. */
export function actTime(attack: BossAttack | null): number {
  if (attack === 'charge' || attack === 'chargeChain') return BOSS_TIMING.charge
  if (attack === 'spinSlash') return SKELETON_KING_TIMING.spinSlash
  if (attack === 'flameBreath') return BIG_DEMON_TIMING.flameBreath
  return 0
}

/** How long the boss stands after `attack`: the spin's stagger, the bone spikes' eruption, else `recover`. */
export function recoverTime(attack: BossAttack | null): number {
  if (attack === 'spinSlash') return SKELETON_KING_TIMING.spinStagger
  if (attack === 'boneSpikes') return Math.max(BOSS_TIMING.recover, BONE_SPIKE_ERUPTION)
  if (attack === 'lavaFissure') return Math.max(BOSS_TIMING.recover, FISSURE_ERUPTION)
  if (attack === 'leap') return BIG_DEMON_TIMING.leapRecover
  return BOSS_TIMING.recover
}

export const slamLockTime = (enraged: boolean): number => (enraged ? BOSS_TIMING.slamLockEnraged : BOSS_TIMING.slamLock)

/** True while a slam's warning mark still follows the player (before it locks). */
export function slamTracking(state: BossAiState): boolean {
  return state.mode === 'telegraph' && state.attack === 'slam' && state.timer > slamLockTime(state.enraged)
}

export type BossMode = 'chase' | 'telegraph' | 'act' | 'recover'

export interface BossAiState {
  mode: BossMode
  /** Seconds left in the current mode. */
  timer: number
  /** Index of the next attack in the boss's list. */
  next: number
  /** The attack being telegraphed or performed. */
  attack: BossAttack | null
  enraged: boolean
  /** Chained charge: index of the current charge (0 for every other attack). */
  leg: number
}

export const createBossAi = (): BossAiState => ({ mode: 'chase', timer: BOSS_TIMING.chase, next: 0, attack: null, enraged: false, leg: 0 })

/** What happened this step, for the world to show and resolve. */
export interface BossStep {
  state: BossAiState
  /** A telegraph started for this attack (show the warning, lock the target). */
  warn: BossAttack | null
  /** This attack fires now (charges start moving). */
  fire: BossAttack | null
  /** The boss just enraged. */
  enraged: boolean
}

export function stepBossAi(prev: BossAiState, dt: number, hpFraction: number, attacks: readonly BossAttack[]): BossStep {
  let state = { ...prev, timer: prev.timer - dt }
  let enraged = false
  if (!state.enraged && hpFraction <= BOSS_ENRAGE_AT) {
    state = { ...state, enraged: true, timer: Math.min(state.timer, state.mode === 'chase' ? BOSS_TIMING.chaseEnraged : state.timer) }
    enraged = true
  }
  if (state.timer > 0 || attacks.length === 0) return { state, warn: null, fire: null, enraged }
  switch (state.mode) {
    case 'chase': {
      const attack = attacks[state.next % attacks.length] ?? null
      return {
        state: { ...state, mode: 'telegraph', attack, timer: telegraphTime(attack, state.enraged) },
        warn: attack,
        fire: null,
        enraged,
      }
    }
    case 'telegraph':
      return {
        state: { ...state, mode: 'act', timer: actTime(state.attack) },
        warn: null,
        fire: state.attack,
        enraged,
      }
    case 'act':
      // a chained charge stops, re-aims (a new warning) and goes again until all its charges are done
      if (state.attack === 'chargeChain' && state.leg + 1 < CHAIN_CHARGES) {
        return {
          state: { ...state, mode: 'telegraph', leg: state.leg + 1, timer: state.enraged ? BOSS_TIMING.chainReaimEnraged : BOSS_TIMING.chainReaim },
          warn: 'chargeChain',
          fire: null,
          enraged,
        }
      }
      return { state: { ...state, mode: 'recover', timer: recoverTime(state.attack) }, warn: null, fire: null, enraged }
    case 'recover':
      return {
        state: { ...state, mode: 'chase', attack: null, leg: 0, next: state.next + 1, timer: state.enraged ? BOSS_TIMING.chaseEnraged : BOSS_TIMING.chase },
        warn: null,
        fire: null,
        enraged,
      }
  }
}

/** Directions for the bullet patterns: a full ring, one turn of a spiral wave, or a fan aimed at `aim`. */
export function bulletAngles(attack: 'ring' | 'spiral' | 'fan', aim: number, wave = 0): number[] {
  if (attack === 'ring') return Array.from({ length: 12 }, (_, i) => (i / 12) * Math.PI * 2)
  if (attack === 'spiral') return Array.from({ length: 8 }, (_, i) => (i / 8) * Math.PI * 2 + wave * 0.25)
  const spread = (50 * Math.PI) / 180
  return Array.from({ length: 5 }, (_, i) => aim - spread / 2 + (spread * i) / 4)
}

/** Did a slam at `center` hit a player at `p` (with the player's body radius)? */
export function slamHits(center: { x: number; y: number }, p: { x: number; y: number }, playerRadius: number): boolean {
  return Math.hypot(p.x - center.x, p.y - center.y) <= BOSS_SLAM_RADIUS + playerRadius
}

/** Spiral volleys: the first fires with the attack, the rest follow on the battle clock. */
export const BOSS_SPIRAL_WAVES = 3
export const BOSS_SPIRAL_GAP = 0.16

/** Remaining spiral volleys of one attack. */
export interface SpiralState {
  wave: number
  timer: number
}

/** After wave 0 has fired. */
export const startSpiral = (): SpiralState | null => (BOSS_SPIRAL_WAVES > 1 ? { wave: 1, timer: BOSS_SPIRAL_GAP } : null)

/** Advances the schedule; `fire` is the wave index due this step (at most one per step). */
export function stepSpiral(state: SpiralState, dt: number): { state: SpiralState | null; fire: number | null } {
  const timer = state.timer - dt
  if (timer > 0) return { state: { ...state, timer }, fire: null }
  const next = state.wave + 1
  return { state: next < BOSS_SPIRAL_WAVES ? { wave: next, timer: timer + BOSS_SPIRAL_GAP } : null, fire: state.wave }
}

/** Tongue: a straight lane from the boss, locked when the warning starts. */
export const TONGUE_LENGTH = 160
/** Half the lane width. Wider than the drawn tongue (12 px) on purpose, so it is harder to slip past; the warning lane shows the full 18 px. */
export const TONGUE_HALF_WIDTH = 9
/** Damage relative to the boss's contact damage. */
export const TONGUE_DAMAGE = 0.8
/** Seconds the pull takes; the player cannot steer meanwhile. */
export const TONGUE_PULL_TIME = 0.25
/** The pull stops this far in front of the boss's body. */
export const TONGUE_PULL_GAP = 20

export function tongueHits(from: Point, dir: Point, p: Point, playerRadius: number): boolean {
  const along = (p.x - from.x) * dir.x + (p.y - from.y) * dir.y
  if (along < 0 || along > TONGUE_LENGTH) return false
  return Math.abs((p.x - from.x) * dir.y - (p.y - from.y) * dir.x) <= TONGUE_HALF_WIDTH + playerRadius
}

export function pullTarget(from: Point, dir: Point, bossRadius: number): Point {
  return { x: from.x + dir.x * (bossRadius + TONGUE_PULL_GAP), y: from.y + dir.y * (bossRadius + TONGUE_PULL_GAP) }
}

/** Pull only from afar: a player already inside the stop point keeps control. */
export function shouldPull(from: Point, dir: Point, p: Point, bossRadius: number): boolean {
  return (p.x - from.x) * dir.x + (p.y - from.y) * dir.y > bossRadius + TONGUE_PULL_GAP
}

/** Where the pulled player is at progress t (0..1), easing out. */
export function pullPosition(from: Point, to: Point, t: number): Point {
  const k = 1 - (1 - Math.min(1, Math.max(0, t))) ** 2
  return { x: from.x + (to.x - from.x) * k, y: from.y + (to.y - from.y) * k }
}

/** Slam jump: peak height of the arc (world px) and the crouch that precedes it. */
export const JUMP_HEIGHT = 40
export const CROUCH_SCALE = { x: 1.1, y: 0.85 }

export interface JumpPose {
  /** Ground position (eased from `from` to `to`). */
  x: number
  y: number
  /** How far the body is lifted above the ground position. */
  lift: number
  /** Shadow size relative to its resting size: 1 on the ground, smallest at the peak. */
  shadowScale: number
}

/** Where a jumper is at progress t (clamped 0..1): ease-in-out along the ground, a parabola of height `height` for the lift. */
export function jumpPose(from: Point, to: Point, t: number, height: number): JumpPose {
  const k = Math.min(1, Math.max(0, t))
  const e = k < 0.5 ? 2 * k * k : 1 - (-2 * k + 2) ** 2 / 2
  const lift = 4 * height * k * (1 - k)
  return { x: from.x + (to.x - from.x) * e, y: from.y + (to.y - from.y) * e, lift, shadowScale: 1 - 0.4 * (4 * k * (1 - k)) }
}
