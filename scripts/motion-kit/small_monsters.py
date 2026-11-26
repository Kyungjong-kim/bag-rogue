"""Monsters in the 0x72 cast's way (manual 10 §1-§6): head-body blob, #222222 outline, 2 tones per material with
the dark tone on the back column and lower band, two equal 2x2 eyes, no mouth (tusks allowed), 4-frame walker run
(head top 0/-1/0/+1, feet gap 1/2/0/0, f1 stride 1 px wider each side, f2 1 px taller).
Small mobs carry no weapon and no red band (user: a red band reads as a mouth on a small mob; weapons and extra
detail are for the bigger elite mobs). Canvas 16x16. weapon_* is kept for elites: a separate piece with its own
ink, one clear column from the body, on a 26x16 canvas.
Usage: python3 scripts/motion-kit/small_monsters.py <out_dir>   (writes monsters_small.json)"""
import json, sys
OUT = sys.argv[1]
ELITE = '--elite' in sys.argv            # elites: weapon on a 26x16 canvas; small mobs: 16x16, no weapon
W, H, OX = (26, 16, 4) if ELITE else (16, 16, 0)
WX = 1                                   # weapon shift right, so even the goblin's nose keeps a clear column
def blank(): return [['.'] * W for _ in range(H)]
def outline(g):
    add = [(x, y) for y in range(H) for x in range(W) if g[y][x] == '.' and any(
        0 <= x + dx < W and 0 <= y + dy < H and g[y + dy][x + dx] not in '.a' for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1)))]
    for x, y in add: g[y][x] = 'a'
    return g
def put(g, x, y, c):
    if 0 <= x < W and 0 <= y < H: g[y][x] = c
def body_goblin(g, dy):
    spans = {5: (6, 10), 6: (5, 11), 7: (5, 12), 8: (5, 12), 9: (5, 12), 10: (5, 11), 11: (5, 11), 12: (6, 10)}
    for y, (a, b) in spans.items():
        for x in range(a, b + 1): put(g, OX + x, y + dy, 'Q')
    for y in range(6, 12): put(g, OX + 5, y + dy, 'J')                              # back column dark
    for x in range(6, 11): put(g, OX + x, 12 + dy, 'J')                             # lower band dark
    for x, y, c in [(4, 6, 'Q'), (4, 7, 'Q'), (3, 7, 'J')]: put(g, OX + x, y + dy, c)   # back ear, short taper, no tip
    for x, y in [(7, 7), (8, 7), (7, 8), (8, 8), (10, 7), (11, 7), (10, 8), (11, 8)]: put(g, OX + x, y + dy, 'a')   # eyes
    put(g, OX + 8, 10 + dy, 'c'); put(g, OX + 11, 10 + dy, 'c')                    # two tusks, no mouth line
    put(g, OX + 13, 9 + dy, 'Q')                                                    # nose
def weapon_goblin(g, dy):
    # floating fist + club, upright, one clear column right of the body
    for x, y, c in [(20, 10, 'Q'), (21, 10, 'Q'), (20, 11, 'J'), (21, 11, 'J'),
                    (20, 9, '$'), (20, 8, '$'), (20, 7, '$'),
                    (19, 4, '%'), (20, 4, '%'), (21, 4, '$'), (19, 5, '%'), (20, 5, '%'), (21, 5, '$'), (20, 6, '$')]:
        put(g, x + WX, y + dy, c)
def body_skeleton(g, dy):
    for y, (a, b) in {2: (5, 11), 3: (4, 12), 4: (4, 12), 5: (4, 12), 6: (4, 12), 7: (4, 12), 8: (5, 11), 9: (6, 10)}.items():
        for x in range(a, b + 1): put(g, OX + x, y + dy, 'c')
    for y in range(3, 8): put(g, OX + 4, y + dy, 'D')
    for x in range(5, 12): put(g, OX + x, 8 + dy, 'D')
    put(g, OX + 6, 9 + dy, 'D')
    for x, y in [(6, 4), (7, 4), (6, 5), (7, 5), (9, 4), (10, 4), (9, 5), (10, 5)]: put(g, OX + x, y + dy, 'a')   # sockets
    put(g, OX + 8, 7 + dy, 'a')                                                     # nose hole
    put(g, OX + 8, 10 + dy, 'c')
    for x in range(6, 11): put(g, OX + x, 11 + dy, 'c')
    put(g, OX + 8, 11 + dy, 'D'); put(g, OX + 6, 11 + dy, 'D')
    for x in range(7, 10): put(g, OX + x, 12 + dy, 'D')
def weapon_skeleton(g, dy):
    # floating bony fist + short rusty sword pointing up, one clear column right of the skull
    for x, y, c in [(20, 10, 'c'), (21, 10, 'D'), (20, 11, 'D'), (21, 11, 'D'),
                    (19, 9, 'o'), (20, 9, 'o'), (21, 9, 'o'),
                    (20, 8, 'S'), (20, 7, 'S'), (20, 6, 'S'), (20, 5, 'S'), (20, 4, 'P'), (21, 7, 'P'), (21, 6, 'n')]:
        put(g, x + WX, y + dy, c)
def legs(g, frame, top, colours):
    back, front = colours
    if frame == 1:
        for x in (4, 5, 6): put(g, OX + x, top, back)
        for x in (9, 10, 11): put(g, OX + x, top, front)
        return
    for r in range(2 if frame == 2 else 1):
        for x in (6, 7): put(g, OX + x, top + r, back)
        for x in (9, 10): put(g, OX + x, top + r, front)
def build(body, weapon, legc):
    frames = []
    for f, (dy, gap) in enumerate([(0, 1), (-1, 2), (0, 0), (1, 0)]):
        b = blank(); body(b, dy); legs(b, f, 13 + dy, legc); outline(b)
        w = blank()
        if ELITE: weapon(w, dy); outline(w)
        g = [[w[y][x] if b[y][x] == '.' else b[y][x] for x in range(W)] for y in range(H)]
        low = max(y for y in range(H) for x in range(W) if b[y][x] != '.')
        shift = (H - 1 - gap) - low
        if shift > 0: g = [['.'] * W for _ in range(shift)] + g[:H - shift]
        elif shift < 0: g = g[-shift:] + [['.'] * W for _ in range(-shift)]
        frames.append([''.join(r) for r in g])
    return frames
# goblin skin: the 0x72 frog/slug ramp l (#4ba747) / Q (#3d734f) instead of the orc ramp, so it stands out on the
# dark-green forest floor (QA + user pick "A", 2026-11-26)
GOBLIN_RAMP = {'Q': 'l', 'J': 'Q'}
def recolour(frames, ramp):
    return [[''.join(ramp.get(c, c) for c in r) for r in f] for f in frames]
out = {'goblin': recolour(build(body_goblin, weapon_goblin, ('J', 'Q')), GOBLIN_RAMP),
       'skeleton': build(body_skeleton, weapon_skeleton, ('D', 'c'))}
json.dump(out, open(f"{OUT}/monsters_{'elite' if ELITE else 'small'}.json", 'w'))
for k, fr in out.items():
    print(k)
    for y in range(H): print('  '.join(f[y] for f in fr))
