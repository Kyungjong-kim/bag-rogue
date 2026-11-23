import { BOARD_H, BOARD_W, STAGING_SLOTS } from './constants'
import { CHARACTERS } from './data/characters'
import { isItemId } from './data/items'
import { UPGRADE_MAX } from './data/meta'
import { STAGES } from './data/stages'
import type { MetaState, RunState, UnlockId } from './types'

export const SAVE_VERSION = 1
export type ParseError = 'invalidJson' | 'unsupportedVersion' | 'invalidShape'
export type Parsed<T> = { ok: true; data: T } | { ok: false; error: ParseError }

const UNLOCK_IDS: readonly UnlockId[] = ['hunter', 'crypt', 'lightning-orb', 'throwing-axe', 'fire-charm', 'lucky-pendant']

export function serialize(data: MetaState | RunState): string {
  return JSON.stringify(data)
}

/** Converts older layouts to the current one. Only v1 exists, so it is passed through. */
export function migrate(raw: unknown): unknown | null {
  return isRecord(raw) && raw.version === SAVE_VERSION ? raw : null
}

export function parseMeta(text: string): Parsed<MetaState> {
  return parseWith(text, isMetaState)
}

export function parseRun(text: string): Parsed<RunState> {
  return parseWith(text, isRunState)
}

function parseWith<T>(text: string, guard: (v: unknown) => v is T): Parsed<T> {
  let raw: unknown
  try {
    raw = JSON.parse(text)
  } catch {
    return { ok: false, error: 'invalidJson' }
  }
  const migrated = migrate(raw)
  if (migrated === null) return { ok: false, error: 'unsupportedVersion' }
  return guard(migrated) ? { ok: true, data: migrated } : { ok: false, error: 'invalidShape' }
}

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v)
}

const isInt = (v: unknown): v is number => Number.isInteger(v)
const inRange = (v: unknown, min: number, max: number): boolean => isInt(v) && v >= min && v <= max
const isStar = (v: unknown): boolean => v === 1 || v === 2 || v === 3
const isRotation = (v: unknown): boolean => v === 0 || v === 1 || v === 2 || v === 3
const isCellKey = (v: unknown): boolean => {
  if (typeof v !== 'string') return false
  const m = /^(\d),(\d)$/.exec(v)
  return m !== null && Number(m[1]) < BOARD_W && Number(m[2]) < BOARD_H
}

function isOwned(v: unknown): boolean {
  return isRecord(v) && typeof v.uid === 'string' && typeof v.itemId === 'string' && isItemId(v.itemId) && isStar(v.star) && isInt(v.paid)
}

function isPlaced(v: unknown): boolean {
  return isOwned(v) && isRecord(v) && inRange(v.x, 0, BOARD_W - 1) && inRange(v.y, 0, BOARD_H - 1) && isRotation(v.rot)
}

function isPhase(v: unknown): boolean {
  if (!isRecord(v)) return false
  if (v.type === 'wave' || v.type === 'prep') return inRange(v.index, 1, 5)
  if (v.type === 'lost') return inRange(v.reached, 1, 6)
  return v.type === 'boss' || v.type === 'won'
}

export function isMetaState(v: unknown): v is MetaState {
  if (!isRecord(v)) return false
  const { upgrades, best, tutorial, unlocked } = v
  return (
    v.version === 1 &&
    isInt(v.stars) &&
    v.stars >= 0 &&
    isRecord(upgrades) &&
    ['maxHp', 'startCoins', 'moveSpeed'].every((k) => inRange(upgrades[k], 0, UPGRADE_MAX)) &&
    Array.isArray(unlocked) &&
    unlocked.every((id) => UNLOCK_IDS.includes(id)) &&
    isRecord(best) &&
    Object.keys(STAGES).every((k) => inRange(best[k], 0, 7)) &&
    isRecord(tutorial) &&
    typeof tutorial.firstPrep === 'boolean' &&
    typeof tutorial.firstAccessory === 'boolean'
  )
}

export function isRunState(v: unknown): v is RunState {
  if (!isRecord(v)) return false
  const { bag, staging, shop, pool } = v
  return (
    v.version === 1 &&
    isInt(v.seed) &&
    typeof v.characterId === 'string' &&
    Object.hasOwn(CHARACTERS, v.characterId) &&
    typeof v.stageId === 'string' &&
    Object.hasOwn(STAGES, v.stageId) &&
    Array.isArray(pool) &&
    pool.every((id) => typeof id === 'string' && isItemId(id)) &&
    isPhase(v.phase) &&
    isInt(v.coins) &&
    v.coins >= 0 &&
    isRecord(bag) &&
    Array.isArray(bag.cells) &&
    bag.cells.every(isCellKey) &&
    Array.isArray(bag.items) &&
    bag.items.every(isPlaced) &&
    Array.isArray(staging) &&
    staging.length === STAGING_SLOTS &&
    staging.every((s) => s === null || isOwned(s)) &&
    isRecord(shop) &&
    Array.isArray(shop.offers) &&
    shop.offers.every((o) => o === null || (typeof o === 'string' && isItemId(o))) &&
    isInt(shop.rerolls) &&
    isInt(v.bagPiecesBought) &&
    isInt(v.nextUid) &&
    isInt(v.coinsEarned) &&
    isStar(v.bestStar)
  )
}
