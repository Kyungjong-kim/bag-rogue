import type { BattleConfig } from '../battle/config'
import type { Round } from '../battle/enemies'
import { toRunCommand, type BattleResult } from '../battle/result'
import { computeLoadout } from '../core/bag/loadout'
import { BOSS_REACHED } from '../core/constants'
import { applyMeta, createMeta } from '../core/meta'
import { hashSeed } from '../core/rng'
import { applyRun, createRun, summarizeRun } from '../core/run'
import type { CharacterId, MetaCommand, MetaEvent, MetaState, RunCommand, RunEvent, RunState, RunSummary, StageId, UnlockId, WeaponId } from '../core/types'
import { clearRun, createDebouncer, loadMeta, loadRun, writeMeta, writeRun, type Debouncer, type KeyValueStorage } from '../save/storage'
import { Store } from '../store/store'

/** The run commands the prep screen may send; leaving prep goes through nextWave(), ending a run through reportBattle(). */
export type PrepCommand = Extract<RunCommand, { type: 'buy' | 'sell' | 'reroll' | 'place' | 'unplace' | 'combine' | 'swap' }>

export interface RunChoice {
  characterId: CharacterId
  stageId: StageId
  /** With the "추가 시작 무기" perk. */
  startWeapon?: WeaponId | null
}

export interface RunOutcome {
  summary: RunSummary
  starsGained: number
  unlocked: UnlockId[]
  stagesUnlocked: StageId[]
}

/** Where the app should be right now. */
export type Step =
  | { kind: 'idle' }
  | { kind: 'battle'; config: BattleConfig }
  | { kind: 'prep' }
  | { kind: 'result'; outcome: RunOutcome }

export const NOTICES = {
  metaCorrupt: '저장 데이터를 불러오지 못해 진행 기록을 새로 시작합니다',
  runCorrupt: '진행 중이던 런을 불러오지 못했습니다',
  unavailable: '저장소를 쓸 수 없어 진행 상황이 저장되지 않습니다',
  interrupted: '라운드 도중 종료되어 그 라운드에서 런이 끝났습니다',
} as const

export interface SessionOptions {
  storage: KeyValueStorage | null
  randomSeed: () => number
  /** Debounce for saving the run during prep (spec §5: 300 ms). */
  runSaveDelayMs?: number
}

const DEFAULT_CHOICE: RunChoice = { characterId: 'squire', stageId: 'forest' }

/**
 * Engine-free game flow: owns the meta and run stores, saves them, turns run phases into
 * battle configs, records battle results and settles finished runs into meta progress.
 */
export class GameSession {
  readonly meta: Store<MetaState, MetaCommand, MetaEvent>
  readonly notices: string[] = []
  private runStore: Store<RunState, RunCommand, RunEvent> | null = null
  private outcome: RunOutcome | null = null
  private choice: RunChoice = DEFAULT_CHOICE
  private readonly storage: KeyValueStorage | null
  private readonly randomSeed: () => number
  private readonly runSaver: Debouncer
  private unsubscribeRun: (() => void) | null = null

  constructor(options: SessionOptions) {
    this.storage = options.storage
    this.randomSeed = options.randomSeed
    this.runSaver = createDebouncer(() => this.saveRunNow(), options.runSaveDelayMs ?? 300)

    const meta = loadMeta(this.storage)
    if (meta.kind === 'corrupt') this.notices.push(NOTICES.metaCorrupt)
    if (meta.kind === 'unavailable') this.notices.push(NOTICES.unavailable)
    this.meta = new Store(meta.kind === 'loaded' ? meta.data : createMeta(), applyMeta)
    this.meta.subscribe((_events, state) => writeMeta(this.storage, state))

    const run = loadRun(this.storage)
    if (run.kind === 'corrupt') this.notices.push(NOTICES.runCorrupt)
    if (run.kind === 'loaded') this.resume(run.data)
  }

  get run(): RunState | null {
    return this.runStore?.getState() ?? null
  }

  get lastChoice(): RunChoice {
    return this.choice
  }

  step(): Step {
    const run = this.run
    if (!run) return this.outcome ? { kind: 'result', outcome: this.outcome } : { kind: 'idle' }
    const round = roundOf(run)
    if (round) return { kind: 'battle', config: this.battleConfig(run, round) }
    return { kind: 'prep' }
  }

  startRun(choice: RunChoice = this.choice): Step {
    this.choice = choice
    this.outcome = null
    const run = createRun({ seed: this.randomSeed(), characterId: choice.characterId, stageId: choice.stageId, meta: this.meta.getState(), startWeapon: choice.startWeapon ?? null })
    this.attachRun(run)
    this.saveRunNow()
    return this.step()
  }

  /** Records a finished battle round and returns the next step. */
  reportBattle(result: BattleResult): Step {
    const run = this.run
    const round = run && roundOf(run)
    if (!this.runStore || !round) return this.step()
    this.runStore.dispatch(toRunCommand(round, result))
    this.settleIfOver()
    // Entering prep is a save point (spec §5); settled runs are already cleared.
    if (this.run?.phase.type === 'prep') {
      this.runSaver.cancel()
      this.saveRunNow()
    }
    return this.step()
  }

  /** Shop, bag and staging commands during prep. Returns the run events (including rejections). */
  dispatchPrep(command: PrepCommand): RunEvent[] {
    return this.runStore?.dispatch(command) ?? []
  }

  /** Dev bot: lets a balance strategy shop and place for this prep, then starts the next round. */
  autoPrep(strategy: (run: RunState) => RunState): Step {
    const run = this.run
    if (!this.runStore || !run || run.phase.type !== 'prep') return this.step()
    this.runStore.replace(strategy(run))
    return this.nextWave()
  }

  /** Leaves prep for the next wave (or the boss). The run is saved immediately in its battle phase. */
  nextWave(): Step {
    this.runStore?.dispatch({ type: 'nextWave' })
    this.runSaver.cancel()
    this.saveRunNow()
    return this.step()
  }

  /** Prep → 스테이지 포기: ends the run as a loss at the current prep and settles it. No-op without a run. */
  abandonRun(): Step {
    if (!this.runStore) return this.step()
    this.runStore.dispatch({ type: 'abandon' })
    this.settleIfOver()
    return this.step()
  }

  dismissResult(): Step {
    this.outcome = null
    return this.step()
  }

  /** Settings → 모든 기록 삭제: drops the run and all meta progress (stars, gold, growth, perks, unlocks, records, tutorial). */
  resetProgress(): Step {
    this.detachRun()
    this.outcome = null
    clearRun(this.storage)
    this.meta.replace(createMeta())
    return this.step()
  }

  /** Writes any pending run save now (tab hidden / page closing). */
  flush(): void {
    this.runSaver.flush()
  }

  private resume(run: RunState): void {
    this.choice = { characterId: run.characterId, stageId: run.stageId }
    this.attachRun(run)
    if (run.phase.type === 'wave' || run.phase.type === 'boss') {
      // No mid-round resume (spec §2.1/§5): the round counts as lost where it was interrupted.
      this.notices.push(NOTICES.interrupted)
      this.runStore?.dispatch({ type: 'abandon' })
    }
    this.settleIfOver()
  }

  private attachRun(run: RunState): void {
    this.unsubscribeRun?.()
    const store = new Store(run, applyRun)
    this.unsubscribeRun = store.subscribe(() => this.runSaver.schedule())
    this.runStore = store
  }

  private settleIfOver(): void {
    const run = this.run
    const summary = run && summarizeRun(run)
    if (!summary) return
    const events = this.meta.dispatch({ type: 'runFinished', summary })
    let starsGained = 0
    const unlocked: UnlockId[] = []
    const stagesUnlocked: StageId[] = []
    for (const e of events) {
      if (e.type === 'starsChanged') starsGained += e.delta
      if (e.type === 'unlocked') unlocked.push(e.id)
      if (e.type === 'stageUnlocked') stagesUnlocked.push(e.id)
    }
    this.outcome = { summary, starsGained, unlocked, stagesUnlocked }
    this.detachRun()
    clearRun(this.storage)
  }

  private detachRun(): void {
    this.runSaver.cancel()
    this.unsubscribeRun?.()
    this.unsubscribeRun = null
    this.runStore = null
  }

  private saveRunNow(): void {
    const run = this.run
    if (run) writeRun(this.storage, run)
  }

  private battleConfig(run: RunState, round: Round): BattleConfig {
    const index = round.kind === 'boss' ? BOSS_REACHED : round.index
    return {
      stageId: run.stageId,
      characterId: run.characterId,
      round,
      loadout: computeLoadout(run.bag, run.characterId, run.mods),
      seed: hashSeed(run.seed, index),
    }
  }
}

function roundOf(run: RunState): Round | null {
  if (run.phase.type === 'wave') return { kind: 'wave', index: run.phase.index }
  if (run.phase.type === 'boss') return { kind: 'boss' }
  return null
}
