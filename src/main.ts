import Phaser from 'phaser'
import 'galmuri/dist/galmuri.css'
import { startDevBattle } from './game/dev/devBattle'
import { BattleScene } from './game/scenes/BattleScene'
import { BattleUiScene } from './game/scenes/BattleUiScene'
import { BootScene } from './game/scenes/BootScene'
import { VIEW_H, VIEW_W } from './game/view'

async function start(): Promise<void> {
  await Promise.all(['10px Galmuri9', '12px Galmuri11', '8px GalmuriMono7'].map((f) => document.fonts.load(f))).catch(() => undefined)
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
    scene: [BootScene, BattleScene, BattleUiScene],
    callbacks: { preBoot: (game) => game.registry.set('onReady', startDevBattle) },
  })
}

void start()
