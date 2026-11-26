# 04 — Art style guide

Rules every sprite, tile and effect must meet. They are the generalised lessons from the user's reviews; an asset that breaks one of them will be sent back. How to *build* art (grids, converter, pixelfx) is in [03-art-pipeline.md](03-art-pipeline.md).

## 1. Camera and pixel scale

- Top-down, three-quarter view, matching the 0x72 DungeonTileset II characters. Nothing in side view: effects authored for side-scrollers (ground-plane explosions, horizontal dust) do not fit and must be redrawn top-down.
- One art pixel = one world pixel, the same pixel size as the characters. **Exception: bosses** are drawn small (≈16–32 px base) and shown at an integer `ENEMY_ART` scale of 2–3, like the existing boss cast; everything else (characters at scale 1, props, floors, effects) stays at native size ([10 §7](10-character-design.md#7-bosses)). Never draw with vector shapes (lines, arcs, circles from `Graphics`) where a sprite pixel grid belongs; a vector bar next to pixel art looks foreign. If a shape must scale (a tongue, a beam), build it from pixel blocks at the owner's pixel size.
- Effects attached to a body (mouth, hand, weapon tip) start from an anchor point on that body's frame, mirrored with the sprite's flip. The drawing origin and the hit-test origin are the same point.

## 2. Light and shading

- Light comes from the top-left. Lit side left/top, shade right/bottom.
- Raised vs sunken: a **raised** thing (rock, post, pillar, lid, altar, gate frame, debris) is lit on its top and
  up-left rim and dark on its bottom-right, with its contact shadow below. Only a **sunken** thing (pool, lava, crack,
  hole) has the reverse — dark inside its top-left wall and a lit lip outside its lower edge (§3). A raised object with
  a lit bottom edge reads as lit from below. In pixelfx, `solid()` defaults to `relief: "raised"`; use `"sunken"` only
  for hollows.
- Props and environment objects (trees, rocks, tents, fences): at least 3 tone steps (highlight, mid, shade) plus a dark outline.
- **Characters (player, enemies, bosses) follow the 0x72 character style instead:** up to 3 tones per material (base + dark side + an optional light band, 10 §3) plus the black outline, flat fills, few details. A boss built from a 0x72 enemy keeps that enemy's silhouette, proportions and its ≤ 3-tone shading and only adds a few accents that read at ×1 (a weapon, horns, shoulder pads). More shading steps or many small details make characters look foreign next to the 0x72 cast. Measured sizes, ramps, faces and run cycles: [10-character-design.md](10-character-design.md); characters shade relative to their facing (back column dark), not the top-left light.
- Avoid flat, symmetric, "cut-out" shapes. Lean or twist silhouettes slightly, taper branches and blades to their tips, vary lengths, break symmetry (no clean "Y" trees, no identical blades).
- Depth inside one object: parts behind (back branches) darker and partly hidden; parts in front lighter and overlapping.
- Clusters over noise: group texture into a few readable masses (canopy clumps, moss cushions) instead of evenly scattered specks.

## 3. Three height classes — never mix their cues

| Class | Examples | Must have | Must NOT have |
|---|---|---|---|
| **Floor** (flat) | L1 tiles, L2 patches (moss carpet, wet ground), L3 decal footprints | 2–3 close tones; ragged/dithered edge melting into the ground | outline, lit rim + dark underside, drop shadow (these make it look like a raised lump) |
| **Raised** | L4 obstacles, characters, mushrooms, reeds | outline, top-left lighting, 1px contact shadow or soft ground shadow at the base, roots/base flaring into the ground | floating base with no contact |
| **Depression** | pools, mud puddles, poison pools, pits | far (top) edge: ground → damp ring → 2–3px shadow band (the far wall) → body; near (bottom) edge: body → dark line (bank wall) → **light line outermost** (the lit ground lip that sticks out) → ground; body value at or below the ground | uniform hard outline, a lit far rim, light pixels *inside* the dark line, drop shadow below, body lighter than the ground (all read as a disc lying *on* the ground) |

Near-edge order matters: the protruding ground lip is what catches light, so the light line sits outside the dark line. The lip's colour is the stage ground one step lighter (same hue family), not the colour of the pool's contents. A light line inside the dark line reads as a raised rim. A depression with a lit top rim looks raised. A floor patch with object shading looks like a bush or a boulder — and is then mistaken for an obstacle.

## 4. Hazards vs decoration

- A hazard (slows, damages) owns its colours. No decoration may share a hazard's hue and value; at ×1 the player must tell them apart instantly. If a decoration ends up resembling a hazard, change or drop the decoration, not the hazard.
- A hazard's visible edge is its hit area: the outer edge of the drawn ring sits on the collision ellipse. No see-through gaps that make the area look smaller than it is.
- Hazard footprints are rounded, near-elliptical shapes (organic edge detail is fine, but the outline must read as an ellipse) so the player can judge the area.
- The most dangerous hazard of a stage is the most saturated thing on that stage (e.g. the poison pool is the only saturated green in the swamp).
- Hazard shapes come from the hit shape, not the other way round: draw the ellipse at the gameplay size, then add detail inside it.

## 5. Stage identity and colour harmony

- Each stage has its own ground hue family; props, patches and decals are tuned to that family so they sit in the scene instead of floating on it. A ground hue far from the props' hues (e.g. blue-grey ground under olive props) separates them.
- No stage reuses another stage's signature ramp (the forest's vivid leaf greens stay in the forest). Before approving a set, compare its ground swatch with the other stages' grounds side by side.
- Floors are calm: low contrast, few specks, so enemies and the player stay the most readable things on screen.

## 6. Palette

- Use the 0x72 palette (`PALETTE_0X72`) only. Tests enforce it.
- Exception only when no 0x72 colour works and the user agrees: a named constant in the art file (e.g. `BOG_GROUND`) with a comment saying why, allowed by the art test for the specific sprites that use it, at most 2 custom colours per stage set, noted in the spec. The bog and the camp have 3 by the user's leave (2026-11-26: `BOG_SOIL`, `CAMP_PACKED`); every other set keeps the limit of 2.
- Never fake an in-between colour with a 1px checker dither over large areas: it reads as a grid when zoomed and shimmers when the camera moves.
- Map art (floors, obstacles, gimmicks, hazards, gates) is built from the pixelfx material library (`_material.js`,
  [03](03-art-pipeline.md#map-assets-from-pixelfx-materials)) and snapped to the 0x72 palette (`snap0x72`); soft light
  and spill come from `glow`/`dot` and land as one or two palette steps after the snap. Characters stay flat grids of ≤ 3 tones per material
   ([10](10-character-design.md)).

## 7. Placement and composition

- Cluster decals where they would grow: reeds and lily pads only at water, mushrooms and moss tufts by logs, stumps and trees, twigs near trees.
- Leave open floor between clusters for fighting.
- Obstacles get footprint colliders (trunk base, not the whole sprite; for water, the water body up to the dark bank line, not the lip) and must not block spawns or paths (rules in [05-stages-and-floors.md](05-stages-and-floors.md)).
- Collider shape follows the footprint: round things (rocks, trunks, stumps, drums, pools, tents) get a circle or ellipse, straight and boxy things (fences, racks, woodpiles, lying logs) a rect flush with the base, so pressing into a flat side stops instead of sliding round a curve.
- Small decals must still read at ×1 (most 8–14px tall, with a contact shadow).

## 8. Effects

- Pixel effects on the sprite pixel grid, top-down, palette-limited, alpha 0 or 255 only.
- Status looks: a tint on the affected body (e.g. a red tint for burn, a cyan film for shields) plus small particles; numbers in the status colour.
- Lightning: thin (1px core), sharp corners, moderate zigzag, blue-white with a short white spark burst at the hit.
- Telegraphs show the exact danger area; the area that hurts is what was shown.
- Multiple copies of one weapon must read as several (fan out or offset them), not overlap into one.

## 9. Review checklist (before showing the user)

- [ ] Top-down, same pixel size as the characters, light top-left.
- [ ] Each asset is in exactly one height class and uses only that class's cues.
- [ ] No decoration resembles a hazard at ×1; hazard edges = hit areas.
- [ ] Colours fit this stage's ground family and differ from other stages.
- [ ] Palette rule met or exception documented.
- [ ] Field sample shows nothing floating, enemies readable, open floor left.
- [ ] Known weak spots listed in the report.

## Related
- [03-art-pipeline.md](03-art-pipeline.md) — building sprites and effects
- [10-character-design.md](10-character-design.md) — character, enemy and boss design patterns
- [02-dev-process.md](02-dev-process.md) §4 — assets → catalog → review → layout
- [05-stages-and-floors.md](05-stages-and-floors.md) — layers, colliders, placement rules
