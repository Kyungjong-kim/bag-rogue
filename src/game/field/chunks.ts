import Phaser from 'phaser'
import { candlesIn } from '../../battle/dungeon'
import { DIRT_SPAN, FIELD_CHUNK, FLOOR_SETS, FIELD_TILE, FIELD_TILES, campMarksIn, chunkLayout, dirtMask, propColliders, type ChunkLayout, type GroundMark, type FloorSet, type PlacedProp, type WorldCollider } from '../../battle/fieldDeco'
import { gridToRgba, type Sprite } from '../art/grid'
import { paintMeadowDirt } from '../art/custom/forest'
import { DEPTH, entityDepth } from '../depth'

interface Chunk {
  rt: Phaser.GameObjects.RenderTexture
  /**
   * Props, then the camp's tents and war drums (unless the battle's camp gimmicks draw those), then the fortress's arrow
   * towers, then the dungeon's chests, living tombs and candle rings (the same: unless the battle's gimmicks draw them).
   */
  props: Phaser.GameObjects.Image[]
  colliders: WorldCollider[]
}

/** Chunks kept around the view, and new chunks built per frame once the field is up (dirt painting is the costly part). */
const MARGIN_CHUNKS = 1
const BUILDS_PER_FRAME = 1
/** Largest collider half-extent on either axis (camp double fence rect hw 33, bog pool water up to rx 25.5 + offset), so a lookup finds colliders whose centre lies just outside the range. */
const MAX_COLLIDER_R = 36

const keyOf = (cx: number, cy: number): string => `${cx},${cy}`

/** Per-set painter for the dirt layer (trails and clearings); a set without one has no dirt layer. */
const GROUND_PAINTERS: Partial<Record<FloorSet, (mask: Uint8Array, span: number, ox: number, oy: number) => Sprite>> = {
  meadow: paintMeadowDirt,
}

/** Endless layered floor: 256 px chunks (RenderTexture) around the camera, props y-sorted as sprites, colliders per chunk. */
export class ChunkFloor {
  private readonly chunks = new Map<string, Chunk>()
  private readonly stamp: Phaser.GameObjects.Image

  constructor(
    private readonly scene: Phaser.Scene,
    private readonly set: FloorSet,
    private readonly seed: number,
    /**
     * Draw the camp's tents and drums, the fortress's towers and the dungeon's chests, living tombs and candle rings here
     * (false when the battle's gimmicks own their art; colliders stay either way, except the chests', which go with the art).
     */
    private readonly gimmickArt = true,
  ) {
    this.stamp = scene.make.image({ add: false }, false).setOrigin(0, 0)
  }

  /** Builds missing chunks around `view` (all of them when `all`, else the nearest few) and drops the ones left behind. */
  update(view: { x: number; y: number; width: number; height: number }, all = false): void {
    const x0 = Math.floor(view.x / FIELD_CHUNK) - MARGIN_CHUNKS
    const x1 = Math.floor((view.x + view.width) / FIELD_CHUNK) + MARGIN_CHUNKS
    const y0 = Math.floor(view.y / FIELD_CHUNK) - MARGIN_CHUNKS
    const y1 = Math.floor((view.y + view.height) / FIELD_CHUNK) + MARGIN_CHUNKS
    for (const [key, chunk] of this.chunks) {
      const [cx = 0, cy = 0] = key.split(',').map(Number)
      if (cx >= x0 && cx <= x1 && cy >= y0 && cy <= y1) continue
      this.destroyChunk(chunk)
      this.chunks.delete(key)
    }
    const missing: { cx: number; cy: number; d: number }[] = []
    const mx = (view.x + view.width / 2) / FIELD_CHUNK - 0.5
    const my = (view.y + view.height / 2) / FIELD_CHUNK - 0.5
    for (let cy = y0; cy <= y1; cy++) {
      for (let cx = x0; cx <= x1; cx++) if (!this.chunks.has(keyOf(cx, cy))) missing.push({ cx, cy, d: Math.hypot(cx - mx, cy - my) })
    }
    missing.sort((a, b) => a.d - b.d)
    for (const m of missing.slice(0, all ? missing.length : BUILDS_PER_FRAME)) this.chunks.set(keyOf(m.cx, m.cy), this.build(m.cx, m.cy))
  }

  /** Prop colliders (world px) within `range` of a point, from the live chunks. */
  near(x: number, y: number, range: number): WorldCollider[] {
    const reach = range + MAX_COLLIDER_R
    const out: WorldCollider[] = []
    for (let cy = Math.floor((y - reach) / FIELD_CHUNK); cy <= Math.floor((y + reach) / FIELD_CHUNK); cy++) {
      for (let cx = Math.floor((x - reach) / FIELD_CHUNK); cx <= Math.floor((x + reach) / FIELD_CHUNK); cx++) {
        for (const c of this.chunks.get(keyOf(cx, cy))?.colliders ?? []) if (Math.abs(c.x - x) <= reach && Math.abs(c.y - y) <= reach) out.push(c)
      }
    }
    return out
  }

  destroy(): void {
    for (const chunk of this.chunks.values()) this.destroyChunk(chunk)
    this.chunks.clear()
    this.stamp.destroy()
  }

  private destroyChunk(chunk: Chunk): void {
    chunk.rt.destroy()
    for (const p of chunk.props) p.destroy()
  }

  private build(cx: number, cy: number): Chunk {
    const { set, seed } = this
    const layout = chunkLayout(set, cx, cy, seed)
    const ox = cx * FIELD_CHUNK
    const oy = cy * FIELD_CHUNK
    const rt = this.scene.add.renderTexture(ox, oy, FIELD_CHUNK, FIELD_CHUNK).setOrigin(0, 0).setDepth(DEPTH.floor)
    this.paint(rt, layout, cx, cy)
    const image = (p: PlacedProp, key: string): Phaser.GameObjects.Image =>
      this.scene.add.image(ox + p.x, oy + p.y, key).setOrigin(0.5, 1).setDepth(entityDepth(oy + p.y))
    // dungeon candle rings whose centre is in this chunk: the floor candles stand round the candelabrum
    const rings = layout.candles.length > 0 ? candlesIn({ x: ox, y: oy, w: FIELD_CHUNK - 1, h: FIELD_CHUNK - 1 }, seed).filter((q) => q.x >= ox && q.x < ox + FIELD_CHUNK && q.y >= oy && q.y < oy + FIELD_CHUNK) : []
    const at = (x: number, y: number, key: string): Phaser.GameObjects.Image => this.scene.add.image(x, y, key).setOrigin(0.5, 1).setDepth(entityDepth(y))
    // a closed chest (training room; in battle the dungeon gimmicks draw the round's few chests)
    const chestKey = 'chest_full_open_anim_f0'
    const props = [
      // living tombs stand glowing (first frame) until the tomb gimmick takes their art over
      ...layout.props.filter((p) => !p.living || this.gimmickArt).map((p) => image(p, p.living ? `${set}_tomb_${p.kind}_0` : `${set}_prop_${p.kind}`)),
      ...(this.gimmickArt ? layout.tents.map((p) => image(p, `${set}_tent`)) : []),
      ...(this.gimmickArt ? layout.drums.map((p) => image(p, `${set}_drum`)) : []),
      // arrow towers stand intact until the tower gimmick takes their art over
      ...(this.gimmickArt ? layout.towers.map((p) => image(p, `${set}_tower`)) : []),
      ...(this.gimmickArt && this.scene.textures.exists(chestKey) ? layout.chests.map((p) => image(p, chestKey)) : []),
      ...(this.gimmickArt ? layout.candles.map((p) => image(p, `${set}_candelabrum_0`)) : []),
      ...(this.gimmickArt ? rings.flatMap((q) => q.candles.map((c) => at(c.x, c.y, `${set}_ring_candle_0`))) : []),
    ]
    // when the battle's gimmicks own the art they also own the chests (only the round's first few are placed)
    return { rt, props, colliders: propColliders(set, cx, cy, seed, this.gimmickArt) }
  }

  /** Layers 1-3: base tiles, lush patches, dirt, decals. */
  private paint(rt: Phaser.GameObjects.RenderTexture, layout: ChunkLayout, cx: number, cy: number): void {
    const { set, stamp } = this
    const put = (key: string, x: number, y: number, flip = false): void => {
      stamp.setTexture(key).setPosition(x, y).setFlipX(flip)
      rt.batchDraw(stamp)
    }
    // the dirt is unique to this chunk: a throwaway texture, gone once drawn
    const painter = GROUND_PAINTERS[set]
    const dirtKey = `${set}_dirt_${cx}_${cy}`
    if (painter) {
      const dirt = painter(dirtMask(set, cx, cy, this.seed), DIRT_SPAN, cx * FIELD_CHUNK, cy * FIELD_CHUNK)
      const { width, height, data } = gridToRgba(dirt)
      const canvas = this.scene.textures.createCanvas(dirtKey, width, height)
      const ctx = canvas?.getContext()
      if (!canvas || !ctx) throw new Error(`Cannot create texture ${dirtKey}`)
      ctx.putImageData(new ImageData(new Uint8ClampedArray(data), width, height), 0, 0)
      canvas.refresh()
    }

    rt.beginDraw()
    layout.base.forEach((tile, i) => put(`${set}_base_${tile}`, (i % FIELD_TILES) * FIELD_TILE, Math.floor(i / FIELD_TILES) * FIELD_TILE))
    // the camp's world-space marks (trodden earth under the patches, the scorch over them), drawn by every chunk they overlap
    const marks = campMarksIn(set, { x: cx * FIELD_CHUNK, y: cy * FIELD_CHUNK, w: FIELD_CHUNK, h: FIELD_CHUNK }, this.seed)
    const putMark = (m: GroundMark): void => {
      const key = `${set}_patch_${m.kind}`
      const img = this.scene.textures.get(key).getSourceImage()
      put(key, Math.round(m.x - cx * FIELD_CHUNK - img.width / 2), Math.round(m.y - cy * FIELD_CHUNK - img.height / 2))
    }
    const scorch = FLOOR_SETS[set].groundMarks?.scorch.kind
    for (const m of marks) if (m.kind !== scorch) putMark(m)
    for (const p of layout.patches) put(`${set}_patch_${p.kind}`, p.x, p.y, p.flip)
    for (const m of marks) if (m.kind === scorch) putMark(m)
    if (painter) put(dirtKey, 0, 0)
    // the cursed rings' faint glyph, on the floor of every chunk it overlaps
    if (FLOOR_SETS[set].candleRings) {
      const glyph = `${set}_glyph_ring`
      const size = this.scene.textures.get(glyph).getSourceImage().width
      for (const q of candlesIn({ x: cx * FIELD_CHUNK, y: cy * FIELD_CHUNK, w: FIELD_CHUNK, h: FIELD_CHUNK }, this.seed)) {
        put(glyph, q.x - cx * FIELD_CHUNK - size / 2, q.y - cy * FIELD_CHUNK - size / 2)
      }
    }
    for (const d of layout.decals) put(`${set}_decal_${d.kind}`, d.x, d.y, d.flip)
    rt.endDraw()
    if (painter) this.scene.textures.remove(dirtKey)
  }
}
