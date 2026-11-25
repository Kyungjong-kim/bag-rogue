import { createBag } from '../core/bag/grid'
import { stageDef, type EnemyId } from '../core/data/stages'
import type { BagState, PlacedItem, StageId, Star, WeaponId } from '../core/types'

/** Adjacent accessories the training panel can switch on for every weapon. */
export type TrainingAccessory = 'whetstone' | 'feather' | 'fire-charm'

/** What the training room (dev `?dev=training`) fields: weapon copies, accessories and how many enemies to keep. */
export interface TrainingSetup {
  weapons: Partial<Record<WeaponId, { count: number; star: Star }>>
  accessories: Record<TrainingAccessory, boolean>
  enemies: number
  /** One enemy kind to keep on the field; null = the stage's first-wave mix. */
  enemyId: EnemyId | null
  /** `boss` runs the stage's boss round instead of a wave. */
  mode: 'wave' | 'boss'
}

export const defaultTraining = (): TrainingSetup => ({
  weapons: { dagger: { count: 1, star: 1 }, spear: { count: 1, star: 1 } },
  accessories: { whetstone: false, feather: false, 'fire-charm': false },
  enemies: 5,
  enemyId: null,
  mode: 'wave',
})

/** The stage's non-boss enemies (elites included), in data order, for the training room's enemy select. */
export function trainingEnemyOptions(stageId: StageId): { id: EnemyId; name: string }[] {
  const stage = stageDef(stageId)
  return (Object.keys(stage.enemies) as EnemyId[]).filter((id) => id !== stage.boss.enemyId).map((id) => ({ id, name: stage.enemies[id]?.name ?? id }))
}

/**
 * A bag that turns the setup into a real loadout: each weapon copy gets its own 3-wide column, with the
 * whetstone on its left, the feather on its right and the fire charm above, so each accessory touches
 * exactly that weapon (weapons hang down from row 1, so even the 1×3 hammer fits).
 */
export function trainingBag(setup: TrainingSetup): BagState {
  const items: PlacedItem[] = []
  const place = (uid: string, itemId: PlacedItem['itemId'], x: number, y: number, star: Star = 1) => items.push({ uid, itemId, star, paid: 0, x, y, rot: 0 })
  let column = 0
  for (const [id, pick] of Object.entries(setup.weapons)) {
    if (!pick) continue
    for (let n = 0; n < pick.count; n++, column++) {
      const x = column * 3 + 1
      place(`w${column}`, id as WeaponId, x, 1, pick.star)
      if (setup.accessories.whetstone) place(`a${column}w`, 'whetstone', x - 1, 1)
      if (setup.accessories.feather) place(`a${column}f`, 'feather', x + 1, 1)
      if (setup.accessories['fire-charm']) place(`a${column}c`, 'fire-charm', x, 0)
    }
  }
  const bag = createBag(Math.max(1, column * 3), 4)
  bag.items = items
  return bag
}

/** Damage dealt over a sliding window of `window` seconds. */
export interface DpsMeter {
  window: number
  hits: { t: number; amount: number }[]
}

export const createDpsMeter = (window: number): DpsMeter => ({ window, hits: [] })

export function recordDamage(meter: DpsMeter, t: number, amount: number): void {
  meter.hits.push({ t, amount })
}

/** Damage per second over the last window (or the time so far, while the window is still filling). */
export function meterDps(meter: DpsMeter, now: number): number {
  const from = now - meter.window
  meter.hits = meter.hits.filter((h) => h.t > from)
  const span = Math.min(meter.window, now)
  if (span <= 0) return 0
  return meter.hits.reduce((sum, h) => sum + h.amount, 0) / span
}
