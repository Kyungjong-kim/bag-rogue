import Phaser from 'phaser'
import { themeSprites } from '../art'
import { createAnimations, createTextures } from '../assets'

/** Builds every texture from the sprite grids and the animations, then hands control to `onReady`. */
export class BootScene extends Phaser.Scene {
  constructor() {
    super('boot')
  }

  create(): void {
    createTextures(this.textures)
    createTextures(this.textures, themeSprites())
    createAnimations(this.anims)
    const onReady = this.registry.get('onReady') as ((game: Phaser.Game) => void) | undefined
    onReady?.(this.game)
  }
}
