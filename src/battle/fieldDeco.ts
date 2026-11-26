import { createRandom, hashSeed } from '../core/rng'
import { chunkDrums, chunkTents, firesIn, tentsIn } from './camp'
import { candlesIn, chestClear, chestsIn, chunkChests, ringShape } from './dungeon'
import { chunkTowers, plateShape, spikesIn } from './fortress'
import { FIELD_CHUNK, FIELD_TILE, FIELD_TILES, NEIGHBOURS, PROP_GAP, PROP_SAFE_RADIUS, PROP_SPACING, inShape, latticeHash, shapeDistance, shapesClash, type Shape } from './fieldGrid'
import type { Obstacle } from './obstacles'
import { altarsIn, cracksIn, lavaIn, ventsIn } from './hellField'
import { puddlesIn } from './puddles'

export { FIELD_CHUNK, FIELD_TILE, FIELD_TILES, PROP_GAP, PROP_SAFE_RADIUS, PROP_SPACING }
/** The dirt mask carries a 1 px apron around the chunk, so a painter can see its neighbours' edge pixels. */
export const DIRT_SPAN = FIELD_CHUNK + 2

export type FloorSet = 'meadow' | 'bog' | 'camp' | 'fortress' | 'dungeon' | 'hell'

type Size = readonly [w: number, h: number]

/**
 * A footprint relative to a prop's pivot (bottom centre), following the base on the ground: round things a circle of
 * radius `r` (with `ry` an ellipse, `r` horizontal), straight and boxy things a rectangle `hw` × `hh` either side.
 */
export type Collider = { kind?: undefined; dx: number; dy: number; r: number; ry?: number } | { kind: 'rect'; dx: number; dy: number; hw: number; hh: number }

export interface FloorSetDef {
  /** Relative weights of the base tiles `${set}_base_{i}`. */
  base: readonly number[]
  /**
   * Base tiles with matching course edges (fortress flagstones): each tile's top and bottom edge, 1 = open (a tall
   * stone crosses it). Every horizontal tile edge in the world is open with chance `open` (a world-space hash, so
   * chunks line up), and each tile is drawn from the tiles whose edges match, by `base` weight.
   */
  baseEdges?: { open: number; edges: readonly (readonly [top: number, bottom: number])[] }
  /**
   * Worn variant tiles laid in rare clumps (dungeon: cracked, missing and mossy slabs; bog: sedge, moss bumps, roots,
   * wet ovals), not scattered: the world is cut into `cell`-tile squares, a square is worn with chance `clump`, and in a
   * worn square each closed-edge tile (every tile in a set without `baseEdges`)
   * turns into one of `tiles` with chance `chance` (world-space hashes, so chunks line up). Weight 0 in `base`.
   */
  wear?: { tiles: readonly number[]; cell: number; clump: number; chance: number }
  /** Ground patches under everything else (lush grass, moss, muck). Texture `${set}_patch_${kind}`. */
  patches: { kinds: Readonly<Record<string, { size: Size; weight: number }>>; count: readonly number[] }
  /** Winding dirt trails in world space: contour of noise on a `cell` lattice, gated on/off by a coarser noise; null = none. */
  trails: { cell: number; gateCell: number; halfWidth: readonly [number, number] } | null
  /**
   * Standing water: pool patches (drawn after the other patches, appended to `patches`), with rim plants placed on
   * their edge and floating decals (lily pads) only inside them. Props keep off the water.
   */
  water?: {
    /** `collider`: the water body as an ellipse relative to the pool box's centre (`dx` mirrors with the patch). */
    kinds: Readonly<Record<string, { size: Size; weight: number; collider: { dx: number; dy: number; rx: number; ry: number } }>>
    count: readonly number[]
    rim: { kinds: readonly string[]; perPool: readonly [number, number] }
    floating: { kinds: readonly string[]; perPool: readonly [number, number] }
  }
  /** Decals that grow beside props (mushrooms, moss by logs and stumps), plus twigs beside the listed tree kinds. */
  propDecals?: {
    kinds: readonly string[]
    perProp: readonly [number, number]
    twigs: readonly string[]
    twigNear: readonly string[]
    /** Decals for particular prop kinds instead of `kinds` (bones by the totem, straw by the tents; `tent` for tents). */
    byProp?: Readonly<Record<string, readonly string[]>>
    /** How far (px) beyond the footprint the decals land, min and max; default [6, 16]. */
    reach?: readonly [number, number]
  }
  /** Keep props and pools off the stage's mud puddles (same seed as the battle's `puddlesIn`). */
  avoidPuddles?: boolean
  /** Keep props and decals off the camp's fires (`firesIn`, the battle's seed). */
  avoidFires?: boolean
  /**
   * Keep props and decals off the hell gimmicks (`hellField.ts`): lava bodies, the fire vents' hit circles, the altars
   * with their floor sigil, the walkable cracks' art.
   */
  avoidHell?: boolean
  /** Place the camp's tents (`chunkTents`) and war drums (`chunkDrums`) as obstacles in `ChunkLayout.tents` / `drums`, drawn as `${set}_tent` / `${set}_drum`. */
  tents?: boolean
  /** Place the fortress's arrow towers (`chunkTowers`) as obstacles in `ChunkLayout.towers`, drawn as `${set}_tower`. */
  towers?: boolean
  /** Dungeon: treasure chests (`chunkChests`) as obstacles in `ChunkLayout.chests`, props and decals kept off their clear circle. */
  chests?: boolean
  /**
   * Dungeon: cursed candle rings (`candlesIn`): each candelabrum an obstacle in `ChunkLayout.candles` (in the chunk that
   * holds the ring's centre), props, chests and decals kept off the ring's clear area.
   */
  candleRings?: boolean
  /**
   * Camp ground marks laid in world space (`campMarksIn`, drawn by every chunk they overlap, so a chunk edge never cuts
   * them): trodden earth round each tent and rack — the biggest `trodden` kind whose ellipse, grown by `fireGap`, holds
   * no campfire, none if even the smallest does — and the scorch ring centred under each campfire.
   */
  groundMarks?: {
    trodden: Readonly<Record<string, Size>>
    near: readonly string[]
    fireGap: number
    scorch: { kind: string; size: Size }
  }
  /** Dungeon: props of these kinds become living tombs (`PlacedProp.living`) with this chance, none within `safe` px of the start. */
  livingTombs?: { kinds: readonly string[]; chance: number; safe: number }
  /** Keep props, towers and decals off the fortress's spike plates (`spikesIn`, the battle's seed), a full gap from props. */
  avoidSpikes?: boolean
  /**
   * Short runs of one prop kind in a line, a gap between pieces (low wall stretches): kind weights, chance per chunk,
   * pieces. `mix`: each piece draws its own kind (pillars and broken pillars; give them the same collider size).
   * `spacing`: pivot distance between pieces instead of end to end. `aisle`: a second, parallel run this far away.
   */
  runs?: {
    kinds: Readonly<Record<string, number>>
    chance: number
    pieces: readonly [number, number]
    mix?: boolean
    spacing?: readonly [number, number]
    aisle?: number
  }
  /** Occasional bare clearings inside one chunk (weights of 0, 1… per chunk, radius ranges in px). */
  clearings: {
    count: readonly number[]
    rx: readonly [number, number]
    ry: readonly [number, number]
    /**
     * Optional organic outline (meadow): each lobe's radius wavers with the angle (a few slow waves, `wave` px) and the edge gets
     * a fine `fine` px noise, instead of the default 9 px wobble whose cells show as straight facets. `sizes` instead
     * of `rx`/`ry` picks one of several size classes per clearing.
     */
    shape?: { wave: number; fine: number; sizes?: readonly { rx: readonly [number, number]; ry: readonly [number, number] }[] }
  }
  /** Decal kinds → sprite size. Texture `${set}_decal_${kind}`. */
  decals: Readonly<Record<string, Size>>
  /** Decal clusters: kinds drawn from, how many, how often the type is picked, keep chance on dirt, spread in px. */
  clusters: readonly { kinds: readonly string[]; count: readonly [number, number]; weight: number; onDirt: number; spread: number }[]
  decalCount: readonly [number, number]
  /** Decals that only appear next to another decal of the group (lone ones are dropped), e.g. single flowers. */
  clumpOnly: { kinds: readonly string[]; group: readonly string[]; radius: number }
  /** Tufts along dirt edges (trails and clearings), so the grass bites into the dirt. */
  edgeTufts: { kinds: readonly string[]; count: readonly [number, number] }
  /** Prop kinds → sprite size and footprint collider. Texture `${set}_prop_${kind}`; the pivot is the bottom centre. */
  props: Readonly<Record<string, { size: Size; collider: Collider }>>
  /** A grove: `trees` trees (kind weights) clumped around one spot, with this chance per chunk; `around`: neighbours on every side (crate piles) instead of stacked behind and in front. */
  grove: { kinds: Readonly<Record<string, number>>; chance: number; trees: readonly [number, number]; around?: boolean }
  /** Single props: kind weights, and weights of 0, 1, 2… per chunk. */
  scatter: { kinds: Readonly<Record<string, number>>; count: readonly number[] }
}

export const FLOOR_SETS: Readonly<Record<FloorSet, FloorSetDef>> = {
  meadow: {
    base: [5, 3, 2, 2],
    patches: {
      kinds: { lush_m: { size: [56, 32], weight: 2 }, lush_l: { size: [80, 44], weight: 2 }, lush_xl: { size: [104, 56], weight: 1 } },
      count: [1, 3, 3, 1],
    },
    trails: { cell: 300, gateCell: 520, halfWidth: [5, 11] },
    // organic outlines (the radius wavers with the angle, a fine edge noise), small and large
    clearings: {
      count: [3, 2], rx: [22, 36], ry: [14, 22],
      shape: { wave: 3, fine: 1.5, sizes: [{ rx: [14, 20], ry: [9, 13] }, { rx: [28, 38], ry: [16, 22] }] },
    },
    decals: {
      tuft_a: [6, 5], tuft_c: [4, 4], tuft_big: [9, 6], bush_a: [12, 8], bush_b: [10, 7],
      sprout_a: [5, 4], sprout_clump: [8, 4],
      flower_y: [5, 4], flower_w: [4, 5], flower_r: [5, 5], flowers_y: [9, 6], flowers_w: [8, 6], flowers_r: [7, 5],
      mushroom_r: [6, 6], mushrooms_b: [7, 5],
      pebble_a: [4, 3], pebble_b: [7, 4], twig: [7, 3], leaf: [4, 3], log: [14, 6],
    },
    // about a third of the old count, as rare mixed groups (2-3 tufts with 2-4 flowers of one colour); bare ground between
    clusters: [
      { kinds: ['tuft_a', 'tuft_c', 'tuft_big', 'flowers_y', 'flower_y', 'flowers_y', 'flower_y'], count: [4, 6], weight: 1, onDirt: 0.05, spread: 7 },
      { kinds: ['tuft_a', 'tuft_c', 'tuft_big', 'flowers_w', 'flower_w', 'flowers_w', 'flower_w'], count: [4, 6], weight: 1, onDirt: 0.05, spread: 7 },
      { kinds: ['tuft_a', 'tuft_c', 'tuft_big', 'flowers_r', 'flower_r', 'flowers_r', 'flower_r'], count: [4, 6], weight: 1, onDirt: 0.05, spread: 7 },
      { kinds: ['bush_a', 'bush_b', 'tuft_big', 'tuft_a'], count: [2, 3], weight: 1.5, onDirt: 0.05, spread: 9 },
      { kinds: ['tuft_a', 'tuft_c', 'tuft_big'], count: [2, 3], weight: 1.5, onDirt: 0.1, spread: 6 },
      { kinds: ['mushroom_r', 'mushrooms_b', 'tuft_c'], count: [2, 3], weight: 0.7, onDirt: 0.1, spread: 5 },
      { kinds: ['pebble_a', 'pebble_b', 'twig', 'leaf', 'log'], count: [1, 2], weight: 1, onDirt: 0.4, spread: 8 },
    ],
    decalCount: [22, 32],
    clumpOnly: {
      kinds: ['flower_y', 'flower_w', 'flower_r'],
      group: ['flower_y', 'flower_w', 'flower_r', 'flowers_y', 'flowers_w', 'flowers_r'],
      radius: 12,
    },
    edgeTufts: { kinds: ['tuft_a', 'tuft_c', 'tuft_big', 'sprout_a'], count: [3, 6] },
    props: {
      tree: { size: [32, 40], collider: { dx: 0, dy: -4, r: 5 } },
      tree_s: { size: [24, 30], collider: { dx: 0, dy: -3, r: 4 } },
      rock: { size: [16, 12], collider: { dx: 0, dy: -6, r: 7 } },
      stump: { size: [14, 10], collider: { dx: 0, dy: -4, r: 6 } },
    },
    grove: { kinds: { tree: 3, tree_s: 2 }, chance: 0.5, trees: [2, 4] },
    scatter: { kinds: { rock: 3, stump: 2, tree: 1 }, count: [2, 4, 3, 1] },
  },
  bog: {
    // four plain tiles, then the worn variants (sedge, moss bumps, root, three wet ovals) only in rare clumps
    base: [5, 3, 2, 2, 0, 0, 0, 0, 0, 0],
    wear: { tiles: [4, 5, 6, 7, 8, 9], cell: 4, clump: 0.25, chance: 0.35 },
    patches: {
      kinds: {
        moss_m: { size: [40, 24], weight: 2 }, moss_l: { size: [64, 36], weight: 1 },
        muck_m: { size: [36, 20], weight: 2 }, muck_l: { size: [56, 30], weight: 1 },
        // faint wet soil (the ground's value, hue toward brown): the lightest of the dark ground marks
        soil_m: { size: [32, 18], weight: 2 }, soil_l: { size: [48, 26], weight: 1 },
      },
      count: [2, 3, 3, 2],
    },
    trails: null,
    clearings: { count: [1], rx: [0, 0], ry: [0, 0] },
    water: {
      kinds: {
        pool_s: { size: [32, 18], weight: 2, collider: { dx: 0, dy: 0, rx: 10, ry: 4 } },
        pool_m: { size: [48, 26], weight: 3, collider: { dx: 1, dy: 0.5, rx: 18, ry: 7.5 } },
        pool_l: { size: [72, 38], weight: 2, collider: { dx: 2.5, dy: 0.5, rx: 25.5, ry: 13.5 } },
      },
      count: [1, 3, 4, 2],
      rim: { kinds: ['reed_a', 'reed_b', 'cattail_a', 'cattail_b', 'grass_swamp'], perPool: [2, 5] },
      floating: { kinds: ['lilypad_a', 'lilypad_b'], perPool: [1, 3] },
    },
    decals: {
      reed_a: [7, 11], reed_b: [9, 13], cattail_a: [6, 13], cattail_b: [9, 14], grass_swamp: [9, 8],
      moss_a: [8, 6], moss_b: [12, 7], mushroom_pale: [7, 8], mushrooms_brown: [10, 8],
      lilypad_a: [10, 6], lilypad_b: [11, 8], twig_dead: [10, 5], branch_dead: [14, 6],
    },
    // sparse open-floor tufts; most decals come from the pool rims and the props
    clusters: [
      { kinds: ['grass_swamp', 'moss_a', 'grass_swamp'], count: [2, 3], weight: 3, onDirt: 1, spread: 8 },
      { kinds: ['moss_a', 'moss_b'], count: [1, 2], weight: 2, onDirt: 1, spread: 8 },
      { kinds: ['reed_a', 'grass_swamp'], count: [1, 3], weight: 1, onDirt: 1, spread: 8 },
    ],
    decalCount: [10, 18],
    clumpOnly: { kinds: [], group: [], radius: 0 },
    edgeTufts: { kinds: [], count: [0, 0] },
    propDecals: { kinds: ['mushroom_pale', 'mushrooms_brown', 'moss_a', 'moss_b'], perProp: [1, 3], twigs: ['twig_dead', 'branch_dead'], twigNear: ['deadtree', 'deadtree_s'] },
    props: {
      deadtree: { size: [28, 38], collider: { dx: 0, dy: -4, r: 5 } },
      deadtree_s: { size: [20, 28], collider: { dx: 0, dy: -3, r: 4 } },
      rock_moss: { size: [16, 12], collider: { dx: 0, dy: -6, r: 7 } },
      log_rot: { size: [24, 10], collider: { kind: 'rect', dx: 0, dy: -4, hw: 12, hh: 3 } },
      stump_old: { size: [14, 11], collider: { dx: 0, dy: -5, r: 6 } },
    },
    grove: { kinds: { deadtree: 2, deadtree_s: 2, stump_old: 1 }, chance: 0.35, trees: [2, 3] },
    scatter: { kinds: { rock_moss: 2, log_rot: 2, stump_old: 2, deadtree_s: 1, deadtree: 1 }, count: [4, 4, 2] },
    avoidPuddles: true,
  },
  camp: {
    // four plain tiles, then the worn variants (two stones, trodden straw, a stone set in the earth, hoof dents) in clumps
    base: [5, 3, 2, 2, 0, 0, 0, 0],
    wear: { tiles: [4, 5, 6, 7], cell: 4, clump: 0.25, chance: 0.35 },
    patches: {
      kinds: {
        ruts_m: { size: [48, 14], weight: 2 }, ruts_l: { size: [80, 16], weight: 1 }, prints: { size: [52, 15], weight: 1 },
        straw_m: { size: [36, 20], weight: 2 }, straw_l: { size: [56, 28], weight: 1 },
        ash_m: { size: [20, 12], weight: 1 }, ash_l: { size: [30, 16], weight: 1 },
        damp_m: { size: [36, 20], weight: 2 }, damp_l: { size: [56, 28], weight: 1 },
        // broad soft value shifts over the open ground
        dust: { size: [72, 36], weight: 2 }, dark: { size: [72, 36], weight: 1 },
      },
      count: [1, 3, 4, 3],
    },
    groundMarks: {
      trodden: { trodden_xl: [104, 52], trodden_l: [80, 40], trodden_m: [56, 30] },
      near: ['rack'],
      fireGap: 30,
      scorch: { kind: 'scorch', size: [40, 22] },
    },
    trails: null,
    clearings: { count: [1], rx: [0, 0], ry: [0, 0] },
    decals: {
      bone: [12, 5], bones: [12, 8], skull: [8, 8], ribs: [12, 7], spear_broken: [17, 5], arrows: [13, 7], arrow_stuck: [9, 11],
      straw_a: [8, 6], straw_b: [12, 5], pebbles: [10, 6], cloth: [11, 6], shield_broken: [10, 7],
      bone_s: [9, 5], rib_s: [10, 5], jaw_s: [9, 5], bone_heap: [14, 7],
    },
    // a little open-floor litter; most decals cluster at the props and tents (propDecals)
    clusters: [
      { kinds: ['pebbles', 'pebbles', 'straw_b'], count: [1, 2], weight: 3, onDirt: 1, spread: 10 },
      { kinds: ['bone', 'arrows', 'pebbles'], count: [1, 2], weight: 2, onDirt: 1, spread: 10 },
      { kinds: ['straw_a', 'straw_b'], count: [1, 2], weight: 1, onDirt: 1, spread: 8 },
      // rare bone litter on the open floor
      { kinds: ['bone_s', 'rib_s', 'jaw_s', 'bone_heap'], count: [1, 2], weight: 1, onDirt: 1, spread: 10 },
    ],
    decalCount: [8, 14],
    clumpOnly: { kinds: [], group: [], radius: 0 },
    edgeTufts: { kinds: [], count: [0, 0] },
    propDecals: {
      kinds: ['pebbles'],
      perProp: [1, 3],
      twigs: [],
      twigNear: [],
      byProp: {
        totem: ['bones', 'skull', 'ribs', 'bone', 'skull'],
        rack: ['spear_broken', 'arrows', 'shield_broken', 'arrow_stuck'],
        fence_h: ['arrows', 'arrow_stuck', 'spear_broken'],
        fence_h2: ['arrows', 'arrow_stuck', 'spear_broken', 'shield_broken'],
        fence_v: ['arrow_stuck', 'arrows'],
        logpile: ['straw_a', 'pebbles'],
        boulder: ['pebbles'],
        tent: ['straw_a', 'straw_b', 'cloth', 'straw_a'],
        drum: ['bone', 'skull', 'bones'],
      },
    },
    props: {
      fence_h: { size: [34, 22], collider: { kind: 'rect', dx: 0, dy: -4.5, hw: 17, hh: 2.5 } },
      fence_h2: { size: [67, 22], collider: { kind: 'rect', dx: 0, dy: -4.5, hw: 33, hh: 2.5 } },
      fence_v: { size: [14, 50], collider: { kind: 'rect', dx: 0.5, dy: -18.5, hw: 4.5, hh: 16.5 } },
      logpile: { size: [26, 22], collider: { kind: 'rect', dx: 0, dy: -6.5, hw: 12, hh: 4.5 } },
      boulder: { size: [16, 13], collider: { dx: 0, dy: -6, r: 7 } },
      rack: { size: [36, 28], collider: { kind: 'rect', dx: 0, dy: -3, hw: 18, hh: 3 } },
      totem: { size: [20, 40], collider: { dx: 0, dy: -3, r: 4 } },
    },
    // a small camp corner (racks, woodpiles, a totem) and single pieces: short fence runs, boulders
    grove: { kinds: { rack: 2, logpile: 2, totem: 1, boulder: 1 }, chance: 0.45, trees: [2, 3] },
    scatter: { kinds: { fence_h: 3, fence_h2: 2, fence_v: 2, boulder: 2, logpile: 1, totem: 1, rack: 1 }, count: [2, 4, 3, 1] },
    avoidFires: true,
    tents: true,
  },
  fortress: {
    // flagstones (FORTRESS_BASE_EDGES): four closed tiles, top-open, bottom-open, both, two more closed, then the
    // worn variants (split flag, missing flag, weeds) and two big single stones, only in rare clumps
    base: [3, 2, 2, 3, 1, 1, 1, 2, 2, 0, 0, 0, 0, 0],
    baseEdges: {
      open: 0.18,
      edges: [[0, 0], [0, 0], [0, 0], [0, 0], [1, 0], [0, 1], [1, 1], [0, 0], [0, 0], [0, 0], [0, 0], [0, 0], [0, 0], [0, 0]],
    },
    // big stones twice as often as each worn kind, so the clumps mostly change the paving's rhythm
    wear: { tiles: [9, 10, 11, 12, 13, 12, 13], cell: 4, clump: 0.3, chance: 0.45 },
    patches: {
      kinds: {
        planks_m: { size: [30, 13], weight: 1 }, planks_l: { size: [46, 21], weight: 2 },
        moss_m: { size: [28, 14], weight: 2 }, moss_l: { size: [44, 20], weight: 1 },
        broken_m: { size: [22, 16], weight: 2 }, broken_l: { size: [34, 22], weight: 1 },
        dust_m: { size: [32, 16], weight: 2 }, dust_l: { size: [48, 22], weight: 1 },
        // well-trodden ways: stones worn smooth and a touch lighter
        worn_m: { size: [40, 22], weight: 1 }, worn_l: { size: [60, 30], weight: 1 },
      },
      // a little more floor cover than the camp, so the flagstones are broken up (0–4 per chunk)
      count: [0, 1, 3, 3, 2],
    },
    trails: null,
    clearings: { count: [1], rx: [0, 0], ry: [0, 0] },
    decals: {
      straw_a: [8, 6], straw_b: [12, 5], arrows: [13, 7], arrow_stuck: [9, 11], bones: [12, 8], skull: [8, 8],
      banner_scrap: [13, 7], helmet: [10, 8], rubble_s: [11, 6], rubble_l: [15, 8], pebbles: [10, 6], chain: [18, 6],
    },
    // very little open-floor debris (the dressed flagstones are busy enough); the litter clusters at the props and
    // towers (propDecals): straw by the supplies, arrows by racks and towers, bones by the walls
    clusters: [
      { kinds: ['pebbles', 'rubble_s', 'pebbles'], count: [1, 2], weight: 3, onDirt: 1, spread: 8 },
      { kinds: ['arrows', 'arrow_stuck'], count: [1, 2], weight: 1, onDirt: 1, spread: 8 },
    ],
    decalCount: [1, 3],
    clumpOnly: { kinds: [], group: [], radius: 0 },
    edgeTufts: { kinds: [], count: [0, 0] },
    propDecals: {
      kinds: ['pebbles'],
      perProp: [2, 4],
      // tight piles at the foot of each prop, so the floor between them stays clear
      reach: [6, 12],
      twigs: [],
      twigNear: [],
      byProp: {
        rack: ['arrows', 'helmet', 'arrow_stuck', 'arrows'],
        tower: ['arrows', 'arrow_stuck', 'helmet', 'arrows', 'rubble_s'],
        banner: ['banner_scrap', 'arrows'],
        wall_h: ['bones', 'skull', 'chain', 'rubble_s'],
        wall_v: ['bones', 'chain', 'skull', 'rubble_s'],
        pillar: ['rubble_s', 'rubble_l', 'pebbles', 'chain'],
        crate: ['straw_a', 'straw_b', 'straw_a'],
        barrel: ['straw_b', 'straw_a', 'pebbles'],
      },
    },
    // footprints match FORTRESS_PROPS in the art file (rects for boxy things and walls, circles for round ones)
    props: {
      crate: { size: [18, 21], collider: { kind: 'rect', dx: 0, dy: -6, hw: 9, hh: 3 } },
      barrel: { size: [16, 21], collider: { dx: 0.5, dy: -4.5, r: 6.5 } },
      pillar: { size: [18, 40], collider: { dx: 0.5, dy: -5.5, r: 7 } },
      rack: { size: [30, 28], collider: { kind: 'rect', dx: 0, dy: -3.5, hw: 15, hh: 2.5 } },
      banner: { size: [16, 46], collider: { dx: 0.5, dy: -4.5, r: 4.5 } },
      wall_h: { size: [34, 22], collider: { kind: 'rect', dx: 0, dy: -6, hw: 17, hh: 3 } },
      wall_v: { size: [14, 48], collider: { kind: 'rect', dx: -1, dy: -18.5, hw: 6, hh: 16.5 } },
    },
    // a supply pile (crates and barrels on every side of each other), a broken low wall line, single pieces
    grove: { kinds: { crate: 3, barrel: 2 }, chance: 0.5, trees: [2, 4], around: true },
    runs: { kinds: { wall_h: 2, wall_v: 1 }, chance: 0.55, pieces: [2, 3] },
    scatter: { kinds: { pillar: 3, rack: 2, banner: 2, barrel: 1, crate: 1, wall_h: 1 }, count: [1, 3, 3, 1] },
    towers: true,
    avoidSpikes: true,
  },
  dungeon: {
    // slabs (DUNGEON_BASE_EDGES in the art file): three closed tiles, top-open, bottom-open, both, then the worn
    // variants (cracked, missing stone, mossy seams) that only come in rare clumps (≈1 tile in 10)
    base: [4, 3, 3, 1, 1, 1, 0, 0, 0, 0, 0],
    baseEdges: { open: 0.2, edges: [[0, 0], [0, 0], [0, 0], [1, 0], [0, 1], [1, 1], [0, 0], [0, 0], [0, 0], [0, 0], [0, 0]] },
    // worn tiles: cracked ×2, the three missing-stone shapes ×1 each, mossy ×2
    wear: { tiles: [6, 7, 8, 9, 10, 6, 8], cell: 4, clump: 0.3, chance: 0.5 },
    patches: {
      kinds: {
        cracked_m: { size: [28, 14], weight: 2 }, cracked_l: { size: [44, 20], weight: 1 },
        damp_m: { size: [32, 16], weight: 2 }, damp_l: { size: [48, 22], weight: 1 },
        slime_m: { size: [26, 13], weight: 1 }, slime_l: { size: [40, 18], weight: 1 },
        dirt_m: { size: [32, 16], weight: 2 }, dirt_l: { size: [48, 22], weight: 1 },
        stain_m: { size: [22, 12], weight: 1 }, stain_l: { size: [34, 16], weight: 1 },
      },
      count: [0, 1, 3, 3, 2],
    },
    trails: null,
    clearings: { count: [1], rx: [0, 0], ry: [0, 0] },
    decals: {
      bones: [12, 8], skull: [8, 8], ribs: [12, 6], candle: [5, 8], candles: [10, 8], cobweb: [14, 9], pebbles: [10, 6],
      chain: [18, 6], rubble_s: [11, 6], rubble_l: [15, 8],
    },
    // a little open-floor debris; the dead's litter piles at the tombs, coffins, statues and pillars (propDecals)
    clusters: [
      { kinds: ['pebbles', 'rubble_s', 'pebbles'], count: [1, 2], weight: 3, onDirt: 1, spread: 8 },
      { kinds: ['bones', 'skull'], count: [1, 1], weight: 1, onDirt: 1, spread: 8 },
    ],
    decalCount: [1, 3],
    clumpOnly: { kinds: [], group: [], radius: 0 },
    edgeTufts: { kinds: [], count: [0, 0] },
    propDecals: {
      kinds: ['pebbles'],
      perProp: [2, 4],
      reach: [6, 12],
      twigs: [],
      twigNear: [],
      byProp: {
        chest: [],
        candelabrum: [],
        sarcophagus: ['candles', 'candle', 'skull', 'cobweb', 'bones'],
        tombstone: ['candle', 'skull', 'bones', 'candle'],
        coffin: ['bones', 'skull', 'candle', 'chain'],
        statue: ['cobweb', 'rubble_l', 'candles', 'skull'],
        bones: ['skull', 'ribs', 'bones', 'skull'],
        pillar: ['cobweb', 'rubble_s', 'pebbles', 'chain'],
        pillar_stump: ['rubble_l', 'rubble_s', 'pebbles'],
      },
    },
    // footprints match DUNGEON_PROPS in the art file (rects for boxy things, circles and an ellipse for round ones)
    props: {
      coffin: { size: [26, 15], collider: { kind: 'rect', dx: 0, dy: -7, hw: 13, hh: 5 } },
      sarcophagus: { size: [28, 23], collider: { kind: 'rect', dx: 0, dy: -9, hw: 14, hh: 5 } },
      tombstone: { size: [14, 21], collider: { kind: 'rect', dx: 0, dy: -4, hw: 6, hh: 2 } },
      pillar: { size: [18, 38], collider: { dx: 0, dy: -5, r: 7 } },
      pillar_stump: { size: [20, 20], collider: { dx: -1, dy: -5, r: 7 } },
      statue: { size: [22, 32], collider: { kind: 'rect', dx: -1, dy: -7.5, hw: 8, hh: 3.5 } },
      bones: { size: [22, 15], collider: { dx: 0, dy: -6, r: 9, ry: 4.5 } },
    },
    // a burial corner (a sarcophagus or statue among tombstones and coffins), a ruined aisle of pillars, single pieces
    grove: { kinds: { tombstone: 3, coffin: 2, sarcophagus: 2, statue: 1 }, chance: 0.6, trees: [3, 4], around: true },
    runs: { kinds: { pillar: 3, pillar_stump: 2 }, chance: 0.3, pieces: [2, 3], mix: true, spacing: [44, 52], aisle: 64 },
    scatter: { kinds: { bones: 3, tombstone: 2, coffin: 1, pillar_stump: 1, statue: 1 }, count: [1, 3, 3, 1] },
    // dungeon spec §1-§3: rare chests, candle rings, living tombs (≈1.9 tombstones and coffins per chunk → 0.3)
    chests: true,
    candleRings: true,
    livingTombs: { kinds: ['tombstone', 'coffin'], chance: 0.16, safe: 200 },
  },
  hell: {
    // red-black basalt (HELL_BASE in the art file): six plain tiles, then two worn variants (a cooled crust chip,
    // loose pebbles) only in rare clumps
    base: [3, 2, 2, 2, 2, 2, 0, 0],
    wear: { tiles: [6, 7], cell: 4, clump: 0.3, chance: 0.4 },
    patches: {
      kinds: {
        ash_m: { size: [32, 16], weight: 2 }, ash_l: { size: [48, 22], weight: 1 },
        crust_m: { size: [30, 14], weight: 2 }, crust_l: { size: [46, 20], weight: 1 },
        scorch_m: { size: [26, 13], weight: 1 }, scorch_l: { size: [40, 18], weight: 1 },
      },
      // few dark marks (v2: they read as holes when many): 0-3 per chunk
      count: [1, 2, 2, 1],
    },
    trails: null,
    clearings: { count: [1], rx: [0, 0], ry: [0, 0] },
    decals: { bones: [12, 8], skull: [8, 8], horn: [10, 7], rocks: [10, 7], ash_pile: [9, 5], ribs: [12, 6], chain: [18, 6] },
    clusters: [
      { kinds: ['rocks', 'rocks', 'ash_pile'], count: [1, 2], weight: 3, onDirt: 1, spread: 8 },
      { kinds: ['bones', 'skull', 'horn', 'ribs'], count: [1, 2], weight: 2, onDirt: 1, spread: 8 },
      { kinds: ['chain', 'rocks'], count: [1, 1], weight: 0.5, onDirt: 1, spread: 8 },
    ],
    decalCount: [3, 6],
    clumpOnly: { kinds: [], group: [], radius: 0 },
    edgeTufts: { kinds: [], count: [0, 0] },
    // footprints match HELL_PROPS in the art file
    props: {
      column: { size: [16, 34], collider: { dx: 0, dy: -5, r: 5.5 } },
      columns: { size: [30, 36], collider: { dx: 1, dy: -6, r: 13, ry: 5 } },
      boulder: { size: [18, 15], collider: { dx: 0, dy: -5, r: 7.5, ry: 4.5 } },
      obelisk: { size: [14, 38], collider: { kind: 'rect', dx: 0, dy: -5, hw: 6, hh: 2 } },
      skulls: { size: [22, 16], collider: { dx: 0, dy: -5.5, r: 9, ry: 4.5 } },
    },
    // a few basalt columns standing together, single boulders, an obelisk now and then, skull heaps
    grove: { kinds: { column: 3, columns: 1, boulder: 1 }, chance: 0.35, trees: [2, 3], around: true },
    scatter: { kinds: { boulder: 3, column: 2, skulls: 2, obelisk: 1, columns: 1 }, count: [1, 3, 3, 1] },
    avoidHell: true,
  },
}

/** Patches and decals are placed by their top-left corner; props by their pivot (bottom centre). Chunk-local px. */
export interface Placed {
  kind: string
  x: number
  y: number
  flip: boolean
}

export interface PlacedProp {
  kind: string
  x: number
  y: number
  collider: Collider
  /** Dungeon: a living tomb (a tombstone or coffin that raises skeletons; the gimmick draws it). */
  living?: boolean
}

/** A bare clearing: up to three overlapping ellipses (chunk-local px), always inside the chunk. */
export interface Clearing {
  lobes: { x: number; y: number; rx: number; ry: number }[]
}

export interface ChunkLayout {
  /** FIELD_TILES × FIELD_TILES base tile indices, row-major. */
  base: number[]
  /** Lush grass, drawn on the base. The dirt layer (dirtMask) goes on top of these, then decals, then props. */
  patches: Placed[]
  clearings: Clearing[]
  decals: Placed[]
  props: PlacedProp[]
  /** Camp tents of this chunk (kind `tent`, by pivot, chunk-local); obstacles like props. Empty for other sets. */
  tents: PlacedProp[]
  /** Camp war drums (kind `drum`), like the tents. */
  drums: PlacedProp[]
  /** Fortress arrow towers (kind `tower`), like the tents. */
  towers: PlacedProp[]
  /** Dungeon treasure chests (kind `chest`, rect footprint), like the tents. */
  chests: PlacedProp[]
  /** Dungeon cursed candelabrums (kind `candelabrum`, at their ring's centre), like the tents. */
  candles: PlacedProp[]
}

/** An obstacle collider in world px: circle, ellipse (pools, tents) or rectangle (fences, racks, logs). */
export type WorldCollider = Obstacle

type Rand = () => number
type Ellipse = { x: number; y: number; rx: number; ry: number }
/** Inside the ellipse, grown by `grow` px and scaled by `scale`? */
const inEllipse = (e: Ellipse, x: number, y: number, grow = 0, scale = 1): boolean =>
  ((x - e.x) / (e.rx * scale + grow)) ** 2 + ((y - e.y) / (e.ry * scale + grow)) ** 2 < 1
/** A prop's footprint, chunk-local (`rx`/`ry` the half-width and half-height of a rect). */
const footOf = ({ x, y, collider: c }: PlacedProp): Shape =>
  c.kind === 'rect' ? { x: x + c.dx, y: y + c.dy, rx: c.hw, ry: c.hh, rect: true } : { x: x + c.dx, y: y + c.dy, rx: c.r, ry: c.ry ?? c.r }
const int = (r: Rand, lo: number, hi: number): number => lo + Math.floor(r() * (hi - lo + 1))
const clamp = (v: number, lo: number, hi: number): number => Math.min(Math.max(v, lo), hi)

function weighted(r: Rand, weights: readonly number[]): number {
  let t = r() * weights.reduce((a, b) => a + b, 0)
  for (let i = 0; i < weights.length; i++) {
    t -= weights[i] ?? 0
    if (t < 0) return i
  }
  return weights.length - 1
}

const pick = <T>(r: Rand, items: readonly T[]): T => items[Math.floor(r() * items.length)] as T

const hash = latticeHash

/** Smooth value noise in [-1, 1] over world px, on a `cell` lattice. */
function noise(x: number, y: number, cell: number, seed: number, salt: number): number {
  const fx = x / cell
  const fy = y / cell
  const ix = Math.floor(fx)
  const iy = Math.floor(fy)
  const tx = fx - ix
  const ty = fy - iy
  const sx = tx * tx * (3 - 2 * tx)
  const sy = ty * ty * (3 - 2 * ty)
  const a = hash(ix, iy, seed, salt)
  const b = hash(ix + 1, iy, seed, salt)
  const c = hash(ix, iy + 1, seed, salt)
  const d = hash(ix + 1, iy + 1, seed, salt)
  return ((a * (1 - sx) + b * sx) * (1 - sy) + (c * (1 - sx) + d * sx) * sy) * 2 - 1
}

/** Distance (px) from a trail's centre line, its half width there, and the signed distance to its edge. */
function trailParts(def: FloorSetDef, wx: number, wy: number, seed: number): { dist: number; hw: number; s: number } {
  if (!def.trails) return { dist: 99, hw: 0, s: 99 }
  const { cell, gateCell, halfWidth } = def.trails
  // a little domain warp so the contours wander instead of following the lattice
  const warp = (x: number, y: number): number =>
    noise(x + noise(x, y, cell / 2, seed, 11) * cell * 0.18, y + noise(x, y, cell / 2, seed, 12) * cell * 0.18, cell, seed, 10)
  const n = warp(wx, wy)
  const gx = (warp(wx + 1.5, wy) - warp(wx - 1.5, wy)) / 3
  const gy = (warp(wx, wy + 1.5) - warp(wx, wy - 1.5)) / 3
  const dist = Math.abs(n) / Math.max(Math.hypot(gx, gy), 0.7 / cell)
  // the gate fades a trail in and out over a long stretch, so its ends taper into the grass
  const t = clamp((noise(wx, wy, gateCell, seed, 13) + 0.15) / 0.6, 0, 1)
  const on = t * t * (3 - 2 * t)
  const hw = on * (halfWidth[0] + (halfWidth[1] - halfWidth[0]) * (noise(wx, wy, 70, seed, 14) * 0.5 + 0.5))
  return { dist, hw, s: dist - hw + (1 - on) * 1.5 }
}

function clearingDistance(clearings: readonly Clearing[], x: number, y: number, wave = 0, seed = 0): number {
  let best = Infinity
  for (const c of clearings) {
    for (const l of c.lobes) {
      const dx = (x - l.x) / l.rx
      const dy = (y - l.y) / l.ry
      let k = 1
      // the waver only matters near the edge: skip it deep inside and far outside (the dirt mask asks every pixel)
      const hd = Math.hypot(dx, dy)
      if (wave > 0 && hd > 0.4 && hd < 1.8) {
        // the radius wavers with the angle: four slow waves, phases from the lobe's own hash
        const a = Math.atan2(dy, dx)
        let w = 0
        for (let n = 3; n <= 6; n++) w += Math.sin(n * a + latticeHash(l.x + n, l.y, seed, 0xc1ea) * Math.PI * 2) / n
        k = 1 + (w * wave) / Math.min(l.rx, l.ry)
      }
      best = Math.min(best, (hd / k - 1) * Math.min(l.rx, l.ry))
    }
  }
  return best
}

/** Clearing outlines wobble on their own, more than trail edges; the organic shape uses a fine noise instead. */
const clearingWobble = (def: FloorSetDef, wx: number, wy: number, seed: number): number => {
  const shape = def.clearings.shape
  return shape ? noise(wx, wy, 3, seed, 18) * shape.fine : noise(wx, wy, 9, seed, 17) * 3.5
}

/** Signed distance to dirt (trails and this chunk's clearings) at a chunk-local point. */
function dirtDistance(def: FloorSetDef, cx: number, cy: number, seed: number, clearings: readonly Clearing[], x: number, y: number): number {
  const wx = cx * FIELD_CHUNK + x
  const wy = cy * FIELD_CHUNK + y
  return Math.min(trailParts(def, wx, wy, seed).s, clearingDistance(clearings, x, y, def.clearings.shape?.wave, seed) + clearingWobble(def, wx, wy, seed))
}

const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5]

/**
 * The dirt layer of chunk (cx, cy) as DIRT_SPAN² cells (1 px apron on every side; index (y + 1) * DIRT_SPAN + x + 1):
 * 0 grass · 1 edge · 2 dirt · 3 trodden middle · 4 rut. Trails are a world-space field, so they continue across chunks.
 */
export function dirtMask(set: FloorSet, cx: number, cy: number, seed: number): Uint8Array {
  const def = FLOOR_SETS[set]
  const { clearings } = chunkLayout(set, cx, cy, seed)
  // the trail field is smooth: sample it every 4 px and interpolate
  const STEP = 4
  const n = Math.ceil(DIRT_SPAN / STEP) + 1
  const dists = new Float32Array(n * n)
  const hws = new Float32Array(n * n)
  const ss = new Float32Array(n * n)
  for (let j = 0; j < n; j++) {
    for (let i = 0; i < n; i++) {
      const t = trailParts(def, cx * FIELD_CHUNK - 1 + i * STEP, cy * FIELD_CHUNK - 1 + j * STEP, seed)
      dists[j * n + i] = t.dist
      hws[j * n + i] = t.hw
      ss[j * n + i] = t.s
    }
  }
  const out = new Uint8Array(DIRT_SPAN * DIRT_SPAN)
  for (let j = 0; j < DIRT_SPAN; j++) {
    for (let i = 0; i < DIRT_SPAN; i++) {
      const fi = i / STEP
      const fj = j / STEP
      const i0 = Math.floor(fi)
      const j0 = Math.floor(fj)
      const tx = fi - i0
      const ty = fj - j0
      const lerp = (a: Float32Array): number => {
        const v = (p: number, q: number): number => a[q * n + p] ?? 99
        return (v(i0, j0) * (1 - tx) + v(i0 + 1, j0) * tx) * (1 - ty) + (v(i0, j0 + 1) * (1 - tx) + v(i0 + 1, j0 + 1) * tx) * ty
      }
      const x = i - 1
      const y = j - 1
      const wx = cx * FIELD_CHUNK + x
      const wy = cy * FIELD_CHUNK + y
      const edge = noise(wx, wy, 5, seed, 15) * 1.2 + noise(wx, wy, 14, seed, 16) * 2
      const trail = lerp(ss) + edge
      const clear = clearingDistance(clearings, x, y, def.clearings.shape?.wave, seed) + clearingWobble(def, wx, wy, seed) + edge
      const s = Math.min(trail, clear)
      const hw = lerp(hws)
      // two faint ruts along wide stretches of trail
      const rut = trail <= clear && hw > 6.5 && Math.abs(lerp(dists) - hw * 0.45) < 0.55
      const crumb = (BAYER[(((wy % 4) + 4) % 4) * 4 + (((wx % 4) + 4) % 4)] ?? 0) / 16
      out[j * DIRT_SPAN + i] = s < -0.8 ? (rut ? 4 : s < -5 ? 3 : 2) : s < 0 || (s < 0.8 && crumb < 0.25) ? 1 : 0
    }
  }
  return out
}

/** Would world tile (tx, ty) be worn on its own, and as which variant (before the neighbour rule)? Pure world hash. */
function wornCandidate(def: FloorSetDef, tx: number, ty: number, seed: number): number | null {
  const wear = def.wear
  if (!wear) return null
  const be = def.baseEdges
  if (be && (latticeHash(tx, ty, seed, 0xba5e) < be.open || latticeHash(tx, ty + 1, seed, 0xba5e) < be.open)) return null
  if (latticeHash(Math.floor(tx / wear.cell), Math.floor(ty / wear.cell), seed, 0x3ea1) >= wear.clump) return null
  if (latticeHash(tx, ty, seed, 0x3ea2) >= wear.chance) return null
  return wear.tiles[Math.floor(latticeHash(tx, ty, seed, 0x3ea3) * wear.tiles.length)] ?? null
}

/**
 * The worn variant laid on world tile (tx, ty), or null. Two tiles of the same variant never touch (8 neighbours):
 * of two touching candidates with the same variant only the one with the higher priority hash keeps it, so a clump
 * mixes its variants instead of lining one up at 16 px steps. Pure, so chunks agree across their edges.
 */
export function wornTile(def: FloorSetDef, tx: number, ty: number, seed: number): number | null {
  const v = wornCandidate(def, tx, ty, seed)
  if (v === null) return null
  const prio = (x: number, y: number): number => latticeHash(x, y, seed, 0x3ea4)
  for (const [dx, dy] of NEIGHBOURS) {
    if (wornCandidate(def, tx + dx, ty + dy, seed) === v && prio(tx + dx, ty + dy) > prio(tx, ty)) return null
  }
  return v
}

/** The hell gimmicks round `rect` as ellipses props and decals keep off (world px). */
function hellShapes(rect: { x: number; y: number; w: number; h: number }, seed: number): Ellipse[] {
  return [
    ...lavaIn(rect, seed).map((p) => ({ x: p.x, y: p.y, rx: p.collider.kind === 'rect' ? p.collider.hw : p.collider.r, ry: p.collider.kind === 'rect' ? p.collider.hh : (p.collider.ry ?? p.collider.r) })),
    ...ventsIn(rect, seed).map((v) => ({ x: v.x, y: v.y, rx: 24, ry: 24 })),
    ...altarsIn(rect, seed).map((a) => ({ x: a.collider.x, y: a.collider.y, rx: 44, ry: 44 })),
    ...cracksIn(rect, seed).map((c) => ({ x: c.x, y: c.y, rx: 42, ry: 9 })),
  ]
}

/** Decoration of chunk (cx, cy): deterministic for the same set, chunk and seed. */
export function chunkLayout(set: FloorSet, cx: number, cy: number, seed: number): ChunkLayout {
  const def = FLOOR_SETS[set]
  const r = createRandom(hashSeed(seed, cx, cy, 0xf1e1d))
  const base = Array.from({ length: FIELD_TILES * FIELD_TILES }, (_, i) => {
    const be = def.baseEdges
    const tx = cx * FIELD_TILES + (i % FIELD_TILES)
    const ty = cy * FIELD_TILES + Math.floor(i / FIELD_TILES)
    let tile: number
    let closed = true
    if (be) {
      const edgeOpen = (y: number): number => (latticeHash(tx, y, seed, 0xba5e) < be.open ? 1 : 0)
      const top = edgeOpen(ty)
      const bottom = edgeOpen(ty + 1)
      closed = !top && !bottom
      tile = weighted(r, def.base.map((w, k) => (be.edges[k]?.[0] === top && be.edges[k]?.[1] === bottom ? w : 0)))
    } else tile = weighted(r, def.base)
    if (!closed) return tile
    return wornTile(def, tx, ty, seed) ?? tile
  })

  const patches: Placed[] = []
  const kinds = Object.keys(def.patches.kinds)
  const nPatches = weighted(r, def.patches.count)
  for (let i = 0; i < nPatches; i++) {
    const kind = kinds[weighted(r, kinds.map((k) => def.patches.kinds[k]?.weight ?? 0))] ?? kinds[0] ?? ''
    const [w, h] = def.patches.kinds[kind]?.size ?? [0, 0]
    patches.push({ kind, x: int(r, 0, FIELD_CHUNK - w), y: int(r, 0, FIELD_CHUNK - h), flip: r() < 0.5 })
  }

  // the stage's ground hazards overlapping this chunk, chunk-local: mud puddles (swamp) or campfires (camp)
  const ox = cx * FIELD_CHUNK
  const oy = cy * FIELD_CHUNK
  const poolBodies: Ellipse[] = []
  const around = { x: ox - 64, y: oy - 64, w: FIELD_CHUNK + 128, h: FIELD_CHUNK + 128 }
  const puddles: Ellipse[] = [
    ...(def.avoidPuddles ? puddlesIn(around, seed) : []),
    ...(def.avoidFires ? firesIn(around, seed) : []),
    ...(def.avoidHell ? hellShapes(around, seed) : []),
  ].map((q) => ({ x: q.x - ox, y: q.y - oy, rx: q.rx, ry: q.ry }))
  // decals keep off the fires too (mud puddles may cover decals)
  const fires = def.avoidFires || def.avoidHell ? puddles : []
  // fortress spike plates (chunk-local hit squares): props keep a full gap, decals keep off
  const plates: Shape[] = def.avoidSpikes ? spikesIn(around, seed).map((p) => plateShape({ x: p.x - ox, y: p.y - oy })) : []
  // dungeon candle rings (chunk-local): props keep half a gap off the clear area, decals keep off it
  const ringsHere = def.candleRings ? candlesIn(around, seed) : []
  // dungeon chests stand in open floor: their clear circles count like the rings (also chests of neighbour chunks)
  const rings: Shape[] = [
    ...ringsHere.map((q) => ringShape({ x: q.x - ox, y: q.y - oy })),
    ...(def.chests ? chestsIn(around, seed).map((c) => chestClear(c.collider, ox, oy)) : []),
  ]
  // camp tents: placed on their own seed (the fires depend on them), obstacles for everything below
  const local = (kind: string, t: { x: number; y: number; collider: Ellipse }): PlacedProp => ({
    kind, x: t.x - ox, y: t.y - oy, collider: { dx: t.collider.x - t.x, dy: t.collider.y - t.y, r: t.collider.rx, ry: t.collider.ry },
  })
  // tents and drums together: every check below treats both as fixed obstacles
  const tents: PlacedProp[] = [
    ...(def.tents ? [...chunkTents(cx, cy, seed).map((t) => local('tent', t)), ...chunkDrums(cx, cy, seed).map((d) => local('drum', d))] : []),
    ...(def.towers ? chunkTowers(cx, cy, seed).map((t) => local('tower', t)) : []),
    ...(def.chests
      ? chunkChests(cx, cy, seed).map((c): PlacedProp => ({
          kind: 'chest', x: c.x - ox, y: c.y - oy, collider: { kind: 'rect', dx: c.collider.x - c.x, dy: c.collider.y - c.y, hw: c.collider.hw, hh: c.collider.hh },
        }))
      : []),
    ...ringsHere
      .filter((q) => q.x >= ox && q.x < ox + FIELD_CHUNK && q.y >= oy && q.y < oy + FIELD_CHUNK)
      .map((q): PlacedProp => ({ kind: 'candelabrum', x: q.x - ox, y: q.y - oy, collider: { dx: q.collider.x - q.x, dy: q.collider.y - q.y, r: q.collider.r } })),
  ]
  // ellipses (chunk-local) of the pool boxes, for keeping props off and lily pads on; and of their water bodies,
  // which are obstacles under the same rules as props (gap, chunk bounds, clear start)
  const pools: Ellipse[] = []
  const water = def.water
  if (water) {
    const poolKinds = Object.keys(water.kinds)
    const nPools = weighted(r, water.count)
    for (let i = 0, attempts = 0; i < nPools && attempts < 20; attempts++) {
      const kind = poolKinds[weighted(r, poolKinds.map((k) => water.kinds[k]?.weight ?? 0))] ?? poolKinds[0] ?? ''
      const spec = water.kinds[kind]
      if (!spec) continue
      const [w, h] = spec.size
      const x = int(r, 2, FIELD_CHUNK - w - 2)
      const y = int(r, 2, FIELD_CHUNK - h - 2)
      const flip = r() < 0.5
      const e = { x: x + w / 2, y: y + h / 2, rx: w / 2, ry: h / 2 }
      const c = { x: e.x + (flip ? -1 : 1) * spec.collider.dx, y: e.y + spec.collider.dy, rx: spec.collider.rx, ry: spec.collider.ry }
      const m = PROP_GAP / 2
      if (c.x - c.rx < m || c.y - c.ry < m || c.x + c.rx > FIELD_CHUNK - m || c.y + c.ry > FIELD_CHUNK - m) continue
      if (Math.hypot(ox + c.x, oy + c.y) - Math.max(c.rx, c.ry) < PROP_SAFE_RADIUS) continue
      // pools keep apart from each other (sprites and a full gap between water bodies) and from the mud puddles
      const clash =
        [...pools, ...puddles].some((o) => ((e.x - o.x) / (e.rx + o.rx + 10)) ** 2 + ((e.y - o.y) / (e.ry + o.ry + 10)) ** 2 < 1) ||
        poolBodies.some((o) => ((c.x - o.x) / (c.rx + o.rx + PROP_GAP + 2)) ** 2 + ((c.y - o.y) / (c.ry + o.ry + PROP_GAP + 2)) ** 2 < 1)
      if (clash) continue
      pools.push(e)
      poolBodies.push(c)
      patches.push({ kind, x, y, flip })
      i++
    }
  }

  const clearings: Clearing[] = []
  const nClearings = weighted(r, def.clearings.count)
  for (let i = 0; i < nClearings; i++) {
    const sizes = def.clearings.shape?.sizes
    const size = sizes ? (sizes[int(r, 0, sizes.length - 1)] ?? def.clearings) : def.clearings
    const rx = int(r, size.rx[0], size.rx[1])
    const ry = int(r, size.ry[0], size.ry[1])
    const x = int(r, rx + 12, FIELD_CHUNK - rx - 12)
    const y = int(r, ry + 12, FIELD_CHUNK - ry - 12)
    const lobes = [{ x, y, rx, ry }]
    for (let k = int(r, 2, 4); k > 0; k--) {
      const lrx = Math.round(rx * (0.4 + r() * 0.35))
      const lry = Math.round(ry * (0.4 + r() * 0.35))
      lobes.push({ x: x + Math.round((r() - 0.5) * (rx - lrx) * 2), y: y + Math.round((r() - 0.5) * (ry - lry) * 2), rx: lrx, ry: lry })
    }
    clearings.push({ lobes })
  }
  const dirt = (x: number, y: number): number => dirtDistance(def, cx, cy, seed, clearings, x, y)

  // props first, so decals can keep off their footprints
  const props: PlacedProp[] = []
  const tryProp = (kind: string, x: number, y: number): boolean => {
    const spec = def.props[kind]
    if (!spec) return false
    const { collider } = spec
    const px = Math.round(x)
    const py = Math.round(y)
    const foot = footOf({ kind, x: px, y: py, collider })
    const { x: fx, y: fy } = foot
    // furthest the footprint reaches from its centre (a rect's corner)
    const reach = foot.rect ? Math.hypot(foot.rx, foot.ry) : Math.max(foot.rx, foot.ry)
    // the collider plus half the gap stays inside this chunk, so colliders of neighbouring chunks keep the gap too
    const m = PROP_GAP / 2
    if (fx - foot.rx < m || fy - foot.ry < m || fx + foot.rx > FIELD_CHUNK - m || fy + foot.ry > FIELD_CHUNK - m) return false
    if (shapeDistance(foot, -cx * FIELD_CHUNK, -cy * FIELD_CHUNK) < PROP_SAFE_RADIUS) return false
    if (dirt(fx, fy) < reach + 3) return false
    // off the water with the full gap to its body, and the collider plus a margin off every ground hazard
    if (pools.some((e) => shapesClash(e, foot, 4))) return false
    if (poolBodies.some((e) => shapesClash(e, foot, PROP_GAP + 2))) return false
    if (puddles.some((q) => shapesClash(q, foot, 6))) return false
    if (plates.some((q) => shapesClash(q, foot, PROP_GAP))) return false
    if (rings.some((q) => shapesClash(q, foot, PROP_GAP / 2))) return false
    const clear = [...tents, ...props].every((p) => Math.hypot(p.x - px, p.y - py) >= PROP_SPACING && !shapesClash(footOf(p), foot, PROP_GAP))
    if (clear) props.push({ kind, x: px, y: py, collider })
    return clear
  }
  if (r() < def.grove.chance) {
    const groveKinds = Object.keys(def.grove.kinds)
    const tree = (): string => groveKinds[weighted(r, groveKinds.map((k) => def.grove.kinds[k] ?? 0))] ?? 'tree'
    const gx = int(r, 40, FIELD_CHUNK - 40)
    const gy = int(r, 50, FIELD_CHUNK - 20)
    const want = int(r, def.grove.trees[0], def.grove.trees[1])
    const first = props.length
    tryProp(tree(), gx, gy)
    // each new tree grows behind or in front of one already there (steep angles), so crowns stack and overlap
    for (let attempts = 0; props.length - first < want && attempts < 40; attempts++) {
      const at = props[first + Math.floor(r() * Math.max(1, props.length - first))] ?? { x: gx, y: gy }
      const side = r() < 0.5 ? -1 : 1
      const a = def.grove.around ? r() * Math.PI * 2 : (r() < 0.5 ? -1 : 1) * (Math.PI / 2) + side * (0.4 + r() * 0.7)
      const d = PROP_SPACING + r() * 6
      tryProp(tree(), at.x + Math.cos(a) * d, at.y + Math.sin(a) * d)
    }
  }
  const runs = def.runs
  if (runs && r() < runs.chance) {
    // pieces end to end along the piece's long axis, a full gap (plus a little) between colliders: a broken wall line
    const runKinds = Object.keys(runs.kinds)
    const kind = runKinds[weighted(r, runKinds.map((k) => runs.kinds[k] ?? 0))] ?? ''
    const c = def.props[kind]?.collider
    if (c) {
      const [hx, hy] = c.kind === 'rect' ? [c.hw, c.hh] : [c.r, c.ry ?? c.r]
      const along = hx >= hy ? 'x' : 'y'
      const step = runs.spacing ? int(r, runs.spacing[0], runs.spacing[1]) : 2 * (along === 'x' ? hx : hy) + PROP_GAP + int(r, 1, 4)
      const want = int(r, runs.pieces[0], runs.pieces[1])
      const x0 = int(r, 20, FIELD_CHUNK - 20)
      const y0 = int(r, 30, FIELD_CHUNK - 6)
      const piece = (): string => (runs.mix ? runKinds[weighted(r, runKinds.map((k) => runs.kinds[k] ?? 0))] ?? kind : kind)
      const line = (sx: number, sy: number): void => {
        let [x, y] = [sx, sy]
        for (let k = 0, attempts = 0; k < want && attempts < want + 3; attempts++) {
          if (tryProp(piece(), x, y)) k++
          else if (k > 0) break
          if (along === 'x') x += step
          else y += step
        }
      }
      line(x0, y0)
      // the other side of the aisle: the same run, offset across the run's direction
      if (runs.aisle) line(along === 'x' ? x0 : x0 + runs.aisle, along === 'x' ? y0 + runs.aisle : y0)
    }
  }
  const scatterKinds = Object.keys(def.scatter.kinds)
  const nScatter = weighted(r, def.scatter.count)
  for (let i = 0, attempts = 0; i < nScatter && attempts < 20; attempts++) {
    const kind = scatterKinds[weighted(r, scatterKinds.map((k) => def.scatter.kinds[k] ?? 0))] ?? 'rock'
    if (tryProp(kind, int(r, 16, FIELD_CHUNK - 16), int(r, 20, FIELD_CHUNK - 4))) i++
  }

  // living tombs: a seeded share of the tombstones and coffins, away from the start (by prop index, so the rng stream
  // and everything after it stay as they were)
  const lt = def.livingTombs
  if (lt) {
    props.forEach((p, i) => {
      if (!lt.kinds.includes(p.kind)) return
      if (shapeDistance(footOf(p), -ox, -oy) < lt.safe) return
      if (latticeHash(cx * 64 + i, cy, seed, 0x70b) < lt.chance) p.living = true
    })
  }

  const decals: Placed[] = []
  const target = int(r, def.decalCount[0], def.decalCount[1])
  const boxes: [number, number, number, number][] = []
  const free = (x: number, y: number, w: number, h: number): boolean =>
    boxes.every(([bx, by, bw, bh]) => x > bx + bw || bx > x + w || y > by + bh || by > y + h) &&
    [...tents, ...props].every((p) => !inShape(footOf(p), x + w / 2, y + h / 2, Math.max(w, h) / 2 + 2)) &&
    !fires.some((q) => inEllipse(q, x + w / 2, y + h / 2, Math.max(w, h) / 2)) &&
    !plates.some((q) => inShape(q, x + w / 2, y + h / 2, Math.max(w, h) / 2 + 2)) &&
    !rings.some((q) => inShape(q, x + w / 2, y + h / 2, Math.max(w, h) / 2))
  for (let attempts = 0; decals.length < target && attempts < 160; attempts++) {
    const cluster = def.clusters[weighted(r, def.clusters.map((c) => c.weight))]
    if (!cluster) break
    const ccx = int(r, 10, FIELD_CHUNK - 10)
    const ccy = int(r, 10, FIELD_CHUNK - 10)
    const n = int(r, cluster.count[0], cluster.count[1])
    for (let k = 0; k < n && decals.length < target; k++) {
      const kind = pick(r, cluster.kinds)
      const [w, h] = def.decals[kind] ?? [0, 0]
      const spread = cluster.spread + n * 2
      const x = Math.round(clamp(ccx + (r() + r() - 1) * spread - w / 2, 0, FIELD_CHUNK - w))
      const y = Math.round(clamp(ccy + (r() + r() - 1) * spread * 0.7 - h / 2, 0, FIELD_CHUNK - h))
      const s = dirt(x + w / 2, y + h / 2)
      // on dirt: kept now and then, and half as often down the trodden middle
      if (s < 2 && r() > cluster.onDirt * (s < -4 ? 0.5 : 1)) continue
      if (pools.some((e) => inEllipse(e, x + w / 2, y + h / 2, 2))) continue
      if (!free(x, y, w, h)) continue
      boxes.push([x, y, w, h])
      decals.push({ kind, x, y, flip: r() < 0.5 })
    }
  }
  const place = (kind: string, x: number, y: number): boolean => {
    const [w, h] = def.decals[kind] ?? [0, 0]
    const px = Math.round(x)
    const py = Math.round(y)
    if (px < 0 || py < 0 || px + w > FIELD_CHUNK || py + h > FIELD_CHUNK || !free(px, py, w, h)) return false
    boxes.push([px, py, w, h])
    decals.push({ kind, x: px, y: py, flip: r() < 0.5 })
    return true
  }
  if (water) {
    for (const e of pools) {
      // rim plants stand on the bank: their roots on the pool's edge, mostly along the sides and the near edge
      const nRim = int(r, water.rim.perPool[0], water.rim.perPool[1])
      for (let k = 0, tries = 0; k < nRim && tries < 20; tries++) {
        const kind = pick(r, water.rim.kinds)
        const [w, h] = def.decals[kind] ?? [0, 0]
        const a = (r() * 1.4 - 0.2) * Math.PI
        if (place(kind, e.x + Math.cos(a) * e.rx - w / 2, e.y + Math.sin(a) * e.ry - h + 2)) k++
      }
      // floating leaves only well inside the water
      const nFloat = int(r, water.floating.perPool[0], water.floating.perPool[1])
      for (let k = 0, tries = 0; k < nFloat && tries < 12; tries++) {
        const kind = pick(r, water.floating.kinds)
        const [w, h] = def.decals[kind] ?? [0, 0]
        const a = r() * Math.PI * 2
        const d = r() * 0.45
        const x = e.x + Math.cos(a) * e.rx * d - w / 2
        const y = e.y + Math.sin(a) * e.ry * d - h / 2
        const corners: [number, number][] = [[x, y], [x + w, y], [x, y + h], [x + w, y + h]]
        if (corners.every(([qx, qy]) => inEllipse(e, qx, qy, 0, 0.85)) && place(kind, x, y)) k++
      }
    }
  }
  const pd = def.propDecals
  if (pd) {
    for (const p of [...props, ...tents]) {
      // mushrooms and moss tufts at the foot of logs, stumps and trees; twigs dropped by the trees; camp litter by kind
      const own = pd.byProp?.[p.kind] ?? pd.kinds
      const kinds = pd.twigNear.includes(p.kind) ? [...own, ...pd.twigs] : own
      if (kinds.length === 0) continue
      const n = int(r, pd.perProp[0], pd.perProp[1])
      const foot = footOf(p)
      for (let k = 0, tries = 0; k < n && tries < 12; tries++) {
        const kind = pick(r, kinds)
        const [w, h] = def.decals[kind] ?? [0, 0]
        const a = r() * Math.PI * 2
        const [near, far] = pd.reach ?? [6, 16]
        const d = near + r() * (far - near)
        const x = foot.x + Math.cos(a) * (foot.rx + d) - w / 2
        const y = foot.y + Math.sin(a) * (foot.ry + d) * 0.6 - h / 2
        if (pools.some((e) => inEllipse(e, x + w / 2, y + h / 2, 2))) continue
        if (place(kind, x, y)) k++
      }
    }
  }
  // single flowers left without company read as glitter: drop them
  const { clumpOnly } = def
  const company = (d: Placed): boolean =>
    decals.some((o) => o !== d && clumpOnly.group.includes(o.kind) && Math.hypot(o.x - d.x, o.y - d.y) < clumpOnly.radius)
  for (let i = decals.length - 1; i >= 0; i--) {
    const d = decals[i]
    if (d && clumpOnly.kinds.includes(d.kind) && !company(d)) {
      decals.splice(i, 1)
      boxes.splice(i, 1)
    }
  }
  const nEdge = int(r, def.edgeTufts.count[0], def.edgeTufts.count[1])
  for (let attempts = 0, placed = 0; placed < nEdge && attempts < 200; attempts++) {
    const kind = pick(r, def.edgeTufts.kinds)
    const [w, h] = def.decals[kind] ?? [0, 0]
    const x = int(r, 0, FIELD_CHUNK - w)
    const y = int(r, 0, FIELD_CHUNK - h)
    const s = dirt(x + w / 2, y + h - 1)
    if (s < -1 || s > 1.5 || !free(x, y, w, h)) continue
    boxes.push([x, y, w, h])
    decals.push({ kind, x, y, flip: r() < 0.5 })
    placed++
  }
  return {
    base, patches, clearings, decals, props,
    tents: tents.filter((t) => t.kind === 'tent'), drums: tents.filter((t) => t.kind === 'drum'), towers: tents.filter((t) => t.kind === 'tower'),
    chests: tents.filter((t) => t.kind === 'chest'), candles: tents.filter((t) => t.kind === 'candelabrum'),
  }
}

/**
 * Obstacle colliders of chunk (cx, cy) in world px: props (circles, ellipses or rects), tents, drums, towers, chests,
 * candelabrums, then pool water ellipses. `chests: false` leaves the chests out (the battle places only a few and
 * owns their colliders).
 */
export function propColliders(set: FloorSet, cx: number, cy: number, seed: number, chests = true): WorldCollider[] {
  const layout = chunkLayout(set, cx, cy, seed)
  const ox = cx * FIELD_CHUNK
  const oy = cy * FIELD_CHUNK
  const water = FLOOR_SETS[set].water
  const pools: WorldCollider[] = []
  for (const p of layout.patches) {
    const spec = water?.kinds[p.kind]
    if (!spec) continue
    const [w, h] = spec.size
    pools.push({ x: ox + p.x + w / 2 + (p.flip ? -1 : 1) * spec.collider.dx, y: oy + p.y + h / 2 + spec.collider.dy, r: spec.collider.rx, ry: spec.collider.ry })
  }
  const solid = ({ x, y, collider: c }: PlacedProp): WorldCollider =>
    c.kind === 'rect'
      ? { kind: 'rect', x: ox + x + c.dx, y: oy + y + c.dy, hw: c.hw, hh: c.hh }
      : { x: ox + x + c.dx, y: oy + y + c.dy, r: c.r, ...(c.ry === undefined ? {} : { ry: c.ry }) }
  return [
    ...layout.props.map(solid), ...layout.tents.map(solid), ...layout.drums.map(solid), ...layout.towers.map(solid),
    ...(chests ? layout.chests.map(solid) : []), ...layout.candles.map(solid), ...pools,
  ]
}

export interface LivingTomb {
  /** Stable id: chunk and prop index. */
  key: string
  /** `tombstone` or `coffin`. */
  kind: string
  /** Pivot (bottom centre), world px. */
  x: number
  y: number
  collider: WorldCollider
}

const tombCache = new Map<string, LivingTomb[]>()

/** The dungeon's living tombs (dungeon spec §2) whose pivot lies in `rect` (world px); chunks cached. */
export function tombsIn(rect: { x: number; y: number; w: number; h: number }, seed: number): LivingTomb[] {
  const out: LivingTomb[] = []
  for (let cy = Math.floor(rect.y / FIELD_CHUNK); cy <= Math.floor((rect.y + rect.h) / FIELD_CHUNK); cy++) {
    for (let cx = Math.floor(rect.x / FIELD_CHUNK); cx <= Math.floor((rect.x + rect.w) / FIELD_CHUNK); cx++) {
      const key = `${seed},${cx},${cy}`
      let tombs = tombCache.get(key)
      if (!tombs) {
        const ox = cx * FIELD_CHUNK
        const oy = cy * FIELD_CHUNK
        tombs = chunkLayout('dungeon', cx, cy, seed).props.flatMap((p, i) => {
          if (!p.living) return []
          const c = p.collider
          const collider: WorldCollider =
            c.kind === 'rect' ? { kind: 'rect', x: ox + p.x + c.dx, y: oy + p.y + c.dy, hw: c.hw, hh: c.hh } : { x: ox + p.x + c.dx, y: oy + p.y + c.dy, r: c.r, ...(c.ry === undefined ? {} : { ry: c.ry }) }
          return [{ key: `${cx},${cy},${i}`, kind: p.kind, x: ox + p.x, y: oy + p.y, collider }]
        })
        if (tombCache.size > 256) tombCache.clear()
        tombCache.set(key, tombs)
      }
      for (const t of tombs) if (t.x >= rect.x && t.x <= rect.x + rect.w && t.y >= rect.y && t.y <= rect.y + rect.h) out.push(t)
    }
  }
  return out
}

/** Is a chunk-local point on dirt (trail or clearing)? For tests and later gameplay hints. */
export function onDirt(set: FloorSet, cx: number, cy: number, seed: number, x: number, y: number): boolean {
  const def = FLOOR_SETS[set]
  return dirtDistance(def, cx, cy, seed, chunkLayout(set, cx, cy, seed).clearings, x, y) < 0
}

export interface GroundMark {
  /** Patch kind (texture `${set}_patch_${kind}`). */
  kind: string
  /** Centre, world px. */
  x: number
  y: number
}

const markCache = new Map<string, GroundMark[]>()

/**
 * The camp's world-space ground marks (`FloorSetDef.groundMarks`) whose sprite overlaps `rect` (world px): trodden
 * earth round tents and racks, kept a `fireGap` off every campfire, and the scorch under each campfire. Racks come from
 * the chunk layouts round the rect (cached per chunk).
 */
export function campMarksIn(set: FloorSet, rect: { x: number; y: number; w: number; h: number }, seed: number): GroundMark[] {
  const gm = FLOOR_SETS[set].groundMarks
  if (!gm) return []
  const pad = 64
  const out: GroundMark[] = []
  for (let cy = Math.floor((rect.y - pad) / FIELD_CHUNK); cy <= Math.floor((rect.y + rect.h + pad) / FIELD_CHUNK); cy++) {
    for (let cx = Math.floor((rect.x - pad) / FIELD_CHUNK); cx <= Math.floor((rect.x + rect.w + pad) / FIELD_CHUNK); cx++) {
      const key = `${set},${seed},${cx},${cy}`
      let marks = markCache.get(key)
      if (!marks) {
        marks = chunkMarks(set, cx, cy, seed, gm)
        if (markCache.size > 256) markCache.clear()
        markCache.set(key, marks)
      }
      out.push(...marks)
    }
  }
  const half = (m: GroundMark): Size => {
    const [w, h] = gm.trodden[m.kind] ?? gm.scorch.size
    return [w / 2, h / 2]
  }
  return out.filter((m) => {
    const [hw, hh] = half(m)
    return m.x + hw >= rect.x && m.x - hw <= rect.x + rect.w && m.y + hh >= rect.y && m.y - hh <= rect.y + rect.h
  })
}

/** Marks belonging to chunk (cx, cy): its tents, its racks and its fire cells' fires (by centre). */
function chunkMarks(set: FloorSet, cx: number, cy: number, seed: number, gm: NonNullable<FloorSetDef['groundMarks']>): GroundMark[] {
  const ox = cx * FIELD_CHUNK
  const oy = cy * FIELD_CHUNK
  const own = { x: ox, y: oy, w: FIELD_CHUNK - 1, h: FIELD_CHUNK - 1 }
  const inOwn = (x: number, y: number): boolean => x >= ox && x < ox + FIELD_CHUNK && y >= oy && y < oy + FIELD_CHUNK
  const fires = firesIn({ x: ox - 160, y: oy - 160, w: FIELD_CHUNK + 320, h: FIELD_CHUNK + 320 }, seed)
  const out: GroundMark[] = fires.filter((f) => inOwn(f.x, f.y)).map((f) => ({ kind: gm.scorch.kind, x: f.x, y: f.y }))
  const kinds = Object.entries(gm.trodden)
  const trodden = (x: number, y: number, salt: number): void => {
    const jx = Math.round((latticeHash(x, y, seed, 0x7d1 + salt) - 0.5) * 12)
    const jy = Math.round((latticeHash(x, y, seed, 0x7d2 + salt) - 0.5) * 6)
    for (const [kind, [w, h]] of kinds) {
      const mx = x + jx
      const my = y + jy
      const clear = fires.every((f) => Math.hypot((f.x - mx) / (w / 2 + gm.fireGap), (f.y - my) / (h / 2 + gm.fireGap)) >= 1)
      if (clear) {
        out.push({ kind, x: mx, y: my })
        return
      }
    }
  }
  // tents: the trodden ground spreads round the doorway, centred a little below the pivot
  for (const t of tentsIn(own, seed)) if (inOwn(t.x, t.y)) trodden(t.x, t.y + 2, 0)
  for (const p of chunkLayout(set, cx, cy, seed).props) if (gm.near.includes(p.kind)) trodden(ox + p.x, oy + p.y, 1)
  return out
}
