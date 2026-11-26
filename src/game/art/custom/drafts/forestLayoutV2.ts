// REVIEW DRAFT (forest v2 layout, 2026-11-26): the meadow decal rules proposed with `drafts/forestV2.ts`, not used by
// the game. On approval they replace the matching fields of `FLOOR_SETS.meadow` (src/battle/fieldDeco.ts): fewer
// decals, laid in small clumps (flower beds of 3-5, tufts in 2-3) so open ground and clumps alternate instead of an
// even confetti of specks.
export const MEADOW_DECALS_V2 = {
  clusters: [
    { kinds: ['tuft_a', 'tuft_c', 'tuft_big', 'sprout_a'], count: [2, 3], weight: 5, onDirt: 0.1, spread: 6 },
    { kinds: ['bush_a', 'bush_b', 'tuft_big'], count: [2, 3], weight: 3, onDirt: 0.05, spread: 9 },
    { kinds: ['flowers_y', 'flowers_y', 'flower_y'], count: [3, 5], weight: 1, onDirt: 0.05, spread: 4 },
    { kinds: ['flowers_w', 'flowers_w', 'flower_w'], count: [3, 5], weight: 1, onDirt: 0.05, spread: 4 },
    { kinds: ['flowers_r', 'flowers_r', 'flower_r'], count: [3, 5], weight: 0.7, onDirt: 0.05, spread: 4 },
    { kinds: ['mushroom_r', 'mushrooms_b', 'tuft_c'], count: [2, 3], weight: 1, onDirt: 0.1, spread: 5 },
    { kinds: ['pebble_a', 'pebble_b', 'twig', 'leaf', 'log'], count: [1, 2], weight: 1.5, onDirt: 0.6, spread: 8 },
  ],
  decalCount: [22, 34],
  edgeTufts: { kinds: ['tuft_a', 'tuft_c', 'tuft_big', 'sprout_a'], count: [3, 6] },
} as const
