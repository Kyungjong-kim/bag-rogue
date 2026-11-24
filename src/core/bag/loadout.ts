import { BASE_MAGNET_RADIUS, BASE_MOVE_SPEED } from '../constants'
import { CHARACTERS } from '../data/characters'
import { ITEMS, STAR_DAMAGE, chainTargetsAt, type WeaponPattern } from '../data/items'
import type { BagState, CharacterId, RunMods, Star, WeaponId } from '../types'
import { areAdjacent, isInBag } from './grid'

export interface WeaponLoadout {
  uid: string
  weaponId: WeaponId
  star: Star
  damage: number
  cooldown: number
  range: number
  pattern: WeaponPattern
  hits: number
  /** Times each struck enemy is hit per attack (balance model). */
  strikes: number
  burn: { dps: number; duration: number } | null
}

export interface PlayerLoadout {
  maxHp: number
  armor: number
  regen: number
  moveSpeed: number
  magnetRadius: number
  /**
   * Extra coin fraction, e.g. 0.2 = +20%. Display only: battle must report raw coins and core
   * applies the bonus in `waveEnded` / `bossEnded`.
   */
  coinBonus: number
  /** Extra damage against the boss (%). */
  bossDamagePct: number
  /** "한 번 버티기" available in this battle. */
  lastStand: boolean
}

export interface Loadout {
  weapons: WeaponLoadout[]
  player: PlayerLoadout
}

/** Items that count in battle: only those fully inside the bag (the rest are parked in the workspace). */
const counted = (bag: BagState) => bag.items.filter((item) => isInBag(bag, item))

/** Accessory effect multiplier: its star, plus the "장신구 강화" perk. */
const accessoryPower = (star: Star, accessoryPct: number): number => STAR_DAMAGE[star] * (1 + accessoryPct / 100)

export function coinBonusOf(bag: BagState, accessoryPct = 0): number {
  let pct = 0
  for (const item of counted(bag)) {
    const def = ITEMS[item.itemId]
    if (def.kind === 'accessory' && def.effect.scope === 'global' && def.effect.kind === 'coinPct') pct += def.effect.value * accessoryPower(item.star, accessoryPct)
  }
  return pct / 100
}

/** The battle loadout of a bag, with the run's meta modifiers (growth level stats and perks). */
export function computeLoadout(bag: BagState, characterId: CharacterId, mods: RunMods): Loadout {
  const character = CHARACTERS[characterId]
  const player: PlayerLoadout = {
    maxHp: character.maxHp + mods.maxHp,
    armor: mods.armor,
    regen: 0,
    moveSpeed: BASE_MOVE_SPEED * (character.speedPct / 100),
    magnetRadius: BASE_MAGNET_RADIUS,
    coinBonus: coinBonusOf(bag, mods.accessoryPct),
    bossDamagePct: mods.bossDamagePct,
    lastStand: mods.lastStand,
  }
  for (const item of counted(bag)) {
    const def = ITEMS[item.itemId]
    if (def.kind !== 'accessory' || def.effect.scope !== 'global') continue
    const { kind } = def.effect
    const value = def.effect.value * accessoryPower(item.star, mods.accessoryPct)
    if (kind === 'armor') player.armor += value
    else if (kind === 'maxHp') player.maxHp += value
    else if (kind === 'regen') player.regen += value
    else if (kind === 'magnet') player.magnetRadius += value
  }

  const weapons: WeaponLoadout[] = []
  for (const item of counted(bag)) {
    const def = ITEMS[item.itemId]
    if (def.kind !== 'weapon') continue
    let damagePct = 0
    let speedPct = 0
    let burn: WeaponLoadout['burn'] = null
    for (const other of counted(bag)) {
      if (other.uid === item.uid) continue
      const odef = ITEMS[other.itemId]
      if (odef.kind !== 'accessory' || odef.effect.scope !== 'adjacent' || !areAdjacent(item, other)) continue
      const effect = odef.effect
      const power = accessoryPower(other.star, mods.accessoryPct)
      if (effect.kind === 'damagePct') damagePct += effect.value * power
      else if (effect.kind === 'attackSpeedPct') speedPct += effect.value * power
      else if (!burn || effect.dps * power > burn.dps) burn = { dps: effect.dps * power, duration: effect.duration }
    }
    weapons.push({
      uid: item.uid,
      weaponId: def.id,
      star: item.star,
      damage: def.damage * STAR_DAMAGE[item.star] * (1 + damagePct / 100) * (1 + mods.damagePct / 100),
      cooldown: def.cooldown / (1 + speedPct / 100) / (1 + mods.attackSpeedPct / 100),
      range: def.range,
      pattern: def.pattern,
      // a chain reaches one more enemy per star
      hits: def.pattern === 'chain' ? (def.hits * chainTargetsAt(item.star)) / chainTargetsAt(1) : def.hits,
      strikes: def.strikes ?? 1,
      burn,
    })
  }
  return { weapons, player }
}
