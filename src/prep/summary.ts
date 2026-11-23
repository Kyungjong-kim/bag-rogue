import { computeLoadout } from '../core/bag/loadout'
import { effectiveDps } from '../core/balance'
import type { RunState, UpgradeKey } from '../core/types'

export interface LoadoutSummary {
  dps: number
  armor: number
  maxHp: number
  regen: number
}

/** Numbers for the prep screen's loadout line (same model as the balance simulation). */
export function loadoutSummary(run: RunState, upgrades: Record<UpgradeKey, number>): LoadoutSummary {
  const loadout = computeLoadout(run.bag, run.characterId, upgrades)
  return {
    dps: Math.round(effectiveDps(loadout)),
    armor: loadout.player.armor,
    maxHp: loadout.player.maxHp,
    regen: loadout.player.regen,
  }
}

export interface SummaryChange {
  /** e.g. "피해/초 +12" or "방어 -1". */
  label: string
  better: boolean
}

const SUMMARY_LABELS: readonly [keyof LoadoutSummary, string][] = [
  ['dps', '피해/초'],
  ['armor', '방어'],
  ['maxHp', '체력'],
  ['regen', '회복'],
]

/** What changed between two summaries, for the brief green/red flash after a drop (spec §4.4). */
export function summaryChanges(before: LoadoutSummary, after: LoadoutSummary): SummaryChange[] {
  const changes: SummaryChange[] = []
  for (const [key, name] of SUMMARY_LABELS) {
    const diff = Math.round((after[key] - before[key]) * 10) / 10
    if (diff !== 0) changes.push({ label: `${name} ${diff > 0 ? '+' : ''}${diff}`, better: diff > 0 })
  }
  return changes
}
