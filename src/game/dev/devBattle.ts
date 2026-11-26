import type Phaser from 'phaser'
import type { Round } from '../../battle/enemies'
import { toRunCommand, type BattleResult } from '../../battle/result'
import { createBag } from '../../core/bag/grid'
import { computeLoadout } from '../../core/bag/loadout'
import type { CharacterId, ItemId, PerkId, PlacedItem, Star, StageId } from '../../core/types'
import { CHARACTERS } from '../../core/data/characters'
import { DRAFT_STAGES } from '../../core/data/stages'
import { GROWTH_MAX, PERKS, runModsFor } from '../../core/data/meta'
import { availableOrder } from '../../core/unlocks'
import { BATTLE_ENDED, type BattleConfig } from '../../battle/config'

type Build = 'start' | 'mid' | 'strong'
const item = (uid: string, itemId: ItemId, x: number, y: number, star: Star = 1, rot: 0 | 1 = 0): PlacedItem => ({ uid, itemId, star, paid: 0, x, y, rot })

const BUILDS: Readonly<Record<Exclude<Build, 'start'>, PlacedItem[]>> = {
  mid: [item('a', 'longsword', 0, 0), item('b', 'whetstone', 1, 0), item('c', 'dagger', 2, 0), item('d', 'bow', 3, 0), item('e', 'feather', 4, 0), item('f', 'life-ring', 0, 2)],
  strong: [
    item('a', 'longsword', 0, 0, 2), item('b', 'whetstone', 1, 0), item('c', 'fire-staff', 2, 0, 2), item('d', 'fire-charm', 3, 0),
    item('e', 'lightning-orb', 4, 0, 2), item('f', 'feather', 5, 0), item('g', 'spear', 0, 2, 2), item('h', 'great-hammer', 1, 2),
    item('i', 'throwing-axe', 2, 2, 2), item('j', 'bow', 3, 2, 2), item('k', 'leather-armor', 4, 2), item('l', 'herb', 2, 3),
  ],
}

/**
 * Perks from `?perks=`: `none` (default), `all`, `tier1` / `tier2` / `tier3` (every perk of that tier and below, the way
 * a real meta opens them), or a comma list of perk ids. Unknown ids are skipped.
 */
export function perksFromParam(param: string | null): PerkId[] {
  const p = (param ?? 'none').trim()
  if (p === '' || p === 'none') return []
  if (p === 'all') return PERKS.map((d) => d.id)
  const tier = /^tier([123])$/.exec(p)
  if (tier) return PERKS.filter((d) => d.tier <= Number(tier[1])).map((d) => d.id)
  const ids = new Set(p.split(',').map((s) => s.trim()))
  return PERKS.filter((d) => ids.has(d.id)).map((d) => d.id)
}

/**
 * Builds a battle from URL params: ?stage=<available stage id, or a draft one (DRAFT_STAGES); crypt = dungeon>&round=1..5|boss&char=squire|hunter&build=start|mid|strong&seed=N
 * &level=0..GROWTH_MAX&perks=none|all|tier1|tier2|tier3|<id,id>&gate=1 (boss round: the stage gate opens at once). Level and perks go through `runModsFor` (the same run
 * mods a menu run gets from that meta) into `computeLoadout`; both default to none (no growth, today's dev battle).
 */
export function configFromUrl(search: string): BattleConfig {
  const q = new URLSearchParams(search)
  const wanted = q.get('stage') === 'crypt' ? 'dungeon' : q.get('stage')
  // draft themes (DRAFT_STAGES: not playable from the menu yet) are reachable here by name
  const draft = (Object.keys(DRAFT_STAGES) as StageId[]).find((s) => s === wanted)
  const stageId: StageId = availableOrder().find((s) => s === wanted) ?? draft ?? 'forest'
  const r = q.get('round') ?? '1'
  const round: Round = r === 'boss' ? { kind: 'boss' } : { kind: 'wave', index: Math.min(5, Math.max(1, Number(r) || 1)) }
  const characterId: CharacterId = q.get('char') === 'hunter' ? 'hunter' : 'squire'
  const build = (q.get('build') ?? 'start') as Build
  const bag = createBag(6, 5)
  bag.items = build === 'start' ? CHARACTERS[characterId].start.map((s, i) => item(`s${i}`, s.itemId, s.x, s.y, 1, s.rot === 1 ? 1 : 0)) : BUILDS[build] ?? []
  const level = Math.min(GROWTH_MAX, Math.max(0, Math.floor(Number(q.get('level') ?? 0) || 0)))
  const mods = runModsFor({ level, perks: perksFromParam(q.get('perks')) })
  const loadout = computeLoadout(bag, characterId, mods)
  const devGate = round.kind === 'boss' && q.get('gate') === '1'
  return { stageId, round, characterId, loadout, seed: Number(q.get('seed') ?? 1) >>> 0, ...(devGate ? { devGate } : {}) }
}

/** Dev harness: starts a battle from the URL and shows the result in a DOM overlay. */
export function startDevBattle(game: Phaser.Game): void {
  const config = configFromUrl(window.location.search)
  const overlay = document.getElementById('dev-result')
  const start = (seed: number) => {
    if (overlay) overlay.hidden = true
    game.scene.stop('battle-ui')
    game.scene.start('battle', { ...config, seed })
  }
  game.events.on(BATTLE_ENDED, (result: BattleResult) => {
    const command = toRunCommand(config.round, result)
    const battle = game.scene.getScene('battle') as unknown as { debugBossStats?: () => { bossDamage: number; bossSeconds: number; inReachSeconds: number; reach: number } } | null
    const boss = config.round.kind === 'boss' ? battle?.debugBossStats?.() : undefined
    Object.assign(window, { __lastBattle: { result, command, boss } })
    if (!overlay) return
    overlay.hidden = false
    const bossText = boss ? ` · 보스 피해 ${boss.bossDamage}, 사거리(${boss.reach}) 안 ${boss.inReachSeconds}/${boss.bossSeconds}초` : ''
    overlay.textContent = `${JSON.stringify(result)} → ${JSON.stringify(command)}${bossText} (클릭: 다시)`
    overlay.onclick = () => start(config.seed + 1)
    // Bot mode keeps the battles coming so effects can be watched hands-free.
    if (game.registry.get('autopilot') === true) window.setTimeout(() => start(config.seed + Math.floor(Math.random() * 1000)), 2000)
  })
  if (import.meta.env.DEV) Object.assign(window, { __battle: () => game.scene.getScene('battle') })
  start(config.seed)
}
