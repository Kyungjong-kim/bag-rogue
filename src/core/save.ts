import { BOARD_H, BOARD_W, STAGING_SLOTS, STAGING_SLOTS_MAX } from './constants'
import { CHARACTERS } from './data/characters'
import { isBagPiece, isItemId } from './data/items'
import { GROWTH_CAPS, GROWTH_MAX, NO_MODS, PERKS, UNLOCKS, V1_UPGRADE_KEYS, V1_UPGRADE_MAX, growthCap, perkDef, refundV1Upgrades } from './data/meta'
import { STAGE_ORDER, isAvailable } from './data/stages'
import type { MetaState, PerkId, RunState, StageId, UnlockId } from './types'
import { unlockedStages } from './unlocks'

/** Current layout of both saves; v1-v4 saves are converted on load. */
export const SAVE_VERSION = 5
export type ParseError = 'invalidJson' | 'unsupportedVersion' | 'invalidShape'
export type Parsed<T> = { ok: true; data: T } | { ok: false; error: ParseError }

const UNLOCK_IDS: readonly UnlockId[] = UNLOCKS.map((u) => u.id)
const PERK_IDS: readonly PerkId[] = PERKS.map((p) => p.id)
const isStageId = (v: unknown): v is StageId => typeof v === 'string' && (STAGE_ORDER as readonly string[]).includes(v)

export function serialize(data: MetaState | RunState): string {
  return JSON.stringify(data)
}

/**
 * Older meta saves step up one version at a time: v1 → v2 (refund removed upgrades), v2 → v3 (swamp stage),
 * v3 → v4 (theme ids), v4 → v5 (nothing changed in meta; the run save gained `pieces`). Anything not shaped like its
 * version is returned unchanged for the shape check to judge.
 */
export function migrateMeta(raw: unknown): unknown | null {
  if (!isRecord(raw)) return null
  if (raw.version === SAVE_VERSION) return raw
  if (raw.version !== 1 && raw.version !== 2 && raw.version !== 3 && raw.version !== 4) return null
  const v2 = raw.version === 1 ? metaV1ToV2(raw) : raw
  const v3 = isRecord(v2) && v2.version === 2 ? metaV2ToV3(v2) : v2
  const v4 = isRecord(v3) && v3.version === 3 ? metaV3ToV4(v3) : v3
  return isRecord(v4) && v4.version === 4 ? { ...v4, version: 5 } : v4
}

function metaV1ToV2(raw: Record<string, unknown>): unknown {
  const { upgrades, ...rest } = raw
  // Only a well-formed v1 save is converted; anything else stays v1 and fails the shape check as corrupt.
  if (!isInt(raw.stars) || raw.stars < 0 || !isRecord(upgrades) || !V1_UPGRADE_KEYS.every((k) => inRange(upgrades[k], 0, V1_UPGRADE_MAX))) return raw
  const refund = refundV1Upgrades(upgrades as Record<(typeof V1_UPGRADE_KEYS)[number], number>)
  return { ...rest, version: 2, stars: raw.stars + refund, gold: 0, level: 0, perks: [] }
}

/** v2 → v3: the swamp sits before the crypt, so a save that already opened the crypt opens the swamp too. */
function metaV2ToV3(raw: Record<string, unknown>): Record<string, unknown> {
  const best = isRecord(raw.best) ? { ...raw.best, swamp: 0 } : raw.best
  const unlocked = Array.isArray(raw.unlocked) && raw.unlocked.includes('crypt') && !raw.unlocked.includes('swamp') ? [...raw.unlocked, 'swamp'] : raw.unlocked
  return { ...raw, version: 3, best, unlocked }
}

/**
 * v3 → v4: stage ids become theme ids (crypt → dungeon). Stage unlocks move from `unlocked` to `stages`; an opened
 * crypt also opens the themes before the dungeon. Nothing re-locks: the result is merged with the computed unlocks.
 */
function metaV3ToV4(raw: Record<string, unknown>): Record<string, unknown> {
  if (!isRecord(raw.best) || !Array.isArray(raw.unlocked)) return raw
  const { forest, swamp, crypt } = raw.best
  const best = Object.fromEntries(Object.entries({ forest, swamp, dungeon: crypt }).filter(([, v]) => v !== undefined))
  const old: unknown[] = raw.unlocked
  const stages: StageId[] = ['forest']
  if (old.includes('swamp')) stages.push('swamp')
  if (old.includes('crypt')) stages.push('camp', 'fortress', 'dungeon')
  const unlocked = old.filter((id) => id !== 'swamp' && id !== 'crypt')
  return { ...raw, version: 4, best, stages: unlockedStages({ best: best as MetaState['best'], stages }), unlocked }
}

/**
 * v1 run → v3 (no modifiers before meta progress); v2 run → v3 (nothing else changed); v3 → v4 (crypt → dungeon);
 * v4 → v5 (`pieces`: no piece is still movable, so what was attached stays attached).
 */
export function migrateRun(raw: unknown): unknown | null {
  if (!isRecord(raw)) return null
  if (raw.version === SAVE_VERSION) return raw
  const v3 = raw.version === 1 ? { ...raw, version: 3, mods: NO_MODS, startValue: 0 } : raw.version === 2 ? { ...raw, version: 3 } : raw
  const v4 = v3.version === 3 ? { ...v3, version: 4, stageId: v3.stageId === 'crypt' ? 'dungeon' : v3.stageId } : v3
  if (v4.version !== 4) return null
  return { ...v4, version: 5, pieces: [] }
}

export function parseMeta(text: string): Parsed<MetaState> {
  return parseWith(text, migrateMeta, isMetaState)
}

export function parseRun(text: string): Parsed<RunState> {
  return parseWith(text, migrateRun, isRunState)
}

function parseWith<T>(text: string, migrate: (raw: unknown) => unknown | null, guard: (v: unknown) => v is T): Parsed<T> {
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
  const { perks, best, tutorial, unlocked, stages } = v
  return (
    v.version === SAVE_VERSION &&
    isInt(v.stars) &&
    v.stars >= 0 &&
    isInt(v.gold) &&
    v.gold >= 0 &&
    inRange(v.level, 0, GROWTH_MAX) &&
    Array.isArray(perks) &&
    perks.every((id) => PERK_IDS.includes(id)) &&
    new Set(perks).size === perks.length &&
    // Level and perks must agree: no level beyond the opened caps, no perk above the level that unlocks it.
    (v.level as number) <= growthCap(perks as PerkId[]) &&
    (perks as PerkId[]).every((id) => (v.level as number) >= (GROWTH_CAPS[perkDef(id).tier - 1] ?? GROWTH_MAX)) &&
    Array.isArray(unlocked) &&
    unlocked.every((id) => UNLOCK_IDS.includes(id)) &&
    isRecord(best) &&
    Object.entries(best).every(([k, n]) => isStageId(k) && inRange(n, 0, 7)) &&
    Array.isArray(stages) &&
    stages.every(isStageId) &&
    isRecord(tutorial) &&
    typeof tutorial.firstPrep === 'boolean' &&
    typeof tutorial.firstAccessory === 'boolean'
  )
}

export function isRunState(v: unknown): v is RunState {
  if (!isRecord(v)) return false
  const { bag, staging, shop, pool } = v
  return (
    v.version === SAVE_VERSION &&
    isInt(v.seed) &&
    typeof v.characterId === 'string' &&
    Object.hasOwn(CHARACTERS, v.characterId) &&
    isStageId(v.stageId) &&
    isAvailable(v.stageId) &&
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
    staging.length >= STAGING_SLOTS &&
    staging.length <= STAGING_SLOTS_MAX &&
    staging.every((s) => s === null || isOwned(s)) &&
    isRecord(shop) &&
    Array.isArray(shop.offers) &&
    shop.offers.every((o) => o === null || (typeof o === 'string' && isItemId(o))) &&
    isInt(shop.rerolls) &&
    isInt(v.bagPiecesBought) &&
    isInt(v.nextUid) &&
    isInt(v.coinsEarned) &&
    isStar(v.bestStar) &&
    isMods(v.mods) &&
    isInt(v.startValue) &&
    v.startValue >= 0 &&
    Array.isArray(v.pieces) &&
    v.pieces.every(isPiece)
  )
}

function isPiece(v: unknown): boolean {
  return isRecord(v) && typeof v.uid === 'string' && typeof v.itemId === 'string' && isItemId(v.itemId) && isBagPiece(v.itemId) && isInt(v.paid) && inRange(v.x, 0, BOARD_W - 1) && inRange(v.y, 0, BOARD_H - 1) && isRotation(v.rot)
}

function isMods(v: unknown): boolean {
  if (!isRecord(v)) return false
  // Upper bounds well above anything the game grants, so a tampered save cannot make a run absurd.
  const num = (k: string, max: number) => typeof v[k] === 'number' && Number.isFinite(v[k]) && (v[k] as number) >= 0 && (v[k] as number) <= max
  return (
    num('damagePct', 100) &&
    num('attackSpeedPct', 100) &&
    num('maxHp', 500) &&
    num('armor', 50) &&
    num('accessoryPct', 100) &&
    num('bossDamagePct', 100) &&
    typeof v.freeReroll === 'boolean' &&
    typeof v.sellRate === 'number' &&
    v.sellRate > 0 &&
    v.sellRate <= 1 &&
    typeof v.lastStand === 'boolean'
  )
}
