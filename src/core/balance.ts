import { checkBagPiecePlacement, checkItemPlacement, fitsInBag, freeCellCount, itemAt } from './bag/grid'
import { computeLoadout, type Loadout } from './bag/loadout'
import { BOARD_H, BOARD_W, BOSS_REACHED, BOSS_TIME_LIMIT, WAVE_COUNT } from './constants'
import { ITEMS, isBagPiece } from './data/items'
import { stageDef, type SpawnRule, type StageDef } from './data/stages'
import { applyRun, createRun, summarizeRun } from './run'
import { priceOf, rerollCost, rollOffers } from './shop'
import type { CharacterId, ItemId, MetaState, Rotation, RunCommand, RunState, StageId, WeaponId } from './types'

/** Tuning constants of the approximate combat model. */
export const MODEL = {
  /** Contact hits per second = HIT_K * pressure^2, capped. Pressure = incoming enemy HP/s ÷ player DPS. */
  HIT_K: 0.25,
  HIT_CAP: 4,
  /** Boss contact hits per second. */
  BOSS_HIT_RATE: 0.2,
} as const

export function effectiveDps(loadout: Loadout): number {
  return loadout.weapons.reduce((sum, w) => sum + (w.damage / w.cooldown) * w.hits * w.strikes + (w.burn ? w.burn.dps * w.hits : 0), 0)
}

export function singleTargetDps(loadout: Loadout): number {
  return loadout.weapons.reduce((sum, w) => sum + (w.damage / w.cooldown) * w.strikes + (w.burn ? w.burn.dps : 0), 0)
}

export interface Estimate {
  alive: boolean
  kills: number
  coins: number
  damageTaken: number
}

function pressure(stage: StageDef, spawns: SpawnRule[], hpMult: number, seconds: number, loadout: Loadout): Estimate {
  let hpPerSec = 0
  let countPerSec = 0
  let damageWeighted = 0
  let coinWeighted = 0
  for (const rule of spawns) {
    const enemy = stage.enemies[rule.enemyId]
    if (!enemy) continue
    const rate = 1 / rule.every
    hpPerSec += enemy.hp * hpMult * stage.hpScale * rate
    countPerSec += rate
    damageWeighted += enemy.damage * rate
    coinWeighted += enemy.coinChance * enemy.coinAmount * rate
  }
  const dps = Math.max(effectiveDps(loadout), 0.001)
  const avgHp = hpPerSec / countPerSec
  const kills = Math.min(countPerSec * seconds, (dps * seconds) / avgHp)
  const p = hpPerSec / dps
  const hitsPerSec = Math.min(MODEL.HIT_CAP, MODEL.HIT_K * p * p)
  const damagePerHit = Math.max(1, damageWeighted / countPerSec - loadout.player.armor)
  const damageTaken = Math.max(0, (hitsPerSec * damagePerHit - loadout.player.regen) * seconds)
  return { alive: damageTaken < loadout.player.maxHp, kills, coins: Math.floor((kills * coinWeighted) / countPerSec), damageTaken }
}

export function estimateWave(stageId: StageId, index: number, loadout: Loadout): Estimate {
  const stage = stageDef(stageId)
  const wave = stage.waves[index - 1]
  if (!wave) throw new Error(`No wave ${index} in ${stageId}`)
  return pressure(stage, wave.spawns, wave.hpMult, wave.duration, loadout)
}

export function estimateBoss(stageId: StageId, loadout: Loadout): Estimate & { seconds: number } {
  const stage = stageDef(stageId)
  const boss = stage.enemies[stage.boss.enemyId]
  if (!boss) throw new Error(`Bad boss data in ${stageId}`)
  const seconds = stage.boss.hp / Math.max(singleTargetDps(loadout), 0.001)
  const fight = Math.min(seconds, BOSS_TIME_LIMIT)
  const minions = pressure(stage, stage.boss.minions, stage.boss.minionHpMult, fight, loadout)
  const bossDamage = MODEL.BOSS_HIT_RATE * Math.max(1, boss.damage - loadout.player.armor) * fight
  const damageTaken = minions.damageTaken + bossDamage
  const alive = damageTaken < loadout.player.maxHp && seconds <= BOSS_TIME_LIMIT
  return { ...minions, alive, damageTaken, seconds }
}

// ---------------------------------------------------------------------------
// Bots: drive the real run reducer with the estimate model standing in for combat.

/** A prep decision maker for the simulation; meta progress reaches it through `run.mods`. */
export type Strategy = (run: RunState) => RunState

export interface SimResult {
  won: boolean
  reached: number
  finalDps: number
  coinsEarned: number
}

export function simulateRun(options: {
  seed: number
  characterId: CharacterId
  stageId: StageId
  meta: MetaState
  strategy: Strategy
}): SimResult {
  let run = createRun(options)
  const loadoutOf = (r: RunState) => computeLoadout(r.bag, r.characterId, r.mods)
  for (let guard = 0; guard < 50; guard++) {
    const phase = run.phase
    if (phase.type === 'wave') {
      const est = estimateWave(run.stageId, phase.index, loadoutOf(run))
      run = applyRun(run, { type: 'waveEnded', coins: est.coins, alive: est.alive }).state
    } else if (phase.type === 'prep') {
      run = options.strategy(run)
      run = applyRun(run, { type: 'nextWave' }).state
    } else if (phase.type === 'boss') {
      const est = estimateBoss(run.stageId, loadoutOf(run))
      run = applyRun(run, { type: 'bossEnded', coins: est.coins, win: est.alive }).state
    } else {
      break
    }
  }
  const summary = summarizeRun(run)
  return {
    won: summary?.won ?? false,
    reached: summary?.reached ?? BOSS_REACHED,
    finalDps: effectiveDps(loadoutOf(run)),
    coinsEarned: run.coinsEarned,
  }
}

/** Rectangles look the same turned twice; shaped bag pieces need all four. */
const ROTATIONS: readonly Rotation[] = [0, 1]
const ALL_ROTATIONS: readonly Rotation[] = [0, 1, 2, 3]

/** Every legal place command for a staged item (including merges). */
function placements(run: RunState, uid: string): RunCommand[] {
  const owned = run.staging.find((s) => s?.uid === uid)
  if (!owned) return []
  const commands: RunCommand[] = []
  for (let y = 0; y < BOARD_H; y++) {
    for (let x = 0; x < BOARD_W; x++) {
      for (const rot of isBagPiece(owned.itemId) ? ALL_ROTATIONS : ROTATIONS) {
        if (isBagPiece(owned.itemId)) {
          if (!checkBagPiecePlacement(run.bag, x, y, rot, owned.itemId)) commands.push({ type: 'place', uid, x, y, rot })
          continue
        }
        const target = itemAt(run.bag, x, y)
        const merge = target && target.itemId === owned.itemId && target.star === owned.star && target.star < 3
        // The bot only places inside the bag (the workspace outside would block the next wave).
        const fits = fitsInBag(run.bag, owned.itemId, x, y, rot) && !checkItemPlacement(run.bag, owned.itemId, x, y, rot)
        if (merge || fits) commands.push({ type: 'place', uid, x, y, rot })
      }
    }
  }
  return commands
}

/** Score = DPS weighted by how safely the next fight goes. */
function score(run: RunState, nextWave: number): number {
  const loadout = computeLoadout(run.bag, run.characterId, run.mods)
  const est = nextWave <= WAVE_COUNT ? estimateWave(run.stageId, nextWave, loadout) : estimateBoss(run.stageId, loadout)
  const margin = Math.max(-1, Math.min(1, (loadout.player.maxHp - est.damageTaken) / loadout.player.maxHp))
  return effectiveDps(loadout) * (1.5 + margin)
}

function bestPlacement(run: RunState, uid: string, nextWave: number): RunState | null {
  let best: RunState | null = null
  let bestScore = Number.NEGATIVE_INFINITY
  for (const command of placements(run, uid)) {
    const next = applyRun(run, command).state
    const s = score(next, nextWave)
    if (s > bestScore) {
      best = next
      bestScore = s
    }
  }
  return best
}

/** Buys whatever raises the score most per coin; expands the bag when it is nearly full. */
export function greedyStrategy(filter: (itemId: ItemId) => boolean = () => true): Strategy {
  return (start) => {
    let run = start
    const nextWave = run.phase.type === 'prep' ? run.phase.index + 1 : WAVE_COUNT + 1
    for (let step = 0; step < 30; step++) {
      const base = score(run, nextWave)
      let choice: RunState | null = null
      let choiceValue = 0
      run.shop.offers.forEach((itemId, slot) => {
        if (!itemId || !filter(itemId) || priceOf(run, itemId) > run.coins) return
        const bought = applyRun(run, { type: 'buy', slot })
        const boughtEvent = bought.events.find((e) => e.type === 'bought')
        if (!boughtEvent || boughtEvent.type !== 'bought') return
        const placed = bestPlacement(bought.state, boughtEvent.uid, nextWave)
        if (!placed) return
        const value =
          isBagPiece(itemId)
            ? freeCellCount(run.bag) < 2
              ? Number.MAX_SAFE_INTEGER - priceOf(run, itemId) // any piece will do: the cheapest
              : 0
            : (score(placed, nextWave) - base) / priceOf(run, itemId)
        if (value > choiceValue) {
          choice = placed
          choiceValue = value
        }
      })
      if (choice) {
        run = choice
        continue
      }
      if (run.shop.rerolls < 2 && run.coins >= rerollCost(run) + 8) {
        run = applyRun(run, { type: 'reroll' }).state
        continue
      }
      break
    }
    return run
  }
}

/** Greedy buyer that may only ever see (and buy) one weapon; accessories and bag pieces stay allowed. */
export function monoWeaponStrategy(weaponId: WeaponId): Strategy {
  const greedy = greedyStrategy((item) => item === weaponId || ITEMS[item].kind !== 'weapon')
  return (start) => {
    const pool = [weaponId, ...start.pool.filter((id) => ITEMS[id].kind === 'accessory')]
    const restricted: RunState = { ...start, pool }
    const run: RunState = { ...restricted, shop: { ...start.shop, offers: rollOffers(restricted) } }
    return greedy(run)
  }
}

export const noSpendStrategy: Strategy = (run) => run
