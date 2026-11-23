import Phaser from 'phaser'
import { createAnimations, preloadAssets } from '../assets'

/** Loads assets and animations, then hands control to `onReady` (set via the game registry). */
export class BootScene extends Phaser.Scene {
  constructor() {
    super('boot')
  }

  preload(): void {
    preloadAssets(this.load)
  }

  create(): void {
    createAnimations(this.anims)
    const onReady = this.registry.get('onReady') as ((game: Phaser.Game) => void) | undefined
    onReady?.(this.game)
  }
}
