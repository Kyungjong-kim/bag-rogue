import Phaser from 'phaser'
import 'galmuri/dist/galmuri.css'
import { randomSeed } from './core/rng'
import { GameSession } from './flow/session'
import { startDevBattle } from './game/dev/devBattle'
import { startFlow } from './game/flow'
import { BattleScene } from './game/scenes/BattleScene'
import { BattleUiScene } from './game/scenes/BattleUiScene'
import { BootScene } from './game/scenes/BootScene'
import { PrepScene } from './game/scenes/PrepScene'
import { ResultScene } from './game/scenes/ResultScene'
import { VIEW_H, VIEW_W } from './game/view'
import { browserStorage } from './save/storage'

async function start(): Promise<void> {
  await Promise.all(['10px Galmuri9', '12px Galmuri11', '8px GalmuriMono7'].map((f) => document.fonts.load(f))).catch(() => undefined)
  const devBattle = import.meta.env.DEV && new URLSearchParams(window.location.search).get('dev') === 'battle'
  const session = new GameSession({ storage: browserStorage(), randomSeed })
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') session.flush()
  })
  window.addEventListener('pagehide', () => session.flush())
  // __loadNotices: what loading reported, before any scene consumes session.notices (for e2e checks).
  if (import.meta.env.DEV) Object.assign(window, { __session: session, __loadNotices: [...session.notices] })

  new Phaser.Game({
    type: Phaser.AUTO,
    parent: 'app',
    width: VIEW_W,
    height: VIEW_H,
    backgroundColor: '#1a1c2c',
    pixelArt: true,
    roundPixels: true,
    scale: { mode: Phaser.Scale.FIT, autoCenter: Phaser.Scale.CENTER_BOTH },
    input: { activePointers: 2 },
    scene: [BootScene, BattleScene, BattleUiScene, PrepScene, ResultScene],
    callbacks: {
      preBoot: (game) =>
        game.registry.set('onReady', (g: Phaser.Game) => {
          if (import.meta.env.DEV) Object.assign(window, { __battle: () => g.scene.getScene('battle') })
          if (devBattle) startDevBattle(g)
          else startFlow(g, session)
        }),
    },
  })
}

void start()
