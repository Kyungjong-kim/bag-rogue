import { ITEMS, STAR_DAMAGE, chainTargetsAt, type AccessoryEffect, type WeaponPattern } from '../core/data/items'
import type { ItemId, RejectReason, RunMods, Star } from '../core/types'

export const REJECT_MESSAGES: Readonly<Record<RejectReason, string>> = {
  wrongPhase: '지금은 할 수 없어요',
  notEnoughCoins: '코인이 부족해요',
  stagingFull: '대기칸이 가득 찼어요',
  emptySlot: '이미 산 칸이에요',
  unknownItem: '알 수 없는 아이템이에요',
  itemsOutsideBag: '가방 밖(구매하지 않은 칸)의 아이템을 정리해야 출발할 수 있어요',
  blocked: '다른 아이템과 겹쳐요',
  notTouchingBag: '가방 조각은 가방에 맞닿게 놓아야 해요',
  outOfBoard: '더 넓힐 수 없는 자리예요',
  bagPieceNotInStaging: '가방 조각은 대기칸에서 놓아요',
  cannotCombine: '같은 아이템·같은 ★끼리만 합성할 수 있어요',
  cannotSwap: '같은 모양의 아이템끼리만 자리를 바꿀 수 있어요',
  maxLevel: '이미 최대 단계예요',
  notEnoughGold: '골드가 부족해요',
  levelCapped: '돌파해야 더 올릴 수 있어요',
  levelTooLow: '성장 레벨이 부족해요',
  alreadyOwned: '이미 가지고 있어요',
  notEnoughStars: '별이 부족해요',
  invalidAmount: '잘못된 코인 값이에요',
  pieceHoldsItems: '위에 아이템이 있는 가방 조각은 옮길 수 없어요',
  bagWouldSplit: '가방이 둘로 끊어져서 옮길 수 없어요',
}

const PATTERN_TEXT: Readonly<Record<WeaponPattern, string>> = {
  stab: '가장 가까운 적을 찌름',
  arc: '앞쪽 120°를 벰',
  projectile: '화살을 쏨',
  pierce: '직선으로 관통',
  boomerang: '던졌다가 돌아오며 관통',
  spin: '몸 주위를 회전',
  explosion: '적 위치에 범위 폭발',
  chain: '번개 연쇄', // the target count depends on the star: see itemLines
}

/** One decimal at most: 36, 9.6, 5.4. */
const num = (v: number): number => Math.round(v * 10) / 10

function effectText(effect: AccessoryEffect, power: number): string {
  switch (effect.kind) {
    case 'damagePct':
      return `닿은 무기 피해 +${num(effect.value * power)}%`
    case 'attackSpeedPct':
      return `닿은 무기 공격속도 +${num(effect.value * power)}%`
    case 'burn':
      return `닿은 무기 적중 시 화상 ${effect.duration}초 (초당 ${num(effect.dps * power)})`
    case 'armor':
      return `방어 +${num(effect.value * power)}`
    case 'maxHp':
      return `최대 체력 +${num(effect.value * power)}`
    case 'regen':
      return `체력 회복 +${num(effect.value * power)}/초`
    case 'magnet':
      return `코인 끌어오는 범위 +${num(effect.value * power)}`
    case 'coinPct':
      return `코인 획득 +${num(effect.value * power)}%`
  }
}

export function itemTitle(itemId: ItemId, star: Star = 1): string {
  const name = ITEMS[itemId].name
  return star > 1 ? `${name} ★${star}` : name
}

export function shapeLabel(itemId: ItemId): string {
  const def = ITEMS[itemId]
  if (def.kind === 'bagPiece' && def.shape) return `${def.shape.length}칸`
  return `${def.w}×${def.h}`
}

/** The run modifiers that change an item's own numbers (growth damage/attack speed, accessory boost). */
export type ItemMods = Pick<RunMods, 'damagePct' | 'attackSpeedPct' | 'accessoryPct'>
const BASE: ItemMods = { damagePct: 0, attackSpeedPct: 0, accessoryPct: 0 }

/** Short lines for cards and the long-press tooltip, with this run's modifiers applied (the summary line agrees). */
export function itemLines(itemId: ItemId, star: Star = 1, mods: ItemMods = BASE): string[] {
  const def = ITEMS[itemId]
  if (def.kind === 'weapon') {
    const damage = num(def.damage * STAR_DAMAGE[star] * (1 + mods.damagePct / 100))
    const raw = def.cooldown / (1 + mods.attackSpeedPct / 100)
    const cooldown = raw < 1 ? Math.round(raw * 100) / 100 : num(raw)
    const pattern = def.pattern === 'chain' ? `적 ${chainTargetsAt(star)}명까지 번개 연쇄` : PATTERN_TEXT[def.pattern]
    return [`피해 ${damage} · ${cooldown}초`, `사거리 ${def.range}`, pattern]
  }
  if (def.kind === 'accessory') return [effectText(def.effect, STAR_DAMAGE[star] * (1 + mods.accessoryPct / 100))]
  const cells = def.shape?.length ?? def.w * def.h
  return [`가방 칸 ${cells}개 추가`, '가방 바깥에 맞닿게 놓기']
}
