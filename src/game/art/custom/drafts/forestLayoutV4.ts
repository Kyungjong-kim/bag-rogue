// REVIEW DRAFT (forest v4 layout, 2026-11-26): the meadow layout rules proposed with `drafts/forestV3.ts`, not used by
// the game. On approval they replace the matching fields of `FLOOR_SETS.meadow` (src/battle/fieldDeco.ts):
// - decals: about a third of the old count, laid as rare mixed groups (2-3 tufts with 2-4 flowers of one colour),
//   the open ground between them left bare;
// - clearings: an organic outline (`clearings.shape`: the radius wavers with the angle, a fine edge noise) in two
//   size classes, instead of the 9 px wobble whose cells showed as the faceted "stamp" outline.
const group = (flowers: readonly string[]): { kinds: readonly string[]; count: readonly [number, number]; weight: number; onDirt: number; spread: number } => ({
  kinds: ['tuft_a', 'tuft_c', 'tuft_big', ...flowers, ...flowers],
  count: [4, 6],
  weight: 1,
  onDirt: 0.05,
  spread: 7,
})

export const MEADOW_LAYOUT_V4 = {
  clusters: [
    group(['flowers_y', 'flower_y']),
    group(['flowers_w', 'flower_w']),
    group(['flowers_r', 'flower_r']),
    { kinds: ['bush_a', 'bush_b', 'tuft_big', 'tuft_a'], count: [2, 3], weight: 1.5, onDirt: 0.05, spread: 9 },
    { kinds: ['tuft_a', 'tuft_c', 'tuft_big'], count: [2, 3], weight: 1.5, onDirt: 0.1, spread: 6 },
    { kinds: ['mushroom_r', 'mushrooms_b', 'tuft_c'], count: [2, 3], weight: 0.7, onDirt: 0.1, spread: 5 },
    { kinds: ['pebble_a', 'pebble_b', 'twig', 'leaf', 'log'], count: [1, 2], weight: 1, onDirt: 0.6, spread: 8 },
  ],
  decalCount: [22, 32],
  edgeTufts: { kinds: ['tuft_a', 'tuft_c', 'tuft_big', 'sprout_a'], count: [3, 6] },
  clearings: {
    count: [3, 2],
    rx: [22, 36],
    ry: [14, 22],
    shape: { wave: 3, fine: 1.5, sizes: [{ rx: [14, 20], ry: [9, 13] }, { rx: [28, 38], ry: [16, 22] }] },
  },
} as const
