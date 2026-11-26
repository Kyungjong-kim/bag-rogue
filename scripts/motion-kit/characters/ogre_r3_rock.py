"""Ogre round 3: the thrown rock, embedded and crumbling, in the new look (sheet 13: the faceted warm grey-brown
boulder of the user's reference; the same rock the lift keys carry).

Same slots and canvases as the game's current art (`src/game/art/custom/fortressFx.ts`, `BOULDER_ART` in world.ts,
scale x2): ogre_boulder_tilt_0..4 (24x22, the flight angle 0..60 deg below horizontal in 15 deg steps),
ogre_boulder_embedded (36x32, crater pivot 19, 26), ogre_boulder_crumble_0..3 (36x32, once). The crater ground is
the current art's own. 12 §5: an impact breaks into real fragments, not an egg-shell crack.

Usage: python3 ogre_r3_rock.py <out_dir>   (writes <key>.png, rock.json, rock_sheet.png, rock_throw.gif)
"""
import json, math, os, sys
from PIL import Image

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = sys.argv[1]
sys.path.insert(0, os.path.dirname(HERE)); sys.path.insert(0, HERE); sys.argv = sys.argv[:1] + [OUT]
import blob_template as bt          # noqa: E402  slop-exempt: needs sys.path set and argv trimmed before import
import ogre_r3_poses as op          # noqa: E402  slop-exempt: same

OLD = json.load(open(os.path.join(os.path.dirname(OUT.rstrip('/')), 'old_boulder_grids.json')))
ROCK = op.ROCK                                       # 16 x 15 faceted boulder
RW, RH = op.size(ROCK); RC = ((RW - 1) / 2, (RH - 1) / 2)
ROCKCOL = set('onq')

def blank(w, h): return [['.'] * w for _ in range(h)]

def outline(g, keep=lambda c: c in ROCKCOL):
    """#222222 all round the rock cells (the fx art's full outline)."""
    H, W = len(g), len(g[0]); out = [r[:] for r in g]
    for y in range(H):
        for x in range(W):
            if g[y][x] == '.' and any(0 <= x + dx < W and 0 <= y + dy < H and keep(g[y + dy][x + dx])
                                      for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1))):
                out[y][x] = 'a'
    return out

def rotated(deg):
    """The rock turned by `deg` (nearest neighbour about its centre): it spins in flight."""
    t = math.radians(deg); cells = {}
    for y in range(-12, 13):
        for x in range(-12, 13):
            sx = x * math.cos(t) + y * math.sin(t) + RC[0]; sy = -x * math.sin(t) + y * math.cos(t) + RC[1]
            c = ROCK.get((round(sx), round(sy)))
            if c: cells[(x, y)] = c
    return cells

def put(g, cells, cx, cy):
    for (x, y), c in cells.items():
        X, Y = x + cx, y + cy
        if 0 <= Y < len(g) and 0 <= X < len(g[0]): g[Y][X] = c

def tidy(cells):
    """Nearest-neighbour turning leaves lone spikes on the rim: drop rock cells with fewer than 2 rock neighbours."""
    for _ in range(2):
        cells = {p: c for p, c in cells.items() if sum((p[0] + dx, p[1] + dy) in cells for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1))) >= 2}
    return cells

def tilt(k):
    g = blank(24, 22); put(g, tidy(rotated(15 * k)), 12, 11); return outline(g)

CRATER = [[c if c in 'uprP' or (c == 'a' and y >= 22) else '.' for c in r] for y, r in enumerate(OLD['ogre_boulder_embedded'])]

def with_crater(rock_cells_at):
    """The crater's back (above row 25), the rock, then the crater's front lip (row 25 and below)."""
    g = blank(36, 32)
    for y in range(32):
        for x in range(36):
            if y < 25 and CRATER[y][x] != '.': g[y][x] = CRATER[y][x]
    for cells, cx, cy in rock_cells_at: put(g, cells, cx, cy)
    g = outline(g)
    for y in range(25, 32):
        for x in range(36):
            if CRATER[y][x] != '.': g[y][x] = CRATER[y][x]
    return g

def rock_cells():
    return {(x - round(RC[0]), y - round(RC[1])): c for (x, y), c in ROCK.items()}

def embedded():
    return with_crater([(rock_cells(), 19, 26 - RH // 2 + 2)])   # sunk 2 rows into the crater

def chunks():
    """The rock split into three faceted pieces by direction from its middle: left, right, top."""
    parts = {0: {}, 1: {}, 2: {}}
    for (x, y), c in rock_cells().items():
        a = math.degrees(math.atan2(-y + 1, x)) % 360
        parts[0 if 110 <= a < 250 else 1 if (a < 50 or a >= 290) else 2][(x, y)] = c
    return parts

def erode(cells):
    return {p: c for p, c in cells.items() if all((p[0] + dx, p[1] + dy) in cells for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1)))} or cells

def crumble(f):
    base_y = 26 - RH // 2 + 2; parts = chunks()
    if f == 0:   # cracked through: dark seams between the pieces
        cells = rock_cells()
        for (x, y) in list(cells):
            mine = next(i for i, p in parts.items() if (x, y) in p)
            if any((x + dx, y + dy) in cells and (x + dx, y + dy) not in parts[mine] for dx, dy in ((1, 0), (0, 1))): cells[(x, y)] = 'q'
        return with_crater([(cells, 19, base_y)])
    dirs = {0: (-1, 0), 1: (1, 0), 2: (0, -1)}
    if f == 1:   # the pieces part
        return with_crater([(p, 19 + dirs[i][0] * 2, base_y + dirs[i][1] * 2) for i, p in parts.items()])
    if f == 2:   # smaller, falling outward, sinking
        return with_crater([(erode(p), 19 + dirs[i][0] * 4, base_y + 2 + dirs[i][1]) for i, p in parts.items()])
    pebbles = {(0, 0): 'n', (1, 0): 'q', (0, 1): 'q', (1, 1): 'q'}   # last: a few pebbles in the crater
    return with_crater([(pebbles, x, y) for x, y in ((12, 24), (25, 24), (18, 23), (21, 25))])

def main():
    os.makedirs(OUT, exist_ok=True); pal = bt.palette()
    art = {f'ogre_boulder_tilt_{k}': tilt(k) for k in range(5)}
    art['ogre_boulder_embedded'] = embedded()
    for f in range(4): art[f'ogre_boulder_crumble_{f}'] = crumble(f)
    art = {k: [''.join(r) for r in g] for k, g in art.items()}
    json.dump(art, open(f'{OUT}/rock.json', 'w'), indent=0)
    sc = 6; ims = []
    for k, g in art.items():
        im = bt.sprite(g, pal); im.save(f'{OUT}/{k}.png'); ims.append(im.resize((im.width * sc, im.height * sc), Image.NEAREST))
    sheet = Image.new('RGBA', (sum(i.width for i in ims) + 10 * len(ims), max(i.height for i in ims)), (232, 232, 232, 255)); x = 0
    for i in ims: sheet.alpha_composite(i, (x, sheet.height - i.height)); x += i.width + 10
    sheet.save(f'{OUT}/rock_sheet.png')
    frames = []   # a throw on the fortress floor: flight (tilt by angle) -> embedded hold -> crumble
    for i in range(6):
        f = bt.floor_image(120, 60); t = i / 5; x, y = 10 + 90 * t, 8 + 30 * t
        sp = bt.sprite(art[f'ogre_boulder_tilt_{min(4, i)}'], pal); f.alpha_composite(sp, (int(x), int(y))); frames.append((f, 50))
    for k, d in (('ogre_boulder_embedded', 450), ('ogre_boulder_crumble_0', 80), ('ogre_boulder_crumble_1', 80),
                 ('ogre_boulder_crumble_2', 80), ('ogre_boulder_crumble_3', 300)):
        f = bt.floor_image(120, 60); sp = bt.sprite(art[k], pal); f.alpha_composite(sp, (100 - 19, 50 - 26)); frames.append((f, d))
    q = [f.resize((f.width * 3, f.height * 3), Image.NEAREST).convert('P') for f, _ in frames]
    q[0].save(f'{OUT}/rock_throw.gif', save_all=True, append_images=q[1:], duration=[d for _, d in frames], loop=0)
    print('ok', {k: f'{len(g[0])}x{len(g)}' for k, g in art.items()})

if __name__ == '__main__':
    main()
