"""Rule check for a 0x72-style boss grid (manual 10 §2-§7): canvas, ink, ramps (<= 3 tones each, <= 2 accent ramps),
white use, pupils on the front half, feet on the last row."""
import json, sys
grid = json.load(open(sys.argv[1])); W, H = len(grid[0]), len(grid)
FAMILY = {'l', 'Q', 'J'}; ARMOUR = {'P', '#', 'S'}; ACCENTS = [{'z', 'y', 'j'}, {'7', 'w', 'g'}, {'$', '%', 'n'}, {'k', 'C', 'x'}]   # disjoint ramps
used = {c for r in grid for c in r} - {'.'}
res = {}
res['canvas 40x36'] = (W, H) == (40, 36)
edge_bad = [(x, y) for y in range(H) for x in range(W) if grid[y][x] not in '.a' and any(
    not (0 <= x + dx < W and 0 <= y + dy < H) or grid[y + dy][x + dx] == '.' for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1)))]
res['every edge pixel is #222222 ink'] = not edge_bad
acc = [a for a in ACCENTS if used & a]
other = used - FAMILY - ARMOUR - {'a', 'c'} - set().union(*acc) if acc else used - FAMILY - ARMOUR - {'a', 'c'}
res['only family/armour/accent ramps (+ ink, white)'] = not other
res['<= 2 accent ramps'] = len(acc) <= 2
res['<= 3 tones per material'] = all(len(used & s) <= 3 for s in [FAMILY, ARMOUR] + ACCENTS)
# a light tone must come in clusters: no single pixel of the lightest tone with no same-tone neighbour
LIGHT = {'l', 'S', 'j', 'g', 'n', 'C'}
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
for k, v in res.items(): print(('PASS ' if v else 'FAIL ') + k + ('' if v else f'  {other if "ramps" in k else ""}'))
print('ALL PASS' if all(res.values()) else 'FIX NEEDED')
