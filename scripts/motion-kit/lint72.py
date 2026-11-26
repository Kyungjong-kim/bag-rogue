"""Rule check for a 0x72-style boss grid (manual 10 §2-§7, 12 §3 leg rule): canvas, ink, ramps (<= 3 tones each,
<= 2 accent ramps), white use, pupils on the front half, feet (last row, colour only: no ink row under them, no toe,
<= 2 leg rows, 2-4 px wide), feet centred so a flip does not jump. Exits 1 on any FAIL: never show a FAIL sprite.
Usage: lint72.py grid.json [--canvas 40x36] [--accents 2] [--skin lQJ] [--legs 2] [--ink all|rb] [--skip eyes,toe] [--allow-ink 'x,y;x,y'] [--material onq]
(only widen these when the character's sheet in manual 13 says so; --legs / --ink rb: big-mob blob templates;
--skip / --allow-ink: checks or pixels a sheet waives, e.g. the ogre's eyeless frown, bent leg, bare thigh)"""
import json, sys
args = sys.argv[1:]
def opt(name, default):
    return args[args.index(name) + 1] if name in args else default
grid = json.load(open(args[0])); W, H = len(grid[0]), len(grid)
CW, CH = (int(v) for v in opt('--canvas', '40x36').split('x')); MAX_ACC = int(opt('--accents', '2'))
FAMILY = set(opt('--skin', 'lQJ')); MAX_LEGS = int(opt('--legs', '2')); ARMOUR = {'P', '#', 'S', 't', 'p'}
ACCENTS = [{'z', 'y', 'j', '!'}, {'7', 'w', 'g'}, {'$', '%', 'n'}, {'k', 'C', 'x'}, {'b', '3', 'A', 'B'}]   # disjoint ramps
used = {c for r in grid for c in r} - {'.'}
res = {}
res[f'canvas {CW}x{CH}'] = (W, H) == (CW, CH)
edge_bad = [(x, y) for y in range(H) for x in range(W) if grid[y][x] not in '.a' and any(
    (not (0 <= x + dx < W and 0 <= y + dy < H) and not (y == H - 1 and dy == 1)) or
    (0 <= x + dx < W and 0 <= y + dy < H and grid[y + dy][x + dx] == '.') for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1)))]   # feet: no ink under them
if opt('--ink', 'all') == 'rb':   # big-mob blob templates: the user's ink sits on the right and bottom (sheet 13);
    # a bottom edge on the lit left contour (empty on its left) stays bare, as the user draws it
    edge_bad = [(x, y) for y in range(H) for x in range(W) if grid[y][x] not in '.a' and any(
        (not (0 <= x + dx < W and 0 <= y + dy < H) and not (y == H - 1 and dy == 1)) or
        (0 <= x + dx < W and 0 <= y + dy < H and grid[y + dy][x + dx] == '.' and not (dy and x and grid[y][x - 1] == '.'))
        for dx, dy in ((1, 0), (0, 1)))]
    allow = {tuple(map(int, xy.split(','))) for xy in filter(None, opt('--allow-ink', '').split(';'))}   # sheet 13 only
    res['right and bottom edge pixels are #222222 ink'] = not [p for p in edge_bad if p not in allow]
else:
    res['every edge pixel is #222222 ink'] = not edge_bad
MATERIAL = set(opt('--material', ''))   # an extra material a sheet names (e.g. the ogre's rock `onq`)
used = used - MATERIAL if MATERIAL else used
acc = [a for a in ACCENTS if used & a]
other = used - FAMILY - ARMOUR - {'a', 'c'} - set().union(*acc) if acc else used - FAMILY - ARMOUR - {'a', 'c'}
res['only family/armour/accent ramps (+ ink, white)'] = not other
res[f'<= {MAX_ACC} accent ramps'] = len(acc) <= MAX_ACC
res['<= 3 tones per material'] = all(len(used & s) <= 3 for s in [FAMILY, ARMOUR] + ACCENTS) and len(MATERIAL) <= 3
# a light tone must come in clusters: no single pixel of the lightest tone with no same-tone neighbour
LIGHT = {'l', 'S', 'j', 'g', 'n', 'C'}
if MATERIAL: LIGHT = (LIGHT - MATERIAL) | {opt('--material', '')[0]}   # its first char is its light tone
dots = [(x, y) for y in range(H) for x in range(W) if grid[y][x] in LIGHT and not any(
    0 <= x + dx < W and 0 <= y + dy < H and grid[y + dy][x + dx] == grid[y][x] for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1)))]
res['no single-pixel highlight dots'] = not dots
whites = sum(r.count('c') for r in grid)
res['white only for eyes/tusks (<= 6 px)'] = whites <= 6
# pupils: 2x2 ink blocks inside the head (skin) on its front (right) half
skin = [(x, y) for y in range(H) for x in range(W) if grid[y][x] in FAMILY]
hx0 = min(x for x, _ in skin); hx1 = max(x for x, _ in skin); mid = (hx0 + hx1) / 2
pupils = [(x, y) for y in range(H - 1) for x in range(W - 1) if all(grid[y + j][x + i] == 'a' for i in (0, 1) for j in (0, 1))
          and all(0 <= x + i < W and any(grid[y + j][x + i] in FAMILY for j in (0, 1)) for i in (-1, 2))]   # skin on both sides = inside the face
res['2x2 pupils on the front half'] = bool(pupils) and all(x + 0.5 >= mid - 1 for x, _ in pupils)
res['feet on the last row'] = any(c != '.' for c in grid[-1])
# feet = colour runs on the last row (12 §3: a colour change only, no foot shape, no toe, no ink row under them)
runs = []
for x in range(W):
    if grid[-1][x] not in '.a':
        if runs and runs[-1][1] == x - 1: runs[-1][1] = x
        else: runs.append([x, x])
res['no ink row under the feet (feet are colour on the last row)'] = bool(runs)
res['two feet, 2-4 px wide'] = len(runs) == 2 and all(2 <= b - a + 1 <= 4 for a, b in runs)
res['no toe (foot no wider than the leg above)'] = all(
    grid[H - 2][x] not in '.a' or x not in range(a, b + 1) for a, b in runs for x in range(a, b + 1)) and all(
    grid[H - 2][a - 1] in '.a' and grid[H - 2][b + 1] in '.a' for a, b in runs if 0 < a and b < W - 1) and all(
    all(grid[H - 2][x] not in '.a' for x in range(a, b + 1)) for a, b in runs)
def leg_rows(a, b):
    n = 0; y = H - 1
    while y >= 0 and all(grid[y][x] not in '.a' for x in range(a, b + 1)) and grid[y][a - 1] == 'a' and grid[y][b + 1] == 'a':
        n += 1; y -= 1
    return n
res[f'legs <= {MAX_LEGS} rows below the body'] = bool(runs) and all(leg_rows(a, b) <= MAX_LEGS for a, b in runs)
fc = sum(x for a, b in runs for x in range(a, b + 1)) / max(1, sum(b - a + 1 for a, b in runs))
res['feet centred in the canvas (+-1 px, flip does not jump)'] = bool(runs) and abs(fc - (W - 1) / 2) <= 1
SKIP = {'eyes': '2x2 pupils on the front half', 'toe': 'no toe (foot no wider than the leg above)'}
for key in filter(None, opt('--skip', '').split(',')):   # only when the character's sheet (13) says so
    res.pop(SKIP[key], None); print(f'SKIP {SKIP[key]} (sheet 13)')
for k, v in res.items(): print(('PASS ' if v else 'FAIL ') + k + ('' if v else f'  {other if "ramps" in k else ""}'))
print('ALL PASS' if all(res.values()) else 'FIX NEEDED')
sys.exit(0 if all(res.values()) else 1)
