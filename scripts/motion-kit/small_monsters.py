"""Monsters in the 0x72 cast's way (manual 10 §1-§6): 16x16, head-body blob, #222222 outline, 2 tones per
material with the dark tone on the back column and lower band, 2x2 pupils on the front half with the far eye
notching the front outline, no mouth (user rule), a small weapon held at the front. Run = 4 walker frames:
head top 0/-1/0/+1, feet gap 1/2/0/0, f1 back leg kicks out, f2 1 px taller."""
import json, sys
S = sys.argv[1]
W = H = 16
def blank(): return [['.'] * W for _ in range(H)]
def outline(g):
    add = [(x, y) for y in range(H) for x in range(W) if g[y][x] == '.' and any(
        0 <= x + dx < W and 0 <= y + dy < H and g[y + dy][x + dx] not in '.a' for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1)))]
    for x, y in add: g[y][x] = 'a'
    return g
def body_goblin(g, dy):
    spans = {5: (6, 10), 6: (5, 11), 7: (5, 12), 8: (5, 12), 9: (5, 12), 10: (5, 11), 11: (5, 11), 12: (6, 10)}
    for y, (a, b) in spans.items():
        for x in range(a, b + 1): g[y + dy][x] = 'Q'
    for y in range(6, 12): g[y + dy][5 if y > 5 else 6] = 'J'                     # back column dark
    for x in range(6, 11): g[12 + dy][x] = 'J'                                     # lower band dark
    for x, y in [(4, 7), (3, 7), (2, 6)]: g[y + dy][x] = 'Q'                       # long back ear (the front one is hidden in 3/4)
    g[7 + dy][2] = '.'; g[6 + dy][2] = 'Q'; g[7 + dy][3] = 'J'
    for x, y in [(8, 7), (8, 8), (10, 7), (11, 7), (10, 8), (11, 8)]: g[y + dy][x] = 'a'   # eye toward the facing side bigger (2x2), back eye 1x2 (user)
    g[9 + dy][13] = 'Q'                                                            # hooked nose, 1 px
    for x in range(6, 11): g[11 + dy][x] = 'z'
    g[11 + dy][6] = 'y'                                                            # loincloth, back dark
    for x, y, c in [(12, 10, 'Q'), (13, 9, '$'), (13, 8, '$'), (13, 7, '%'), (14, 7, '%'), (13, 6, '%'), (14, 6, '$')]:
        g[y + dy][x] = c                                                           # fist + small club
def body_skeleton(g, dy):
    for y, (a, b) in {2: (5, 11), 3: (4, 12), 4: (4, 12), 5: (4, 12), 6: (4, 12), 7: (4, 12), 8: (5, 11), 9: (6, 10)}.items():
        for x in range(a, b + 1): g[y + dy][x] = 'c'
    for y in range(3, 8): g[y + dy][4] = 'D'                                       # back column
    for x in range(5, 12): g[8 + dy][x] = 'D'
    g[9 + dy][6] = 'D'
    for x, y in [(6, 4), (6, 5), (9, 4), (10, 4), (9, 5), (10, 5)]: g[y + dy][x] = 'a'   # socket toward the facing side bigger (2x2), back one 1x2
    g[7 + dy][8] = 'a'                                                             # nose hole between, below
    g[10 + dy][8] = 'c'                                                            # neck
    for x in range(6, 11): g[11 + dy][x] = 'c'                                     # ribs
    g[11 + dy][8] = 'D'; g[11 + dy][6] = 'D'
    for x in range(7, 10): g[12 + dy][x] = 'D'                                     # pelvis
    for x, y, c in [(11, 11, 'c'), (12, 10, 'o'), (12, 9, 'S'), (12, 8, 'S'), (12, 7, 'S'), (12, 6, 'P')]:
        g[y + dy][x] = c                                                           # bony fist + short blade
    g[6 + dy][12] = 'P'
def legs(g, frame, top, colours):
    back, front = colours
    if frame == 1:   # stride: back leg kicks out behind, front leg reaches forward (both 1 px wider), like 0x72 f1
        for x in (4, 5, 6): g[top][x] = back
        for x in (9, 10, 11): g[top][x] = front
        return
    rows = 2 if frame == 2 else 1                                                  # f2 is 1 px taller
    for r in range(rows):
        g[top + r][6] = back; g[top + r][7] = back
        g[top + r][9] = front; g[top + r][10] = front
def build(kind):
    frames = []
    cfg = {'goblin': (body_goblin, ('J', 'Q'), 13), 'skeleton': (body_skeleton, ('D', 'c'), 13)}[kind]
    body, legc, leg_top = cfg
    for f, (dy, gap) in enumerate([(0, 1), (-1, 2), (0, 0), (1, 0)]):
        g = blank(); body(g, dy)
        top = leg_top + dy
        legs(g, f, top, legc)
        outline(g)
        # feet gap: the lowest drawn row must sit `gap` rows above the canvas bottom; shift the whole frame if needed
        low = max(y for y in range(H) for x in range(W) if g[y][x] != '.')
        shift = (H - 1 - gap) - low
        if shift:
            g = [['.'] * W for _ in range(shift)] + g[:H - shift] if shift > 0 else g[-shift:] + [['.'] * W for _ in range(-shift)]
        frames.append([''.join(r) for r in g])
    return frames
out = {k: build(k) for k in ('goblin', 'skeleton')}
json.dump(out, open(f'{S}/monsters_small.json', 'w'))
for k, fr in out.items():
    print(k)
    for y in range(H): print('   '.join(f[y] for f in fr))
