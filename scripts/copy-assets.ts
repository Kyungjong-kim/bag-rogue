/**
 * Copies the 0x72 DungeonTileset II frames the game uses into public/assets/0x72.
 * Usage: node scripts/copy-assets.ts <path-to-0x72_DungeonTilesetII_v1.7/frames>
 */
import { copyFileSync, existsSync, mkdirSync } from 'node:fs'
import { join } from 'node:path'
import { ANIMATIONS, IMAGES } from '../src/game/assets.ts'

const source = process.argv[2]
if (!source || !existsSync(source)) {
  console.error('usage: node scripts/copy-assets.ts <0x72 frames folder>')
  process.exit(1)
}
const target = join('public', 'assets', '0x72')
mkdirSync(target, { recursive: true })
const files = [...ANIMATIONS.flatMap((name) => [0, 1, 2, 3].map((f) => `${name}_f${f}.png`)), ...IMAGES.map((name) => `${name}.png`)]
for (const file of files) copyFileSync(join(source, file), join(target, file))
console.log(`copied ${files.length} files to ${target}`)
