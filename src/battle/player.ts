import type { PlayerLoadout } from '../core/bag/loadout'
import { PLAYER_IFRAMES } from './constants'

export interface PlayerState {
  hp: number
  maxHp: number
  armor: number
  regen: number
  /** Seconds of invulnerability left. */
  iframes: number
}

export function createPlayerState(player: PlayerLoadout): PlayerState {
  return { hp: player.maxHp, maxHp: player.maxHp, armor: player.armor, regen: player.regen, iframes: 0 }
}

/** Contact damage after armor; never below 1. */
export function mitigated(raw: number, armor: number): number {
  return Math.max(1, raw - armor)
}

/** Applies a hit unless invulnerable. Returns the damage taken (0 when blocked by i-frames). */
export function hurt(state: PlayerState, raw: number): number {
  if (state.iframes > 0 || state.hp <= 0) return 0
  const dmg = mitigated(raw, state.armor)
  state.hp = Math.max(0, state.hp - dmg)
  state.iframes = PLAYER_IFRAMES
  return dmg
}

/** Advances i-frames and regeneration by `dt` seconds. */
export function tickPlayer(state: PlayerState, dt: number): void {
  state.iframes = Math.max(0, state.iframes - dt)
  if (state.hp > 0) state.hp = Math.min(state.maxHp, state.hp + state.regen * dt)
}

export function isDead(state: PlayerState): boolean {
  return state.hp <= 0
}
