/**
 * Copies the bag/shop icons from Alex's 16x16 RPG Item Pack 1 and 2 into public/assets/items/<itemId>.png.
 * Usage: node scripts/copy-item-icons.ts <pack-1 folder> <pack-2 folder>
 */
import { copyFileSync, existsSync, mkdirSync } from 'node:fs'
import { join } from 'node:path'
import { ITEM_ICON_SOURCES } from '../src/game/assets.ts'

const [pack1, pack2] = process.argv.slice(2)
if (!pack1 || !pack2 || !existsSync(pack1) || !existsSync(pack2)) {
  console.error('usage: node scripts/copy-item-icons.ts <16x16 RPG Item Pack folder> <16x16 RPG Item Pack 2 folder>')
  process.exit(1)
}
const target = join('public', 'assets', 'items')
mkdirSync(target, { recursive: true })
const entries = Object.entries(ITEM_ICON_SOURCES)
for (const [id, { pack, index }] of entries) {
  const nn = String(index).padStart(2, '0')
  const source = pack === 'A1' ? join(pack1, `Item__${nn}.png`) : join(pack2, `Item_${nn}.png`)
  copyFileSync(source, join(target, `${id}.png`))
}
console.log(`copied ${entries.length} icons to ${target}`)
