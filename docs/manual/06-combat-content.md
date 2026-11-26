# 06 — Combat content

## Enemies

| What | Where |
|---|---|
| Id union | `EnemyId` in `src/core/data/stages.ts` |
| Stats | Per stage, in `STAGES[stage].enemies`, built with `enemy(id, name, hp, speed, damage, ranged?)` (coin 30% × 1; camp, fortress and dungeon wrap their normal enemies in `late(...)` = coin 40%), `support(...)` (an `enemy` with `support: true`), `elite(...)` (always 5 coins), `boss(...)` (no coins; HP comes from `boss.hp`, the table value is a placeholder 1) |
| Art | `ENEMY_ART[id] = { anim, scale, radius, color }` in `src/game/assets.ts` — animation key, display scale, body radius (world px, used for contact, separation, obstacles), death-burst colour |
| Open-mouth frame | `ENEMY_LASH_FRAME` (giant frog → `frog_open`) |
| Attack pose frames | `ENEMY_POSE_FRAMES` (orc chief → `orc_chief_slam` / `orc_chief_run_f0` (jump: plain cleaver-holding frame; the drawn `orc_chief_jump` is unused) / `orc_chief_charge_f0` / `orc_chief_roar` / `orc_chief_cleave_up` / `orc_chief_cleave_down`; skeleton king → `skeleton_king_spikes` / `skeleton_king_summon` / `skeleton_king_run_f0` (spin up) / `skeleton_king_run_f2` (stagger)), rush loop `ENEMY_RUSH_ANIM`, pose loops `ENEMY_POSE_ANIMS` (skeleton king spin → `skeleton_king_spin`), see Bosses |

`enemyStats(stageId, round, enemyId)` (`src/battle/enemies.ts`): wave enemy HP = `hp × wave.hpMult × hpScale`;
boss-round minion HP = `hp × boss.minionHpMult × hpScale`; boss HP = `boss.hp` (no scaling). `elite` =
not boss and `coinChance >= 1`. `coinDrop(stats, roll)`.

Movement (`BattleWorld.moveEnemies`): straight at the player, soft separation in 16 px buckets
(`ENEMY_SEPARATION = 10`, scaled by radii), knockback, prop push-out, contact damage via `hurt` when within
`PLAYER_RADIUS + radius` (not while a boss is airborne). `ranged` enemies back off inside
`NECROMANCER_KEEP_DISTANCE = 90` and fire a bullet every `NECROMANCER_FIRE_EVERY = 2.5` s
(`ENEMY_BULLET_SPEED = 110`, range 400, damage = contact damage). The bullet is a plain red bolt unless
`ENEMY_BULLET_FX` (world) gives the enemy a baked look: orc-shaman flies `fx_shaman_fireball` (looping, rotated to
its heading) and bursts into `fx_shaman_fireball_hit` when it hits the player. Shooters in `ENEMY_AIMED_SHOT` (world;
orc-archer, skeleton-archer) aim first: on each shot they hold their shooting frame (`orc_archer_shoot` / `skeleton_archer_shoot`) and show a thin red line
(`AIM_LINE_LENGTH` 200 px) along a direction locked at the start for `ARCHER_AIM_TIME` 0.4 s, then fire an arrow along it
(an enemy bullet, same speed/damage; orc archer: `fortress_arrow` turned to its heading, `fortress_arrow_hit`
spark when it hits the player; skeleton archer: `bone_arrow` / `bone_arrow_hit`) and return to the run animation after `SHOOT_FRAME_HOLD` 0.15 s.

**Shaman shield** (`src/battle/shield.ts`, fortress spec §2.1). `support` enemies (fortress orc-shaman) back off like
ranged ones but fire nothing: every `SHIELD_EVERY` 4 s they shield up to `SHIELD_TARGETS` 3 allies within
`SHIELD_RADIUS` 60 (`pickShieldTargets`: nearest unshielded, never the caster or a boss; with nobody in reach it
looks again every 0.25 s). Absorb = `SHIELD_ABSORB` 10 × `roundHpMult` (wave `hpMult` or boss-round `minionHpMult`,
× stage `hpScale`). `BattleWorld.damage` takes hits off `Enemy.shield` first (`absorb`); the damage number shows the
whole hit, `onDamage` (DPS meter) only the HP lost. A shielded enemy wears the looping shield film (`SHIELD_FILM`,
`syncFilms` → `shieldFilm`): `shield_film_s` (20×20) for 16-px-tall bodies, `shield_film_m` (20×27) for taller ones
(by frame height), centred on the body at the enemy's `baseScale`, just above it; a short cyan line flashes from
shaman to target on cast. Enemies farther than one view diagonal are
moved ahead of the player (`isFarFromView`, `relocateStragglers`), except while telegraphing.

**Skeleton soldier and archer** (dungeon, `custom/dungeonUnits.ts`). `skeleton-soldier`: plain melee
`enemy('skeleton-soldier', '해골 병사', 40, 34, 9)`, art `skeleton_soldier_run` (16×23 medium canvas for the spear,
`SKELETON_SOLDIER_SIZE`), scale 1, radius 7. `skeleton-archer`: `enemy('skeleton-archer', '해골 궁수', 20, 36, 6, true)`,
ranged with the aimed shot above (`skeleton_archer_shoot`, `bone_arrow`, `bone_arrow_hit`), art `skeleton_archer_run`
(16×16, `SKELETON_ARCHER_SIZE`), scale 1, radius 6. Both spawn in dungeon waves (soldiers from W2, archers from W3) and
stand up from the skeleton king's legion.

**Hell enemies** (hell spec §0, rules in `src/battle/hell.ts`; `STAGES.hell` in `src/core/data/stages.ts`, opened
2026-11-26 after the dungeon). Art (approved
2026-11-26, `custom/hellUnits.ts`): `chort_run_anim` / `wogol_run_anim` (0x72) at scale 1; `chort_brute_run` (16×23, the
darkened chort with a red rim) at scale 1.5 by the user's decision. Big demon poses in `ENEMY_POSE_FRAMES`: `breath`
(`big_demon_breath`, 48×36 on the run frame's centre and feet row) from the breath warning to the end of the jet,
`leapCrouch` / `leapAir` (32×36) through the leap warning (air for the last `leapAir` s), `summon` for the imp summon.
- `chort` / `chort-brute`: `Enemy.charge` (`stepCharge`, `CHARGE_LEGS` 1 / 2). Within `CHORT_CHARGE.range` 120 it stands
  for `warn` 0.5 s flashing red with its lane drawn (locked toward the player, length `chargeLaneLength`, bot zones), rushes
  `rush` 0.6 s at `speed` 180 through the crowd, then `cooldown` 1.5 s of walking; the brute re-aims (`reaim` 0.3 s) and
  rushes a second time (`BattleWorld.tickChargers`, rush in `moveEnemies`).
- `wogol`: ranged (keeps its distance, fires every 2.5 s) with the aimed shot: `WOGOL_AIM` 0.5 s line, then a fireball
  (the shaman's `fx_shaman_fireball` art) hitting within player radius + `WOGOL_FIREBALL_RADIUS` 6 that sets the player
  alight: `WOGOL_BURN` 3 a second for 3 s (`ENEMY_AIMED_SHOT.wogol`).
- Player burn (`applyPlayerBurn` / `stepPlayerBurn`, `BattleWorld.burnPlayer` / `tickFire`): one tick a second through
  `hurt` with an orange spark; a new burn refreshes the time and keeps the stronger damage (no stacking).

**Mimic** (dungeon, `mimic`): only from treasure chests (`DungeonGimmicks`), never in a wave. Stage table
`elite('mimic', '미믹', 80, 60, 9)` (HP × wave `hpMult` × `hpScale`, 5 coins like every elite); art
`ENEMY_ART.mimic` = the 0x72 `chest_mimic_open_anim` frames looped f0-f1-f2-f1 as its hop, radius 8.

**Damage taken multiplier**: `BattleWorld` option `damageTakenMult(enemy)` scales every hit (after the boss-hunter
bonus, before the shield). The dungeon's lit candle rings use it (× 0.7 inside r80, purple `curseGlow` film); 1 elsewhere.

Special case in code: the giant slime splits into `SLIME_SPLIT_COUNT = 4` slimes at each of
`SLIME_SPLIT_THRESHOLDS = [0.5, 0.25]` (`BattleWorld.damage`, keyed on id `'giant-slime'`).

## Spawner and waves

`createSpawner(rules, maxAlive)` (`src/battle/spawner.ts`): each rule fires every `rule.every` s, first after one
interval; spawns over `maxAlive` are dropped, not queued. Boss rounds use `boss.minions` with the last wave's
`maxAlive`, start after `BOSS_INTRO_SECONDS = 2`, boss enters from above the view (`BOSS_ENTRY_MARGIN = 40`),
time limit `BOSS_TIME_LIMIT = 90` from the boss's entry. Spawn points: `spawnPoint(view)` just outside a random
side (`SPAWN_MARGIN = 24`), retried away from props.

## Stage gate

After the boss falls the round does not end at once (stage-gate spec; rules in `src/battle/gate.ts`, played by
`BattleScene.openGate` / `tickGate`): every remaining mob vanishes in a puff without coins, and enemy shots and the boss's
leftovers (spit globs, poison pools, embedded boulders, burning ground; `clearBossHazards`) go (`BattleWorld.vanishMobs`), every coin on the field flies to the player (`magnetAll`), the fortress/dungeon gimmicks
are cleared and stop updating (camp too), spawns stop, the player takes no damage and the HUD timer hides. After
`GATE_DELAY` 1.2 s the gate breaks out of the floor where the boss fell (`BattleWorld.bossFellAt`), at least
`GATE_MIN_PLAYER_DIST` 80 px from the player and off props (`pickGateSpot`). The rise (`gateRise`, `GATE_RISE`, spec 2026-11-26 「더 손보기」): floor cracks grow
out in 3 steps for 0.3 s (the floor theme's `fx_gate_crack_<theme>` frames 0-2, `gateCrackFrame`; frame 3, the torn
scar, after the landing), it bursts up out of the floor
line until 1.1 s (ease-out, cut at the line, shaking ±`GATE_SHAKE.from` 3 → `to` 1 px, `GATE_DEBRIS` 7 chips of the floor
theme's `fx_gate_debris` frames (`gateDebrisFrame`) on gravity arcs (`gateDebris`), only a faint dust
hint, camera shake strong → weak via `quake`), overshoots `GATE_OVERSHOOT` 2 px until 1.2 s, thumps down at 1.3 s (a
thin floor ring behind the gate, `GATE_THUMP_RING` 16 → 34 px over 0.25 s, and a short shake), idle from 1.4 s; it can be entered only after
that. The spot stays inside the camera view by `GATE_VIEW_MARGIN` (top 68 = tallest gate art `GATE_ART_MAX_HEIGHT` 48 + HUD `GATE_HUD_HEIGHT` 16 + 4, sides and bottom 24),
pulled toward the player when the boss fell near the edge. In hell it also keeps off the floor hazards (`gateOnHazard`,
`hellHazardNear`: cracks, vents, lava and, outside the boss round, altar sigils). With no clear spot inside the margins it
tries the bare view, then anywhere within `GATE_SEARCH_RADIUS` 240 (QA 23). Off screen it gets a view-edge arrow
(`edgeArrow` in `src/battle/field.ts`, drawn by `drawEdgeArrow` in `src/game/combat/marker.ts`, shared with the chests).
Feet within `GATE_ENTER_RANGE` 20 (`gateEntered`) lock the input; the player is pulled in and shrinks over `GATE_PULL`
0.5 s (`gatePull`), the camera fades to the next theme's colour over `GATE_FADE` 0.8 s (`gateFor(stageId).color`), then
`BATTLE_ENDED` goes out with the clear (no end banner). Waiting has no time limit. Once the boss is down, later hits show no damage numbers (`floatNumber` skips them
unless forced) and the numbers still floating fade out over 0.2 s (`fadeNumbers`), so nothing hangs over the kill. Abandoning while the gate is open
still records a clear. Art (user-approved 2026-11-26; rendered from pixelfx map-hell `8a5a7f4` — top-left light fix in `solid()` and the
dungeon crack contrast; material changes after that stay opt-in; `gateArt`): `gateFor(stageId).kind` names the next
theme's gate (spec §2; `default` = ladder). The picture stands on its pivot at the gate's foot under a floor-line mask
(`gateMask`, cut at the art's bottom edge so its ground shadow shows) and is moved up with the rise, so it comes out
whole. Gates that lead down (stairs, hole, ladder) rise as their standing frame alone (`fx_gate_<kind>_frame`) and
open into their idle loop at the end of the rise; the others loop their 3 idle frames (6 fps) from the overshoot on.
The bot walks straight to it.

## Bosses

`src/battle/bossAi.ts` is a pure state machine; `BattleWorld` draws and resolves it.

Rhythm: `chase` (`BOSS_TIMING.chase` 1.8 s) → `telegraph` (`telegraphTime(attack, enraged)`) → `act`
(`actTime`: charge lasts `BOSS_TIMING.charge` 0.5 s, the skeleton king's spin slash 2.5 s, everything else is instant) →
`recover` (`recoverTime`: 0.4 s standing; spin slash 0.8 s stagger; bone spikes `BONE_SPIKE_ERUPTION` ≈ 0.52 s) → next attack.
A `chargeChain` loops `act` → `telegraph` (re-aim, `warn` fires again) for `CHAIN_CHARGES = 3` legs (`BossAiState.leg`);
`isCharging(state)` is true during any charge leg.
`stepBossAi(state, dt, hpFraction, attacks)` returns `{ state, warn, fire, enraged }`; the world calls
`warn(e, attack, player)` on `warn` and `fire(e, attack, player)` on `fire`. Bosses stand still in telegraph and recover.

`BOSS_ATTACKS`: giant-slime `slam, charge, slam, charge` · giant-frog `slam, tongue, spit, charge, tongue, spit` ·
big-demon was `ring, charge, spiral, fan, slam` (now hell, below) · orc-chief `chargeChain, cleave, slam, warcry, chargeChain, cleave` ·
ogre `quake, hammerSwing, boulder, slam, hammerSwing, boulder` ·
skeleton-king `boneSpikes, spinSlash, boneSpikes, legion, spinSlash`. big-demon (hell) `flameBreath, lavaFissure, leap, impSummon, lavaFissure`.

**Enrage** once at `hpFraction <= BOSS_ENRAGE_AT` (0.5): speed × `BOSS_ENRAGED_SPEED` (1.3, charges too),
chase 1.1 s, shorter warnings (`*Enraged` timings), red tint, "광폭화!" label, shake.

| Attack | Telegraph (normal/enraged) | Resolution | Pure helpers / constants |
|---|---|---|---|
| `charge` | 0.65 / 0.5 s, lane locked toward the player | moves at `BOSS_CHARGE_SPEED = 230` px/s for 0.5 s; contact damage | lane length = speed × time + radius |
| `chargeChain` | first leg like `charge`; before legs 2 and 3 a re-aim `chainReaim` 0.55 / 0.42 s with a new lane | 3 charges, each like `charge` | `CHAIN_CHARGES`, `isCharging` |
| `warcry` | 1.0 / 0.7 s, the boss swells, ring `WARCRY_RADIUS = 160` around it | `WARCRY_SUMMONS = 5` goblins around the boss (round's minion HP); enemies in the ring speed × `WARCRY_HASTE` 1.3 for `WARCRY_HASTE_TIME` 4 s; no player damage | haste: `Enemy.haste`, `hasteMult` (`src/battle/camp.ts`) |
| `cleave` | 0.8 / 0.6 s, standing with the cleaver raised; a circle in front of the boss locked toward the player (drawn like the locked slam mark, a bot danger zone) | chop: shake, `cleaveHits` → damage × `CLEAVE_DAMAGE` 1.2; the chopped-down frame holds `cleaveStrikeHold` 0.25 s of the recover | `cleaveArea(origin, dir)`: centre `CLEAVE_OFFSET = 64` px along the direction, `CLEAVE_RADIUS = 48` |
| `slam` | track 0.35 s (mark follows), then lock 0.65 / 0.55 s | lands on the mark: `fx_slam_land`, shake, `slamHits` → damage × `BOSS_SLAM_DAMAGE` 1.5 | `BOSS_SLAM_RADIUS = 36`, `slamTracking`, `slamLockTime` |
| `ring` / `spiral` / `fan` | 0.8 / 0.6 s glow | `bulletAngles`: 12 bullets / 8 × `BOSS_SPIRAL_WAVES` 3 waves `BOSS_SPIRAL_GAP` 0.16 s apart / 5 over 50° at the player | `startSpiral`, `stepSpiral` |
| `tongue` | 0.7 / 0.55 s, lane from `mouthPoint` | `tongueHits` → damage × `TONGUE_DAMAGE` 0.8; `shouldPull` → pull to `pullTarget` over `TONGUE_PULL_TIME` 0.25 s | `TONGUE_LENGTH = 160`, `TONGUE_HALF_WIDTH = 9`, `TONGUE_PULL_GAP = 20`, `pullPosition` |
| `spit` | 0.7 / 0.55 s, target ellipse locked | glob flies `SPIT_FLIGHT` 0.35 s → pool + `fx_poison_splash`; inside → damage × `SPIT_DAMAGE` 0.6 | see below |
| `quake` (ogre) | 0.8 / 0.6 s, stomping; three faint ground bands round his feet (`QUAKE_BANDS` 0–32, 32–64, 64–96, ellipse dy × `QUAKE_SQUASH` 0.5), bot zones along them | bands go off inside → out `QUAKE_GAP` 0.3 s apart (`quakeSchedule`, stepped in `stepQuake`): that band's `fx_quake_band_N` at the centre, shake; player in the detonating band (`quakeBandAt`) → damage × `QUAKE_DAMAGE` 1.0; zones shrink to the bands still pending | `src/battle/ogre.ts`, `quakeZones` |
| `hammerSwing` (ogre) | 0.9 / 0.7 s, hammer drawn back; circle `HAMMER_SWING_RADIUS` 80 round his feet | `fx_hammer_swing` at his feet, shake; inside → damage × `HAMMER_SWING_DAMAGE` 1.3 + push outward (`knockFrom` × `HAMMER_SWING_KNOCK` 5, `onPlayerKnock`, decays in `BattleScene.movePlayer`) | `hammerSwingHits` |
| `boulder` (ogre) | 1.0 s, lifting; landing circle `BOULDER_RADIUS` 36 locked on the player | rock flies in a straight line (no arc) from the ogre's hands on its release frame (`rockReleasePoint`) to the circle centre over `BOULDER_FLIGHT` 0.3 s, on `ogre_boulder_tilt_N` (`boulderTilt`: frame nearest the flight angle below horizontal in 15° steps, 0°..60°, flipX when thrown left; mark stays; a dark ellipse shadow on the landing point grows from 0.25 to full size) → `fx_boulder_impact`, shake; inside → damage × `BOULDER_DAMAGE` 1.0; then `ogre_boulder_embedded` (36×32, crater pivot 19, 26 on the landing point, × 2) holds `BOULDER_EMBED_HOLD` 0.45 s, `ogre_boulder_crumble` plays once (`BOULDER_CRUMBLE_FRAME` 0.08 s a frame) and its last frame fades over `BOULDER_FADE` 0.3 s. No obstacle, no collider, no bot zone after landing (`BattleWorld.rubble`, cleared with the round) | `boulderHits`, `boulderTilt`; `BattleWorld.throwBoulder` / `landBoulder` |
| `boneSpikes` (skeleton king) | 0.8 / 0.6 s, sword planted; a line of `BONE_SPIKE_CELLS` 8 cells (radius `BONE_SPIKE_RADIUS` 14, centres `BONE_SPIKE_GAP` 18 px apart, the first one gap out from his feet) drawn toward the player, direction locked at the warning start; bot zones on every cell | cells erupt nearest first, `BONE_SPIKE_DELAY` 0.06 s apart (`boneSpikeSchedule`, stepped in `stepSpikes`): `bone_spikes` (4 frames, `BONE_SPIKE_FPS` 10, once) per cell, small shake; first cell touching the player → damage × `BONE_SPIKE_DAMAGE` 1.0, at most one hit per cast; zones shrink to the cells still pending; he holds the pose through the whole eruption (recover = `BONE_SPIKE_ERUPTION`) | `src/battle/skeletonKing.ts`: `boneSpikeCells`, `boneSpikeHits`, `boneSpikeZones` |
| `spinSlash` (skeleton king) | 0.6 s (no enraged variant), sword raised; circle `SPIN_SLASH_RADIUS` 40 round him | the `act` phase: he spins for 2.5 s moving at the player at `SPIN_SLASH_SPEED` 70 (× 1.3 enraged); the ring and bot zone follow him (`stepSpin`); a hit check at once and every `SPIN_SLASH_TICK` 0.4 s (`spinSlashTicks`), inside → damage × `SPIN_SLASH_DAMAGE` 0.7; then a 0.8 s stagger (body rocks `STAGGER_WOBBLE` 6° in world) | `spinSlashHits`, `spinSlashZone`, `spinning(e)` (world) |
| `flameBreath` (big demon) | 0.7 / 0.5 s; a straight band from his mouth (`BREATH_MOUTH` 20, 2 px from his centre, x mirrored facing left) toward the player, locked at the warning start, `BREATH_LENGTH` 120 long, `BREATH_HALF_WIDTH` 12 either side (`breathLine`), bot zones along it (`breathZones`); he faces the mouth side until the jet ends | the `act` phase: he stands breathing fire for 1.5 s along the same band (the looping `fx_flame_breath` jet at the mouth, turned to the locked direction, over a faint red band); a hit check at once and every `BREATH_TICK` 0.3 s (`breathTicks`), segment-to-circle (`breathHits`) → damage × `BREATH_DAMAGE` 0.5 | `src/battle/bigDemon.ts`, `stepBreath` (world) |
| `lavaFissure` (big demon) | 0.8 s; `FISSURE_CELLS` 10 cells `FISSURE_GAP` 18 apart, radius `FISSURE_RADIUS` 14, from him toward the player (locked) | erupt nearest first `FISSURE_DELAY` 0.05 s apart (`fissureSchedule`, `fx_fire_burst` each), first cell touching the player → damage × 1.0 once; each erupted cell is burning ground for `FISSURE_BURN_TIME` 2 s (feet inside → burn 4/s for 2 s, also a bot danger zone); he stands through it (recover `FISSURE_ERUPTION`) | `fissureCells`, `fissureZones`; `BattleWorld.burningGround` |
| `leap` (big demon) | 0.9 s; landing circle `LEAP_RADIUS` 60 locked on the player; crouch, then the jump arc over the last `leapAir` 0.6 s (`poseLeap`, no contact damage in the air) | lands on the spot: `fx_slam_land`, shake, inside → damage × `LEAP_DAMAGE` 1.2 + push (`LEAP_KNOCK` 5); then stands 0.8 s (`leapRecover`) | `inCircle` |
| `impSummon` (big demon) | 1.0 s; `IMP_SUMMONS` 5 orange flame circles on a circle `IMP_SUMMON_RADIUS` 80 round him (`impPoints`), bot zones | an imp stands up on each (`fx_fire_burst`, the round's minion HP); no player damage | `impPoints` |
| `legion` (skeleton king) | 1.0 s, summon pose; `LEGION_SUMMONS` 6 points on a circle `LEGION_RADIUS` 90 round him (random start angle, `legionPoints`), a `bone_hand` claws up just below each (frames 0-2 once, then `bone_hand_loop` 2-3, `BONE_HAND_FPS` 6) with a faint red circle `LEGION_HAND_RADIUS` 10; bot zones there | `raiseLegion`: `fx_death_poof` and one unit per point (the round's minion HP), shake; `legionRoster(cast)`: all `skeleton-soldier` on the first cast, from the second `LEGION_ARCHERS` 2 of them `skeleton-archer` (points 1 and 4); no player damage | `legionPoints`, `legionRoster`, `legionZones`; `Enemy.king` (`KingState`, cleared by `dropKingFx`) |

**Pose frames.** A boss listed in `ENEMY_POSE_FRAMES` (`src/game/assets.ts`) holds a still frame instead of its run
animation while `bossPose(state)` (`src/battle/bossAi.ts`) names a pose: `slam` (crouch) while the slam mark tracks, `jump`
once it locks and the boss is in the air (no `jump` frame → the `slam` frame stays), `charge` through every charge telegraph/re-aim and charge leg, `roar` from the warcry
telegraph through its release and recover, `cleave` (raised) through the cleave warning and `cleaveStrike` (chopped
down) for the first `cleaveStrikeHold` s of its recover; ogre: `quake` (stomp) through the quake warning, `lift` through
the boulder warning, `swingUp` through the swing warning, then `swing` and `swingEnd` for `HAMMER_SWING_HOLD` 0.2 s each
of the recover (every pose frame is optional: a boss without one plays its run animation). `BattleWorld.syncPose` (end of `tickBosses`) swaps the texture only when
the pose changes (`Enemy.pose`) and plays the run animation again when it ends. Pose frames use the boss's run origin.
**The ogre (round 3, 2026-11-26) plays short attack animations instead** (`ENEMY_ATTACK_ANIMS` in `assets.ts`,
`src/battle/attackAnim.ts`, manual 14): `BattleWorld.syncAttackAnim` shows, for the time since the warning started
(`attackClock`), the frame `attackStep` picks from `attackStarts`: frames at their manifest ms, the impact / release
key pinned to the end of the warning (the judgement: `quake_f2`, `swing`, `lift_f2`, `slam_f2`; the slam's air key
`slam_f1` also pinned to the lock), the held warning keys (`quake_f1`, `swing_up`, `lift_f1`, `slam_f0` / `slam_f1`)
stretched or shrunk to fit; after the frames run out it idles (`orig_ogre_idle`) until it chases. Every frame sits on
its own canvas with origin `stepOrigin` (feet `OGRE_FEET` 18 sprite px below the position, as the old 40×36 art).
The hammer-swing trail (`orig_ogre_hammerSwing_trail`) shows behind the body with body frames 4–7. The rock leaves the
hands on `lift_f2` at `rockReleasePoint` (23.5, −22 sprite px from the feet pivot, mirrored facing left).
Skeleton king (`bossPose`): `spikes` (`skeleton_king_spikes`, sword planted) through the bone-spike warning and the
whole eruption; `spinUp` (`skeleton_king_run_f0` held still, sword up) through the spin warning, `spin` through the spin
(a pose loop from `ENEMY_POSE_ANIMS`: `skeleton_king_spin` 8 frames at `SPIN_SLASH_FPS` 20, 62×34 `SKELETON_KING_SPIN_SIZE`
on the same centre and feet row as the 30×34 base → default origin, never mirrored), `stagger` (`skeleton_king_run_f2`,
rocking) through the recover; `summon` (`skeleton_king_summon`) from the legion warning through its recover. While
spiking he faces his locked line. Scale poses (crouch, jump, swell)
stay on top; flip follows the player as usual, except a charging boss faces its lane and a cleaving one faces its locked circle. A boss in `ENEMY_RUSH_ANIM`
holds its `charge` frame only while it aims (telegraph / re-aim) and plays that loop (orc chief: `orc_chief_charge`,
2 frames at 12 fps) while it rushes along a lane (`isCharging`). Orc chief art: `orc_chief_run` (24×24, scale 3, radius 18). Skeleton king art: `skeleton_king_run` (30×34
`SKELETON_KING_SIZE`, top 6 rows the greatsword, feet on the last row; scale 2, radius 18; `custom/dungeonUnits.ts`),
stage table `boss('skeleton-king', '해골 왕', 1, 28, 17)`, `boss.hp` 4500.

**Warcry and drum effects.** On warcry release `fx_warcry_shout` plays at the chief (ground layer `DEPTH.coin - 2`,
under characters, like the slam ring); each war drum beat plays `fx_drum_beat` at the drum's ring centre on the same
layer, so its dust stays under the drum. The red warning rings stay as they were.

**Slam jump.** While tracking the boss crouches toward `CROUCH_SCALE {x 1.1, y 0.85}`; after the lock it flies
along `jumpPose(from, to, t, JUMP_HEIGHT = 40)` (eased ground position, parabolic `lift`, `shadowScale`) with a
ground shadow; airborne bosses deal no contact damage and take no knockback squash. `endPose` restores scale.

### Spit and poison pools

`src/battle/spit.ts`: `spitArc` (lift `SPIT_LIFT = 24`), `addPool` (ellipse `SPIT_POOL` 30×15, keeps newest
`SPIT_POOL_MAX = 3`), `tickPools` (life `SPIT_POOL_LIFE = 8`), `poolAlpha` (fade last `SPIT_POOL_FADE = 1` s),
`poisonDamageAt` (strongest pool only), `stepPoison` (tick every `POISON_TICK = 0.5` s while inside, reset on
leaving). Tick damage = boss damage × `POISON_TICK_DAMAGE` 0.2, through `hurt` (armor and i-frames apply). No slow.
Pools are cleared with the round.

**Haste.** `Enemy.haste` holds when the warcry and war-drum buffs run out; `hasteMult(haste, now)` multiplies both
(×1.3 × ×1.35), the same kind only refreshes. `BattleWorld.hasteAround(center, r, kind, until)` applies it. Charging
bosses ignore it (the warned lane length stays true).

## Structures (camp tents and war drums, fortress arrow towers, dungeon tombs and candelabrums)

The dungeon's living tombs and cursed candelabrums do too (`'tomb'` HP 70, 2 coins; `'candelabrum'` HP 40, 1 coin),
owned by `DungeonGimmicks` (`src/game/combat/dungeon.ts`, rules in `src/battle/dungeonGimmicks.ts`), see manual 05.

Arrow towers use the same mechanism (`StructureKind` `'tower'`, `STRUCTURE_HP.tower` 100, `STRUCTURE_COINS.tower` 3); their firing and the other fortress gimmicks live in `FortressGimmicks` (`src/game/combat/fortress.ts`, rules in `src/battle/fortressGimmicks.ts`), see manual 05.

Static targets in `BattleWorld.enemies`, so every weapon picks them like enemies: `addStructure(kind, key, sprite, hp,
maxHp, radius, coins)` sets `Enemy.structure`. They never move, are never relocated, take no knockback or squash, deal
no contact damage and get no haste. `mobCount()` / `mobPositions()` leave them out (spawn caps, training refill, the
dev bot, `debugState`). On death `kill` drops `coins` (coinChance 1), plays `fx_death_poof` and calls
`onStructureBroken`; the owner swaps in the wreck sprite. `removeEnemy` takes one off the field without rewards.
`stats.id` is a placeholder (`goblin`). Owner: `CampGimmicks` (`src/game/combat/camp.ts`), see
[05](05-stages-and-floors.md#hazards).

**Breakable look** (`src/battle/structureFeedback.ts`, drawn by `BattleWorld.tickStructures`). Every structure shows a
thin HP bar (`structureBar`: 14–24 px wide, 3 px, dark outline, red two-tone fill) `STRUCTURE_BAR_GAP` 3 px above its art
while the player is within `STRUCTURE_BAR_RANGE` 200 px or once it is damaged (`structureBarShown`). A hit flashes it
white for `STRUCTURE_FLASH` 0.06 s (creatures flash red) and shakes it ±1 px for `STRUCTURE_SHAKE.time` 0.15 s around its
standing x (`StructureLook.baseX`); the damage number starts `STRUCTURE_NUMBER_GAP` 6 px above the bar's outline (`structureNumberY`), so it never covers
the bar. Every structure has damage art (approved 2026-11-26; the drawn crack lines are gone): below 60 % / 30 % HP
(`structureDamageStage`) it shows its `_d60` / `_d30` frames, each hit with feedback throws its material's chips
(6 frames, 0.25 s) on the side facing the shot, and when destroyed it collapses into its wreck. The fortress tower does
this in `FortressGimmicks` (`custom/towerDamage.ts`, manual 05). The camp tent and drum, the living tombstone and
coffin, the cursed candelabrum and the hell altar go through `BattleWorld` (`custom/structureDamage.ts`,
`STRUCTURE_DAMAGE_ART` keyed by the first intact frame): a still structure swaps texture (and goes back to it after
the drum's beat), an animated one plays its loop on the damage frames (`_d60` / `_d30` loops made on first use); chips
via `structureHitPoint`; on the kill the owner returns its wreck, which stays hidden while `${base}_collapse` (8
frames at 18 fps) plays on the pivot with origin `collapseOriginX`, so its last frame lands exactly on the wreck. Owner
logic (the candelabrum snuffing out, tomb glow and raising, tent spawns) is unchanged.
The first structure of each kind that comes into view in a run gets four white corner brackets round its art
(`hintBrackets`) blinking `STRUCTURE_HINT_BLINKS` 4 times over `STRUCTURE_HINT_TIME` 1.6 s, no text. The kinds already
hinted live in the game registry (`structureHintsSeen`), cleared when a wave-1 round starts.

## Adding a boss attack end to end

1. **Pure** (`src/battle/bossAi.ts` or a new `src/battle/<attack>.ts`): add the name to `BossAttack`, its timings to
   `BOSS_TIMING` and a branch in `telegraphTime`, geometry/hit-test helpers, then put it in `BOSS_ATTACKS`.
   Tests in `tests/battle/bossAi.test.ts` (or `tests/battle/<attack>.test.ts`): timing, cycle order, hit test edges.
2. **World** (`src/game/combat/world.ts`): a `warn()` branch (lock the target on the `Enemy`, draw the warning into
   the `Graphics` at `DEPTH.coin - 1`, push `e.zones`) and a `fire()` branch (resolve with `hurt(this.player, dmg)`
   + `onPlayerHit`). Multi-step attacks keep state on `Enemy` (like `spiral`) stepped in `tickBosses`; clear it in
   `dropTelegraph` / `clear`. Only charges and `spinSlash` get a non-zero `act` time (`actTime`); a longer stand afterwards goes in `recoverTime`.
3. **Effect**: a baked fx via `playFx` ([03](03-art-pipeline.md#how-to-add-art)) or a code `Graphics` drawing.
4. **Bot**: warned areas as circles in `e.zones` (danger zones); lasting ground hazards as soft zones in the
   `autopilotMove` call in `BattleScene.step`. Enemy bullets (kind `'bullet'`, incl. boss ring/spiral/fan) and aim lines
   are already danger lanes (`BattleWorld.dangerLanes`); a new projectile system adds its own `dangerLanes()` there.
5. Try it in the training room (`?dev=training`, mode boss) only if the user asks for a visual check.

## Weapons

`WEAPONS` in `src/core/data/items.ts`: `{ id, name, w, h, price, damage, cooldown, range, pattern, hits, strikes? }`.
`hits`/`strikes` feed only the balance model. `computeLoadout` turns bag items into `WeaponLoadout`s (★ via
`STAR_DAMAGE` 1 / 1.8 / 3.2, adjacent accessories, growth mods). Battle art: `WEAPON_ART` in `src/game/assets.ts`.

| Pattern | Weapon | Behaviour (`src/game/combat/weapons.ts`) | Constants (`src/battle/constants.ts`) |
|---|---|---|---|
| `stab` | dagger | hit nearest; thrust sprite | — |
| `arc` | longsword | cone at nearest, sweep alternates direction per weapon uid | `ARC_HALF_ANGLE` π/3 |
| `projectile` | bow | arrow, pierces one extra enemy | `PROJECTILE_SPEED` 240, `ARROW_PIERCE` 1 |
| `pierce` | spear | line through enemies + thrust | `SPEAR_HALF_WIDTH` 8 |
| `boomerang` | throwing-axe | out to range and back, hits each enemy once per leg | `BOOMERANG_SPEED` 200 |
| `spin` | great-hammer | hammer circles the player | `SPIN_DURATION` 1.2, `SPIN_HIT_COOLDOWN` 0.6 |
| `explosion` | fire-staff | fireball bursts at the target (`fx_fire_burst`) | `EXPLOSION_RADIUS` 30 |
| `chain` | lightning-orb | bolt chains `chainTargetsAt(star)` = star + 1 enemies | `CHAIN_HOP_RANGE` 70 |

A fire function returns `false` when nothing was in range; `tickWeapons` then holds the weapon at ready.

**Copies** (`src/battle/volley.ts`). `createWeaponTimers`: first attack half a cooldown in. After a copy fires,
siblings wait `siblingGap`: default `cooldown ÷ copies` (copies alternate); `arc` waits `SWEEP_STAGGER = 0.08` and
fans with `fanOffset(slot, ARC_HALF_ANGLE)` (spread ±90% of the half-angle, every cone still covers the target);
`spin` waits 0 and `spinLayout(starts)` spreads simultaneous hammers evenly around the player, staggering their
first hits by `SPIN_HIT_COOLDOWN × rank ÷ group`. `copySlots(weapons)` gives each weapon its `CopySlot`.

## Accessories and statuses

`ACCESSORIES` effects: `adjacent` (`damagePct`, `attackSpeedPct`, `burn`) apply only to touching weapons;
`global` (`armor`, `maxHp`, `regen`, `magnet`, `coinPct`) to the player. ★ and the accessory perk scale values.
Burn (`src/battle/status.ts`): `applyBurn` keeps the stronger dps and refreshes duration (no stacking);
`tickBurn`; burn damage is gathered into one orange number per `BURN_NUMBER_EVERY = 1` s (`tickBurnNumber`) and a
red film sprite follows the enemy while it burns.

## Feedback and caps

| Thing | Rule | Where |
|---|---|---|
| Damage numbers | tier by `damageTier`: < 15 white 8 px, ≥ `BIG_DAMAGE` 15 yellow 10 px, ≥ `HUGE_DAMAGE` 40 orange 12 px pop | `src/battle/impact.ts`, `NUMBER_STYLE` in world |
| Number cap | `MAX_DAMAGE_TEXTS = 40` alive; player hits pass `force` | `BattleWorld.floatNumber` |
| Sparks | `SPARKS_PER_HIT = 3`, at most `MAX_SPARKS_PER_FRAME = 18` | world |
| Deaths | baked `fx_death_poof`, at most `MAX_DEATH_BURSTS_PER_FRAME = 5`; bosses 48 particles + shake | world |
| Baked fx | `playFx(key, x, y, depth)` skips when `MAX_LIVE_FX = 40` are alive | world |
| Hit-stop | `HIT_STOP` player 0.06, elite kill 0.07, boss heavy hit 0.03, boss kill 0.18; cooldown 0.35 | `src/battle/impact.ts` |
| Knockback | `KNOCKBACK_SPEED` 90 × strength, decay 14/s, cap 180, bosses × 0.15 | `src/battle/knockback.ts` |

## Numbers worth knowing

`PLAYER_IFRAMES` 0.5 s · `PLAYER_RADIUS` 6 · `BASE_MOVE_SPEED` 80 · armor: damage − armor, min 1 (`mitigated`) ·
`BASE_MAGNET_RADIUS` 40 · `COIN_PICKUP_RADIUS` 8 · `COIN_MAGNET_SPEED` 260 · `CAMERA_ZOOM` 2 (view = 180×320 world px) ·
enemy coin chance 0.3 (camp on: 0.4, `LATE_COIN_CHANCE`) · boss damage perk via `bossDamagePct`.

## Recipes (what to touch)

Step lists with tests and done criteria: [09-recipes.md](09-recipes.md).

- **Enemy**: `EnemyId` → stage `enemies` + wave `spawns` → art (`custom/*` or `sources.ts`) → `ENEMY_ART`.
- **Boss**: enemy entry with `boss(...)` → `StageDef.boss` → `BOSS_ATTACKS` → `ENEMY_ART` (scale 2–3, radius 18–22).
- **Boss attack**: see the end-to-end section above.
- **Weapon**: `WeaponId` → `WEAPONS` → `WEAPON_ART` + sprite → existing `pattern` or a new `WeaponPattern` with a
  `FIRE` entry, `PATTERN_TEXT` (`src/prep/describe.ts`), and `siblingGap` rule if copies should not alternate.
- **Accessory**: `AccessoryId` → `ACCESSORIES` → icon (`ITEM_ICON_SOURCES` or a custom `icon-${id}`) → for a new
  effect kind: `AccessoryEffect`, `computeLoadout`, `effectText` in `describe.ts`, balance model.

## Related

[README](README.md) · [01 architecture](01-architecture.md) · [05 stages and floors](05-stages-and-floors.md) ·
[07 meta, save, balance](07-meta-save-balance.md) · [09 recipes](09-recipes.md)
