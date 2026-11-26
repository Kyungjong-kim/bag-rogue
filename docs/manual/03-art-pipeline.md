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
| `src/game/art/gen/fx.ts` | `SPRITES_FX` (keys `${key}_${i}`, rows stored run-length packed, unpacked on load), `FX_ANIMS` (frames, fps, loop, pivot, size) | converter (4th arg) — never edit |
| `src/game/art/gen/originals.ts` | `SPRITES_ORIGINALS` (original cast, keys `${key}_${motion}_${i}`: `orig_knight_*`, `orig_goblin_run_*`, `orig_skeleton_run_*`, `orig_ogre_*` and the ogre's rock `ogre_boulder_*` (the exported `fx_dust` is not converted: the originals die with `fx_death_poof`); packed rows, 0x72 palette), `ORIGINAL_ANIMS` (frames, ms, loop, last-frame hold, canvas, feet pivot from each `manifest.json`) | converter (`--originals=`) — never edit |
| `src/game/art/custom/swamp.ts` | `SPRITES_SWAMP`: `frog_anim_f0..3`, `frog_open`, `mushroom_anim_f0..3`, `poison_glob` | hand-drawn |
| `src/game/art/custom/forest.ts` | `SPRITES_FOREST` (`meadow_base_0..3`, `meadow_patch_*`, `meadow_decal_*`, `meadow_prop_*`), `paintMeadowDirt`, `MEADOW_LUSH_SIZES` | hand-drawn + seeded generators |
| `src/game/art/custom/bog.ts` | `SPRITES_BOG` (`bog_base_0..9`, `bog_patch_*` moss/muck/soil/pools, `bog_decal_*`, `bog_prop_*`), `BOG_PROPS`, `BOG_PATCH_SIZES`, `BOG_GROUND`, `BOG_DAMP`, `BOG_SOIL` | hand-drawn + seeded generators |
| `src/game/art/custom/camp.ts` | `SPRITES_CAMP` (`camp_base_0..7`, `camp_patch_*` incl. trodden/scorch/dust/dark, `camp_decal_*`, `camp_prop_*`, `camp_tent`, `camp_tent_broken`, `camp_drum`, `camp_drum_beat_0..2`, `camp_drum_broken`, `camp_fire_{s,l}_0..5`), `CAMP_PROPS`, `CAMP_TENT`, `CAMP_DRUM`, `CAMP_FIRE`, `CAMP_PATCH_SIZES`, `CAMP_GROUND`, `CAMP_DAMP`, `CAMP_PACKED` | hand-drawn + seeded generators |
| `src/game/art/custom/orcChief.ts` | `SPRITES_ORC_CHIEF`: `orc_chief_run_f0..3`, poses `orc_chief_slam` / `orc_chief_jump` / `orc_chief_roar` / `orc_chief_cleave_up` / `orc_chief_cleave_down`, charge loop `orc_chief_charge_f0..1` (2 frames, made by `ENEMY_RUSH_ANIM`, not the 4-frame `_f0` rule), `ORC_CHIEF_SIZE` (24×24) | hand-drawn |
| `src/game/art/custom/fortressFx.ts` | `SPRITES_FORTRESS_FX`: `fortress_arrow` (11×5, faces +x), `fortress_arrow_hit_0..2`, `shield_film_s_0..2` (20×20) / `shield_film_m_0..2` (20×27), `ogre_boulder` (24×22), `ogre_boulder_tilt_0..4` (flight, turned 0°..60° clockwise, centred), `ogre_boulder_embedded` / `ogre_boulder_crumble_0..3` (36×32, crater pivot 19, 26), `fortress_oil_glob_0..3` (9×7); `FORTRESS_FX_FRAMES` (frame counts) | hand-drawn |
| `src/game/art/custom/draw.ts` | `Grid`, masks, `tidy`, `valueNoise`, `blobMask`, `ellipse` | shared drawing helpers (bog) |
| `src/game/art/sources.ts` | `ANIMATIONS`, `IMAGES`, `ITEM_ICON_SOURCES`, `FX_SOURCES` | converter input lists |
| `src/game/art/grid.ts` | `Sprite`, `gridToRgba`, `bobFrames`, `OUTLINE`, `packRow` / `unpackRow` | — |
| `src/game/art/index.ts` | `SPRITES` (all sets merged) | — |

`SPRITES` = `{ ...SPRITES_0X72, ...SPRITES_ITEMS, ...SPRITES_FX, ...SPRITES_SWAMP, ...SPRITES_FOREST, ...SPRITES_BOG, ...SPRITES_CAMP, ...SPRITES_ORC_CHIEF, ...SPRITES_FORTRESS, ...SPRITES_FORTRESS_UNITS, ...SPRITES_FORTRESS_FX }`.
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

**Packed fx rows.** Effect frames are mostly transparent and the camp rings are large (`fx_drum_beat` 456×240 × 14
frames), so `gen/fx.ts` stores every row run-length packed: a run of 4 or more of one character is written as
`` ` `` + the character + a count character (`packRow` / `unpackRow` in `grid.ts`, lengths 4–65 per token; the
backtick is never a palette character). The file wraps each frame in `frame([...])`, which unpacks the rows once
when the module loads, so `SPRITES_FX` still holds plain `Sprite`s and nothing downstream changes. The converter
checks that every packed row unpacks to the same row before writing. Size: 383 KB unpacked with the 8 older
effects; 374 KB packed with 12; 532 KB packed with all 17 (after the five ogre effects, 2026-11-25).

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

Omit the 4th argument to leave `gen/fx.ts` untouched. Add `--originals=/Users/gimgyeongjong/projects/bag-rogue/.superpowers/previews/character-design`
to convert the original cast (`ORIGINAL_SOURCES` in `sources.ts`: folders like `final-round1/knight`, `final-round2/ogre`,
each a `manifest.json` with its PNGs — frames as files, or objects with their own ms, canvas and feet pivot, which become
`steps`; `fx` trails tied to body frames; `rock` stills by their own keys — the character session's final exports;
nothing else under `character-design/` is final) into `gen/originals.ts`;
without it that file is left as it is. Placement (origin from the manifest's feet pivot so the feet sit where the 0x72
art had them) is in `src/game/art/originalCast.ts`. After a run, check `git diff --stat src/game/art/gen`:
only the sprites you meant to add or change may differ. Before adding an effect, run once with the current
`FX_SOURCES` and confirm `gen/fx.ts` does not change — a record re-rendered in the clone would otherwise slip in.
(2026-11-25: all records matched the committed frames.)

## Boot

`BootScene.create()` (`src/game/scenes/BootScene.ts`):

1. `createTextures(this.textures)` — every `SPRITES` grid → canvas texture (skips existing keys).
2. `createAnimations(this.anims)`:
   - **`_f0` rule:** every key ending in `_f0` creates animation `name` from `name_f0..f3` at 8 fps, looping.
     A 4-frame animation therefore needs exactly the keys `_f0`–`_f3`; a still image must not end in `_f0`.
     Exception: the 3-frame 0x72 chests (`chest_*_open_anim`, `_f0..f2`; the converter takes only the frames that
     exist) are created first with their own frames (`chest_full_open_anim` / `chest_empty_open_anim` / `chest_mimic_open`
     once in 0.4 s, `chest_mimic_open_anim` the mimic's f0-f1-f2-f1 hop loop), so the rule skips them.
   - Every `FX_ANIMS[key]` creates animation `key` from `key_0..key_{frames-1}` at `fx.fps`, `repeat: -1` if
     `fx.loop`, else plays once. fx frame keys never end in `_f0`, so the first loop skips them.
   - Camp loops with their own frame counts: `camp_fire_s` / `camp_fire_l` (`CAMP_FIRE`: 6 frames, 10 fps) and
     `camp_drum_beat` (`CAMP_DRUM.beat`: 3 frames, 12 fps), keys `${key}_${i}`.
   - Fortress: `fortress_oil` (loop), `fortress_oil_pour` (once), `fortress_spikes_rattle` (loop), and the unit effects
     (`FORTRESS_FX_ANIMS` in `assets.ts`, frame counts from `FORTRESS_FX_FRAMES`): `fortress_arrow_hit` 3 frames 18 fps
     once, `shield_film_s` / `shield_film_m` 3 frames 6 fps loop, `ogre_boulder_crumble` 4 frames 12.5 fps (`BOULDER_CRUMBLE_FRAME` 0.08 s) once,
     `fortress_oil_glob` 4 frames 12 fps loop.
3. Calls the registry's `onReady(game)` (set in `src/main.tsx`).

Effects are placed with their pivot: `setOrigin(fx.pivot[0] / fx.size[0], fx.pivot[1] / fx.size[1])`
(`BattleWorld.playFx`, `BattleScene.syncPuddles`, `BattleWorld.landPoison`). `playFx(key, x, y, depth, scale?)` also
plays the hand-drawn one-shots listed in `GRID_FX_ORIGIN` (world: `fortress_arrow_hit` centred; the boulder crumble plays on its own
embedded sprite in `BattleWorld.landBoulder`) and returns the sprite (or null when skipped).

## Palette rule

- Grids in `custom/*` and every baked effect use **only `PALETTE_0X72` colours**; outline colour is
  `#222222` (`OUTLINE` in `grid.ts`).
- Tests that enforce it: `tests/game/art.test.ts` (fx frames and swamp sprites in 0x72 colours; swamp enemies,
  `poison_glob` and `frog_open` outlined), `tests/game/forest.test.ts` (meadow sprites in 0x72 colours; decals
  never use `#222222`; props outlined), and the converter's fx colour check.
- Documented exceptions: item icons use `PALETTE_ITEMS` (Alex packs); the bog ground colours (values changed
  2026-11-26 with the swamp v5 art, user-approved 「올리브로」) `BOG_GROUND` (`#383f2d`, bog base tiles only) and
  `BOG_DAMP` (`#30362a`: ground tiles, pools, soil patches and the wet feet of props; never decals), because 0x72 has
  no dark low-saturation olive (its only dark green `#3e5442` is the forest's grass), the olive is what makes the swamp
  read apart from the forest at real size, and a two-colour checker shimmered; plus `BOG_SOIL` (`#3e3c2c`, bog soil
  patches only: the ground's value with the hue nudged brown; 0x72's browns are a value step darker or the mud
  hazard's own body colour) — a third custom colour, allowed by the user for the bog only (2026-11-26 「허용」: the
  approved v5 soil patches, and 0x72 has no fitting olive brown). `tests/game/bog.test.ts` allows exactly these,
  there only;
  the camp ground colours `CAMP_GROUND` (`#6b4b3a`, camp base tiles only) and `CAMP_DAMP` (`#5b4134`: base-tile clods,
  `camp_patch_*`, and the shadow rim of `camp_prop_*` and the tents; never decals or the campfire), because 0x72's
  earths are pink-grey or dark grey-brown; plus `CAMP_PACKED` (`#7c5644`: trodden earth and dust patches only), a
  third camp colour allowed by the user (2026-11-26, camp v3 「B로 승인」), because 0x72 has no warm brown one value
  step above the ground — #8a503e reads as rust or blood, #775c55 as grey-pink, and the two mixed in clumps read as
  camouflage (no camp art test checks the palette yet);
  the fortress stone colour `FORTRESS_STONE` (`#5f6061`: the lit edges of the flagstones, scuffs and dust in the
  patches, and the lit near lip of the spike plate and the oil pools; the ground itself is 0x72 `#545454`), because
  0x72's neutral greys stop at `#545454` and jump to the blue `#7b8994` (`custom/fortress.ts`, in `SPRITES`);
  the dungeon slab colour `DUNGEON_STONE` (`#5b4a47`: the worn lit edges of the dungeon floor slabs and the lit lip of
  their cracks and pits; the ground is the 0x72 floor's `#483b3a`), because 0x72 jumps from `#483b3a` straight to
  `#775c55` (`custom/dungeon.ts`, in `SPRITES`);
  the hell basalt colour `HELL_STONE` (`#4a3236`: lit grains and seam lips of the hell floor, the lit ground lip of the
  lava pools and river; the ground is 0x72 `#38262d`), because 0x72 jumps from `#38262d` straight to the dungeon's
  `#483b3a` (`custom/hell.ts`, in `SPRITES`; the hell hazards are pixelfx `fx_hell_*`);
  the stage gates (`custom/gates.ts`, for review) reuse the fortress, dungeon and hell stone colours above, only for
  the lit lip of the floor cracks they open on those floors;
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

| Key (record) | Size, pivot | Plays | Used by |
|---|---|---|---|
| `fx_slam_land` (`slam-land`) | 96×64, [48, 34] | once | boss slam landing, orc chief cleave chop (at the circle centre), `DEPTH.coin - 2` |
| `fx_death_poof` (`death-poof`) | 28×28, [14, 17] | once | enemy and structure deaths, `DEPTH.weaponFx`; orc chief charge dust (behind the feet every `CHARGE_DUST_GAP` 0.06 s, `DEPTH.coin - 2`) |
| `fx_fire_burst` (`fire-burst`) | 72×48, [36, 28] | once | fire-staff explosion |
| `fx_poison_splash` (`mud-splash`) | 64×40, [32, 23] | once | giant frog spit landing |
| `fx_mud_s/m/l` (`mud-s/m/l`) | 24×12 / 32×16 / 48×24 | loop | mud puddles, `DEPTH.puddle` |
| `fx_poison_pool` (`poison-pool`) | 60×30, [30, 15] | loop | spit pools, `DEPTH.puddle` |
| `fx_shaman_fireball` (`shaman-fireball`) | 28×16, [18, 8], faces +x | loop | orc-shaman bullet, rotated to its heading (`ENEMY_BULLET_FX` in world) |
| `fx_shaman_fireball_hit` (`shaman-fireball-hit`) | 32×28, [16, 18] | once | that bullet hitting the player, `DEPTH.weaponFx` |
| `fx_warcry_shout` (`warcry-shout`) | 328×176, [164, 90], ring R160 ellipse | once | orc chief warcry release, at the chief, `DEPTH.coin - 2` |
| `fx_drum_beat` (`drum-beat`) | 456×240, [228, 122], rings to R220 | once | war drum beat, at the ring centre, `DEPTH.coin - 2` (under the drum) |
| `fx_quake_band_1/2/3` (`quake-band-1/2/3`) | 76×66 [38, 36] / 140×98 [70, 52] / 204×130 [102, 68], bands 0–32 / 32–64 / 64–96 | once | ogre quake: each band's burst at the quake centre when it detonates (`QUAKE_BAND_FX`), `DEPTH.coin - 2` |
| `fx_hammer_swing` (`hammer-swing`) | 188×120, [94, 58], 13 frames at 20 fps, sweep r56–80, ring to 80 | once | ogre hammer swing release, at the swing circle centre (his feet), `DEPTH.coin - 2` |
| `fx_flame_breath` (`flame-breath`) | 140×48, [10, 24] = the mouth, faces +x, 8 frames at 16 fps | loop | big demon flame breath jet, rotated to the locked direction, at `DEPTH.projectile - 1` for the 1.5 s act |
| `fx_gate_<kind>` (`gate-vines/palisade/portcullis/stairs/hole/rift/light/ladder`) | 30–48 × 37–48, pivot = bottom centre | loop (3 idle frames, 6 fps) | stage gate picture after the boss falls, under the floor-line mask (`BattleScene.drawGate`) |
| `fx_gate_stairs_frame` / `_hole_frame` / `_ladder_frame` | as their gate, 1 frame | still | the standing frame that rises alone before the stairs / hole / ladder open |
| `fx_gate_crack_<theme>` (7 themes) | 56×28, [28, 14], 4 frames | stills | floor cracking 0-2 and the torn scar 3 under the gate, `DEPTH.coin - 1` |
| `fx_gate_debris` | 8×8, [4, 4], 21 frames (7 themes × 3 shapes) | stills | chips thrown up by the rising gate |
| `fx_boulder_impact` (`boulder-impact`) | 88×60, [44, 30], dust ring to R36 | once | ogre boulder landing, at the circle centre under the embedded boulder, `DEPTH.coin - 2` |

## Licences

- 0x72 DungeonTileset II and Alex's 16x16 RPG Item Packs: CC0 (`CREDITS.md`, `THIRD_PARTY_NOTICES.md`).
- pixelfx: MIT, copy in `licenses/pixelfx-LICENSE.txt`; credited in `THIRD_PARTY_NOTICES.md` and the `gen/fx.ts` header.
- Galmuri font: SIL OFL 1.1 (npm `galmuri`).
- New third-party source → add a row to both `CREDITS.md`/`THIRD_PARTY_NOTICES.md` and its licence under `licenses/`.

## Map assets from pixelfx materials

From the hell theme on (2026-11-26, user: the code-grid map art looked much flatter than the pixelfx effects), map
art — floor tiles, patches, decals, obstacles, gimmick objects, hazards and stage gates — is made in pixelfx with the
shared material library `src/fx/bagrogue/_material.js`, not drawn as `custom/*.ts` grids. Characters and units keep
the flat ≤ 3-tone grids of [10-character-design.md](10-character-design.md).

- **Materials** (`_material.js`): `solid` (a mask shaded as a rounded mass from its distance field: top-left light,
  fbm grain, ink outline), `blocks` (dressed stone courses), `floorTile` (seamless via `tileFbm`), `crackLine` /
  `crackNet` / `grown` (cracks as depressions, grown by share), `glowCrack` (lava light in a split), `lavaSurface`
  (a lava depression with calm two tones and drifting dots), `tube` (roots, branches), `shard` (obsidian), named 0x72
  colours `K` and ramps `RAMP`. A theme's assets live in `_<theme>.js` (factories) + one small file per asset.
- **Palette:** every asset ends its `draw` with `snap0x72(p)`: light and colour are merged and each pixel snapped to the
  nearest 0x72 colour, alpha to 0/255. So `glow` / `blend` / dithered `dot` may be used for light and spill and still
  pass the converter's 0x72 check. No custom colours in fx assets (the floor lip of a crack is a dithered lighter
  step where the floor has none).
- **Frames as variants:** still assets with several variants (tiles, decals, a fissure's stages, crack stages) are one
  effect whose frames are the variants (`fps` 1–2, `loop` true); looping assets (lava, gates idle) are 2–3-frame loops.
- **Look and check:** `node tools/render.mjs "bagrogue/<theme>-*" --sheet` and `node tools/check.mjs ...` in the clone
  (map work on its own pixelfx branch/worktree, e.g. `map-hell`); catalogs and GIFs are composed from the sheets in the
  scratchpad and copied to `.superpowers/previews/map/`.
- **Into the game (after the user approves):** add each record to `FX_SOURCES`, run the converter with the 4th
  argument (first confirm `gen/fx.ts` is unchanged with the current list), and make the layout and gimmick code use the
  `fx_*` keys instead of the custom grids. Keep `gen/fx.ts` small: stills are 1 frame per variant, big floor patterns
  repeat a tile.

## How to add art

**A hand-drawn sprite or animation** (characters and units; map art goes through pixelfx materials, above)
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
