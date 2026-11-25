# 03 — Art pipeline

All art is **code pixel grids** in TypeScript. There are no PNGs in the repo and no `public/assets`.
Textures are built from the grids at boot. Code-drawn effects (`Phaser.GameObjects.Graphics`: sweeps, bolts,
telegraphs, the frog tongue) are the only art that is not a grid.

## Grid sprites

`src/game/art/grid.ts` (pure):

| Export | Purpose |
|---|---|
| `type Palette = Readonly<Record<string, string>>` | One character → `#rrggbb` |
| `interface Sprite { palette; rows: readonly string[] }` | One char per pixel, `.` = transparent. All rows the same width |
| `gridToRgba(sprite)` | RGBA bytes for `ImageData`; throws on ragged rows or a char missing from the palette |
| `bobFrames(rows, top, bottom)` | 4 frames: still, band of rows `top..bottom-1` down 1 px, still, up 1 px |

Alpha is only 0 or 255. Hand-drawn files pick palette chars from `PALETTE_0X72` (e.g. `const P = { a: C.a, … }`
in `custom/forest.ts`, or literal hex values that exist in the 0x72 palette in `custom/swamp.ts`).

## Where art lives

| File | Exports | Made by |
|---|---|---|
| `src/game/art/gen/0x72.ts` | `PALETTE_0X72` (whole pack, 66 colours), `SPRITES_0X72` | converter — never edit |
| `src/game/art/gen/items.ts` | `PALETTE_ITEMS`, `SPRITES_ITEMS` (keys `icon-${id}`) | converter — never edit |
| `src/game/art/gen/fx.ts` | `SPRITES_FX` (keys `${key}_${i}`), `FX_ANIMS` (frames, fps, loop, pivot, size) | converter (4th arg) — never edit |
| `src/game/art/custom/swamp.ts` | `SPRITES_SWAMP`: `frog_anim_f0..3`, `frog_open`, `mushroom_anim_f0..3`, `poison_glob` | hand-drawn |
| `src/game/art/custom/forest.ts` | `SPRITES_FOREST` (`meadow_base_0..3`, `meadow_patch_*`, `meadow_decal_*`, `meadow_prop_*`), `paintMeadowDirt`, `MEADOW_LUSH_SIZES` | hand-drawn + seeded generators |
| `src/game/art/custom/bog.ts` | `SPRITES_BOG` (`bog_base_0..3`, `bog_patch_*` moss/muck/pools, `bog_decal_*`, `bog_prop_*`), `BOG_PROPS`, `BOG_PATCH_SIZES`, `BOG_GROUND`, `BOG_DAMP` | hand-drawn + seeded generators |
| `src/game/art/custom/camp.ts` | `SPRITES_CAMP` (`camp_base_0..3`, `camp_patch_*`, `camp_decal_*`, `camp_prop_*`, `camp_tent`, `camp_tent_broken`, `camp_drum`, `camp_drum_beat_0..2`, `camp_drum_broken`, `camp_fire_{s,l}_0..5`), `CAMP_PROPS`, `CAMP_TENT`, `CAMP_DRUM`, `CAMP_FIRE`, `CAMP_PATCH_SIZES`, `CAMP_GROUND`, `CAMP_DAMP` | hand-drawn + seeded generators |
| `src/game/art/custom/draw.ts` | `Grid`, masks, `tidy`, `valueNoise`, `blobMask`, `ellipse` | shared drawing helpers (bog) |
| `src/game/art/sources.ts` | `ANIMATIONS`, `IMAGES`, `ITEM_ICON_SOURCES`, `FX_SOURCES` | converter input lists |
| `src/game/art/grid.ts` | `Sprite`, `gridToRgba`, `bobFrames`, `OUTLINE` | — |
| `src/game/art/index.ts` | `SPRITES` (all sets merged) | — |

`SPRITES` = `{ ...SPRITES_0X72, ...SPRITES_ITEMS, ...SPRITES_FX, ...SPRITES_SWAMP, ...SPRITES_FOREST, ...SPRITES_BOG, ...SPRITES_CAMP }`.
Keys must be unique across sets: `tests/game/art.test.ts` asserts the merged count equals the sum.
A new set file must be added to `SPRITES` **and** to that count.

### Texture key conventions

| Kind | Key |
|---|---|
| 4-frame animation | `${name}_f0` … `${name}_f3`; animation key `name` |
| Still image | its name (`weapon_knife`, `floor_3`, `poison_glob`, `frog_open`) |
| Item icon | `icon-${itemId}` (`itemTexture()` in `src/game/assets.ts`; weapons reuse `WEAPON_ART`) |
| Baked effect | `${key}_${i}` frames; animation key `key` (e.g. `fx_slam_land`) |
| Floor set | `${set}_base_${i}`, `${set}_patch_${kind}`, `${set}_decal_${kind}`, `${set}_prop_${kind}` |

## Converter

`scripts/png-to-grid.ts` runs on plain node 24 (type stripping) and imports `sources.ts` and `grid.ts` by
`.ts` path. Therefore `sources.ts` may contain only `import type` lines.

It reads every 0x72 frame to build `PALETTE_0X72`, converts the listed files, decodes each grid again and
compares it with the PNG pixel by pixel (any difference or half-transparent pixel aborts). With the 4th
argument it cuts each baked pixelfx sheet into frames and **rejects any colour not in the 0x72 palette**.

### Regenerate

Gen file headers say "change the lists in `src/game/art/sources.ts` and re-run" (fx: "with the pixelfx
records/bagrogue folder as the 4th argument"). Run from the repo root:

```sh
node scripts/png-to-grid.ts \
  /Users/gimgyeongjong/projects/0x72-dungeontileset-ii/0x72_DungeonTilesetII_v1.7/frames \
  "/Users/gimgyeongjong/projects/alex-rpg-item-pack/16x16 RPG Item Pack" \
  "/Users/gimgyeongjong/projects/alex-rpg-item-pack-2/16x16 RPG Item Pack 2" \
  /Users/gimgyeongjong/projects/pixelfx/records/bagrogue
```

Omit the 4th argument to leave `gen/fx.ts` untouched. After a run, check `git diff --stat src/game/art/gen`:
only the sprites you meant to add or change may differ. Right now the clone's mud and poison-pool records differ
from the committed frames, so a 4-argument run rewrites them — re-render those effects at the committed look or
restore their frames before committing.

## Boot

`BootScene.create()` (`src/game/scenes/BootScene.ts`):

1. `createTextures(this.textures)` — every `SPRITES` grid → canvas texture (skips existing keys).
2. `createAnimations(this.anims)`:
   - **`_f0` rule:** every key ending in `_f0` creates animation `name` from `name_f0..f3` at 8 fps, looping.
     A 4-frame animation therefore needs exactly the keys `_f0`–`_f3`; a still image must not end in `_f0`.
   - Every `FX_ANIMS[key]` creates animation `key` from `key_0..key_{frames-1}` at `fx.fps`, `repeat: -1` if
     `fx.loop`, else plays once. fx frame keys never end in `_f0`, so the first loop skips them.
   - Camp loops with their own frame counts: `camp_fire_s` / `camp_fire_l` (`CAMP_FIRE`: 6 frames, 10 fps) and
     `camp_drum_beat` (`CAMP_DRUM.beat`: 3 frames, 12 fps), keys `${key}_${i}`.
3. Calls the registry's `onReady(game)` (set in `src/main.tsx`).

Effects are placed with their pivot: `setOrigin(fx.pivot[0] / fx.size[0], fx.pivot[1] / fx.size[1])`
(`BattleWorld.playFx`, `BattleScene.syncPuddles`, `BattleWorld.landPoison`).

## Palette rule

- Grids in `custom/*` and every baked effect use **only `PALETTE_0X72` colours**; outline colour is
  `#222222` (`OUTLINE` in `grid.ts`).
- Tests that enforce it: `tests/game/art.test.ts` (fx frames and swamp sprites in 0x72 colours; swamp enemies,
  `poison_glob` and `frog_open` outlined), `tests/game/forest.test.ts` (meadow sprites in 0x72 colours; decals
  never use `#222222`; props outlined), and the converter's fx colour check.
- Documented exceptions: item icons use `PALETTE_ITEMS` (Alex packs); the bog ground colours `BOG_GROUND`
  (`#33493f`, bog base tiles only) and `BOG_DAMP` (`#283a32`, the damp ring of bog pools only), because 0x72 has
  no dark murky green and a two-colour checker shimmered (`tests/game/bog.test.ts` allows exactly these, there only);
  the camp ground colours `CAMP_GROUND` (`#6b4b3a`, camp base tiles only) and `CAMP_DAMP` (`#5b4134`: base-tile clods,
  `camp_patch_*`, and the shadow rim of `camp_prop_*` and the tents; never decals or the campfire), because 0x72's
  earths are pink-grey or dark grey-brown (pending review; the camp art test must allow exactly these);
  code-drawn Graphics effects and tints (`COLORS` in `src/game/view.ts`, bolt glow, burn film,
  lightning-orb icon tint `itemTint()`). A new exception must be written here first.
- Style choices (shading steps, outline use, readability) are in [04-art-style-guide.md](04-art-style-guide.md).

## pixelfx effects

Effects are authored with pixelfx (MIT, Patch & Hugo Duprez), cloned at `/Users/gimgyeongjong/projects/pixelfx`.
Bag Rogue's top-down effects are `src/fx/bagrogue/*.js` there (shared helpers `_lib.js`: `INK = #222222`,
floor plane squashed ×0.5; `_mud.js`, `_puddle.js`). `records/` is gitignored in the clone.

| Step | Command (in the pixelfx clone) |
|---|---|
| Scaffold | `node tools/new.mjs bagrogue/<name> [--loop]` |
| Look | `node tools/render.mjs bagrogue/<name>` (contact sheet in `records/bagrogue/<name>/contact.png`; `--gif` for motion) |
| Check | `node tools/check.mjs bagrogue/<name>` (canvas bounds, clean one-shot end, loop seam, seeded randomness) |
| Bake | `node tools/render.mjs bagrogue/<name> --sheet` → `records/bagrogue/<name>/<name>.png` + `<name>.json` |

`render` writes to `records/` by default, which is what the converter reads; copy only if you baked with `--out`.
The sheet JSON's `meta.pixelfx` must carry `fps`, `loop`, `frames`, `frameSize`, `pivot` (pivot comes from the
effect's `meta.origin`). Then add `{ name, key }` to `FX_SOURCES` and rerun the converter with the 4th argument.

## Licences

- 0x72 DungeonTileset II and Alex's 16x16 RPG Item Packs: CC0 (`CREDITS.md`, `THIRD_PARTY_NOTICES.md`).
- pixelfx: MIT, copy in `licenses/pixelfx-LICENSE.txt`; credited in `THIRD_PARTY_NOTICES.md` and the `gen/fx.ts` header.
- Galmuri font: SIL OFL 1.1 (npm `galmuri`).
- New third-party source → add a row to both `CREDITS.md`/`THIRD_PARTY_NOTICES.md` and its licence under `licenses/`.

## How to add art

**A hand-drawn sprite or animation**
1. Draw it in a `custom/*.ts` file (new file per theme) with a palette taken from `PALETTE_0X72`.
2. Animation: export `${name}_f0..f3` (use `bobFrames` for a simple bob). Still: a key not ending in `_f0`.
3. New file: add its export to `SPRITES` in `src/game/art/index.ts` and to the count in `tests/game/art.test.ts`.
4. Tests: decodes, 0x72 colours only, outline rule if it is a character/enemy/prop, size the layout expects.
5. Show the user a preview before wiring it into the game (assets → catalog review → layout).

**A 0x72 or item-pack sprite** — add its file name to `ANIMATIONS` / `IMAGES` / `ITEM_ICON_SOURCES` in
`sources.ts`, run the converter (3 args), confirm the diff only adds it. `tests/game/art.test.ts` checks every
listed key exists.

**A baked effect** — author + check + bake in pixelfx, add to `FX_SOURCES`, run the converter (4 args),
update the loop list/size asserts in `tests/game/art.test.ts` if it loops, play it with `playFx(key, x, y, depth)`
(one-shot; capped at `MAX_LIVE_FX = 40`) or a looping sprite like the puddles.

## Related

[README](README.md) · [04 art style guide](04-art-style-guide.md) · [05 stages and floors](05-stages-and-floors.md) ·
[09 recipes](09-recipes.md#6-add-an-fx-effect)
