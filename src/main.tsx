import Phaser from 'phaser'
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import 'galmuri/dist/galmuri.css'
import './ui/app.css'
import { randomSeed } from './core/rng'
import { createScreenStore } from './flow/screen'
import { GameSession } from './flow/session'
import { startDevBattle } from './game/dev/devBattle'
import { startDevTraining } from './game/dev/devTraining'
import { startFlow } from './game/flow'
import { BattleScene } from './game/scenes/BattleScene'
import { BattleUiScene } from './game/scenes/BattleUiScene'
import { BootScene } from './game/scenes/BootScene'
import { PrepScene } from './game/scenes/PrepScene'
import { VIEW_H, VIEW_W } from './game/view'
import { browserStorage } from './save/storage'
import { App } from './ui/App'

async function start(): Promise<void> {
  await Promise.all(['10px Galmuri9', '12px Galmuri11', 'bold 12px Galmuri11', '8px GalmuriMono7'].map((f) => document.fonts.load(f))).catch(() => undefined)
  const query = new URLSearchParams(window.location.search)
  const devBattle = import.meta.env.DEV && query.get('dev') === 'battle'
  // ?dev=training (dev only): endless deathless battle with a weapon panel, for checking weapons.
  const devTraining = import.meta.env.DEV && query.get('dev') === 'training'
  // ?bot=1 (dev only): a bot moves in battle and shops in prep, for watching the game.
  const autopilot = import.meta.env.DEV && query.get('bot') === '1'
  // ?speed=N (dev only): run battles N× faster, for measuring difficulty with the bot.
  const devSpeed = import.meta.env.DEV ? Math.min(8, Math.max(1, Number(query.get('speed') ?? 1) || 1)) : 1
  const session = new GameSession({ storage: browserStorage(), randomSeed })
  const screens = createScreenStore()
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') session.flush()
  })
  window.addEventListener('pagehide', () => session.flush())
  // __loadNotices: what loading reported, before any screen consumes session.notices (for e2e checks).
  if (import.meta.env.DEV) Object.assign(window, { __session: session, __screens: screens, __loadNotices: [...session.notices] })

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
    scene: [BootScene, BattleScene, BattleUiScene, PrepScene],
    callbacks: {
      preBoot: (game) => {
        game.registry.set('autopilot', autopilot)
        game.registry.set('devSpeed', devSpeed)
        game.registry.set('onReady', (g: Phaser.Game) => {
          if (import.meta.env.DEV) Object.assign(window, { __battle: () => g.scene.getScene('battle') })
          if (devBattle) return startDevBattle(g)
          if (devTraining) return startDevTraining(g)
          const goTo = startFlow(g, session, screens)
          const root = document.getElementById('ui')
          if (root) createRoot(root).render(<StrictMode><App session={session} screens={screens} goTo={goTo} /></StrictMode>)
        })
      },
    },
  })
}

void start()
