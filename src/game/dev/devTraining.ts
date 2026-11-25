import type Phaser from 'phaser'
import { BATTLE_ENDED, type BattleConfig } from '../../battle/config'
import { defaultTraining, trainingBag, trainingEnemyOptions, type TrainingAccessory } from '../../battle/training'
import { computeLoadout } from '../../core/bag/loadout'
import { ACCESSORIES, WEAPONS } from '../../core/data/items'
import { NO_MODS } from '../../core/data/meta'
import { stageDef, type EnemyId } from '../../core/data/stages'
import type { StageId, Star, WeaponId } from '../../core/types'
import { availableOrder } from '../../core/unlocks'
import type { BattleScene } from '../scenes/BattleScene'

const ENEMY_COUNTS = [1, 5, 15] as const
const STAGE_IDS: StageId[] = availableOrder()
const TRAINING_ACCESSORIES: readonly TrainingAccessory[] = ['whetstone', 'feather', 'fire-charm']

const STYLE = `
#training { position: fixed; top: 8px; right: 8px; width: 196px; max-height: calc(100vh - 16px); overflow: auto; padding: 8px;
  background: rgba(27, 33, 72, 0.92); color: #f4f4f4; font: 12px Galmuri11, monospace; z-index: 10; }
#training h3 { margin: 6px 0 4px; font-size: 12px; color: #ffcd75; }
#training .row { display: flex; align-items: center; gap: 4px; margin: 2px 0; }
#training .row span { flex: 1; }
#training select, #training button { font: inherit; background: #333c57; color: #f4f4f4; border: 1px solid #566c86; }
#training button { width: 100%; margin-top: 8px; padding: 2px; cursor: pointer; }
`

const choices = (values: readonly { value: string; label: string }[], selected: string) =>
  values.map((v) => `<option value="${v.value}"${v.value === selected ? ' selected' : ''}>${v.label}</option>`).join('')

const options = (values: readonly number[], selected: number, label: (v: number) => string) =>
  values.map((v) => `<option value="${v}"${v === selected ? ' selected' : ''}>${label(v)}</option>`).join('')

/** Dev training room (`?dev=training`): an endless, deathless battle with a panel to swap weapons live. */
export function startDevTraining(game: Phaser.Game): void {
  let setup = defaultTraining()
  const stageParam = new URLSearchParams(window.location.search).get('stage')
  let stageId: StageId = STAGE_IDS.find((s) => s === stageParam) ?? 'forest'
  const loadout = () => computeLoadout(trainingBag(setup), 'squire', NO_MODS)
  const scene = () => game.scene.getScene('battle') as BattleScene
  const start = () => {
    const config: BattleConfig = { stageId, round: setup.mode === 'boss' ? { kind: 'boss' } : { kind: 'wave', index: 1 }, characterId: 'squire', loadout: loadout(), seed: 1, training: { enemies: setup.enemies, enemyId: setup.enemyId } }
    game.scene.stop('battle-ui')
    game.scene.start('battle', config)
  }
  // The pause menu's "end run" finishes the round; come straight back with the same setup.
  game.events.on(BATTLE_ENDED, start)

  const style = document.createElement('style')
  style.textContent = STYLE
  document.head.append(style)
  const panel = document.createElement('div')
  panel.id = 'training'
  document.body.append(panel)

  const render = () => {
    const weapons = (Object.keys(WEAPONS) as WeaponId[])
      .map((id) => {
        const pick = setup.weapons[id] ?? { count: 0, star: 1 }
        return `<div class="row"><span>${WEAPONS[id].name}</span>
          <select data-weapon="${id}" data-field="count">${options([0, 1, 2, 3], pick.count, (v) => `×${v}`)}</select>
          <select data-weapon="${id}" data-field="star">${options([1, 2, 3], pick.star, (v) => `★${v}`)}</select></div>`
      })
      .join('')
    const accessories = TRAINING_ACCESSORIES.map(
      (id) => `<label class="row"><input type="checkbox" data-accessory="${id}"${setup.accessories[id] ? ' checked' : ''}><span>${ACCESSORIES[id].name}</span></label>`,
    ).join('')
    const stages = choices(STAGE_IDS.map((id) => ({ value: id, label: stageDef(id).name })), stageId)
    const kinds = choices([{ value: '', label: '무작위 (1웨이브)' }, ...trainingEnemyOptions(stageId).map((e) => ({ value: e.id, label: e.name }))], setup.enemyId ?? '')
    const modes = choices([{ value: 'wave', label: '웨이브' }, { value: 'boss', label: '보스' }], setup.mode)
    panel.innerHTML = `<h3>스테이지</h3><div class="row"><select data-stage>${stages}</select></div>
      <h3>무기</h3>${weapons}<h3>모든 무기에 붙이기</h3>${accessories}
      <h3>적</h3><div class="row"><span>유지 수</span><select data-enemies>${options(ENEMY_COUNTS, setup.enemies, (v) => `${v}마리`)}</select></div>
      <div class="row"><span>종류</span><select data-kind>${kinds}</select></div>
      <div class="row"><span>모드</span><select data-mode>${modes}</select></div>
      <button type="button" data-boss>보스 소환</button>
      <button type="button" data-reset>초기화</button>`
  }

  panel.addEventListener('change', (event) => {
    const el = event.target as HTMLInputElement | HTMLSelectElement
    const weapon = el.dataset.weapon as WeaponId | undefined
    if (weapon) {
      const pick = setup.weapons[weapon] ?? { count: 0, star: 1 as Star }
      const value = Number(el.value)
      setup = { ...setup, weapons: { ...setup.weapons, [weapon]: el.dataset.field === 'count' ? { ...pick, count: value } : { ...pick, star: value as Star } } }
    } else if (el.dataset.accessory) {
      const id = el.dataset.accessory as TrainingAccessory
      setup = { ...setup, accessories: { ...setup.accessories, [id]: (el as HTMLInputElement).checked } }
    } else if ('stage' in el.dataset) {
      stageId = el.value as StageId
      setup = { ...setup, enemyId: null }
      render()
      start()
      return
    } else if ('mode' in el.dataset) {
      setup = { ...setup, mode: el.value as 'wave' | 'boss' }
      render()
      start()
      return
    } else if ('kind' in el.dataset) {
      setup = { ...setup, enemyId: (el.value || null) as EnemyId | null }
      render()
      start()
      return
    } else if ('enemies' in el.dataset) {
      setup = { ...setup, enemies: Number(el.value) }
      scene().setTrainingEnemies(setup.enemies, setup.enemyId)
    }
    scene().setTrainingLoadout(loadout())
    // Hand the keyboard back to the game so WASD moves the player again.
    el.blur()
  })
  panel.addEventListener('click', (event) => {
    const target = event.target as HTMLElement
    if (target.closest('[data-boss]')) {
      // Always available: switches to boss mode (if needed) and starts a fresh boss round.
      setup = { ...setup, mode: 'boss' }
      render()
      start()
    } else if (target.closest('[data-reset]')) {
      setup = defaultTraining()
      render()
      start()
    }
  })

  render()
  start()
}
