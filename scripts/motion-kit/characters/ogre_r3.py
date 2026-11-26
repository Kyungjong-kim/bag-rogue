"""Ogre round 3: one base cut on the big_bulky blob template (sheet 13, "Ogre round 3", confirmed 2026-11-26).

Painted part by part on the template's part grid (the user's blob and ink), then the hammer and the two fists
moved to the front. The user adjusts this cut in Piskel ("내가 픽스켈로 다시 조정해서 제공해줄게").

Usage: python3 ogre_r3.py <out_dir>   (writes ogre_r3.json, ogre_r3_zoom.png, ogre_r3_game.png, ogre_r3_lint.txt,
ogre_r3.piskel; needs Pillow)
"""
import json, os, subprocess, sys
from PIL import Image

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = sys.argv[1]
sys.path.insert(0, os.path.dirname(HERE)); sys.argv = sys.argv[:1] + [OUT]
import blob_template as bt   # noqa: E402  slop-exempt: needs sys.path set and argv trimmed before import

OX = 6   # the canvas grows left for the hammer head (and right by the same, so the feet stay centred)
W, H = bt.W + 2 * OX + 1, bt.H

def base():
    """Template part grid, shifted right by OX, with the template fists and their ink removed."""
    g = bt.flat_grid('big_bulky'); own = bt.ink_owner(g)
    out = [['.'] * W for _ in range(H)]
    for y, r in enumerate(g):
        for x, c in enumerate(r):
            if c in 'Ff' or (c == 'a' and own.get((x, y)) in ('F', 'f')): continue
            out[y][x + OX] = c
    return out

def rows_of(g, part):
    cells = {}
    for y, r in enumerate(g):
        for x, c in enumerate(r):
            if c == part: cells.setdefault(y, []).append(x)
    return cells

def paint(parts):
    """Part codes -> 0x72 palette chars (sheet: shading B, light from the top-left, <= 3 tones per material)."""
    g = [r[:] for r in parts]
    head = rows_of(parts, 'h'); top, bot = min(head), max(head)
    for y, xs in head.items():
        for x in xs:
            g[y][x] = 'Z' if x == max(xs) or y == bot else 'Y'   # no light band: 0x72's light green reads as hair
    for part, (light, mid, dark) in (('S', ('S', 'P', '#')), ('s', ('P', '#', '#'))):
        sh = rows_of(parts, part); t, b = min(sh), max(sh)
        for y, xs in sh.items():
            for x in xs:
                g[y][x] = light if y <= t + 1 else dark if y >= b - 1 else mid
    torso = rows_of(parts, 't'); tb = max(torso)
    split = 21 + OX   # the tabard's red | blue seam (centre of the torso the fists and handle leave visible)
    for y, xs in torso.items():
        for x in xs:
            if y == tb: g[y][x] = 'b'                                  # gold trim
            elif x < split: g[y][x] = '!' if y >= tb - 2 else 'j'      # red half, dark lower band
            else: g[y][x] = 'w' if x >= max(xs) - 1 or y >= tb - 2 else '7'   # blue half, dark back and lower band
    for x, y in ((14, 21), (15, 21), (15, 22), (14, 23)):              # lion: a few gold pixels on the red
        g[y][x + OX] = 'b'
    for x, y in ((22, 25), (23, 26), (24, 25)):                        # chevron on the blue
        g[y][x + OX] = 'b'
    for part, colours in (('L', ('7', '7', 'S', 'P', 'P')), ('l', ('w', 'w', 'P', '#', '#'))):
        leg = rows_of(parts, part); hip = min(leg)
        for y, xs in leg.items():
            for x in xs: g[y][x] = colours[min(y - hip, 4)]           # trousers / knee guard / boot, colour only
    return g

def put_item(g, cells, ink=True):
    """Place an item ({(x, y): char}) in front, with #222222 on its right and bottom (the template's ink side)."""
    for (x, y), c in cells.items(): g[y][x] = c
    if ink:
        for (x, y) in cells:
            for dx, dy in ((1, 0), (0, 1)):
                nx, ny = x + dx, y + dy
                if 0 <= nx < W and ny < H and (nx, ny) not in cells: g[ny][nx] = 'a'

def ears_face(g):
    for x, y in ((15, 11), (15, 12), (16, 12), (17, 12), (16, 13), (17, 13)):   # back ear, pointed up-left
        g[y][x + OX] = 'Y' if y < 13 else 'Z'
    g[11][15 + OX] = 'Z'
    for x0 in (20, 23):                                                          # standard 2x2 eyes
        for dx in (0, 1):
            for y in (14, 15): g[y][x0 + dx + OX] = 'a'
    g[17][21 + OX] = 'c'; g[17][24 + OX] = 'c'                                   # tusks, no mouth line

def hammer(g):
    head = {}
    x0, x1, y0, y1 = -4, 6, 22, 33                                    # bigger than the ogre's head, low at the back
    for y in range(y0, y1 + 1):
        for x in range(x0, x1 + 1):
            head[(x + OX, y)] = ('S' if y <= y0 + 1 and x < x1 - 1 else '#' if x >= x1 - 1 or y >= y1 - 1
                                 or y in (27, 28) else 'P')
    for x, y in ((0, 21), (1, 21), (0, 20), (-5, 27), (-5, 28), (-6, 27)):  # spikes on top and at the back
        head[(x + OX, y)] = '#'
    put_item(g, head)
    handle = {}
    for x in range(7, 31):                                            # rises toward the front
        y = round(27 - (x - 7) * 8 / 23)
        handle[(x + OX, y)] = 'P'; handle[(x + OX, y + 1)] = '#'
    put_item(g, handle)
    fist = {(0, 1): 'Y', (0, 2): 'Y', (1, 0): 'Y', (2, 0): 'Y', (1, 1): 'Y', (2, 1): 'Y', (1, 2): 'Y', (2, 2): 'Z',
            (3, 1): 'Z', (3, 2): 'Z', (1, 3): 'Z', (2, 3): 'Z'}
    for fx, fy in ((25, 19), (12, 23)):                               # far fist, then the near fist in front
        put_item(g, {(fx + dx + OX, fy + dy): c for (dx, dy), c in fist.items()})

def tidy(g):
    """Shading B has no single-pixel highlights: a lone light pixel takes its material's base tone. Then close the
    template's ink side: an empty cell right of or below a colour gets ink (not under the feet, not under the lit
    left contour)."""
    base = {'l': 'Y', 'S': 'P', 'j': '!', 'g': '7'}
    for y in range(H):
        for x in range(W):
            c = g[y][x]
            if c in base and not any(0 <= x + dx < W and 0 <= y + dy < H and g[y + dy][x + dx] == c
                                     for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1))):
                g[y][x] = base[c]
    for y in range(H):
        for x in range(W):
            if g[y][x] in '.a': continue
            if x + 1 < W and g[y][x + 1] == '.': g[y][x + 1] = 'a'
            if y + 1 < H and g[y + 1][x] == '.' and not (x and g[y][x - 1] == '.'): g[y + 1][x] = 'a'

def main():
    parts = base()
    g = paint(parts)
    ears_face(g)
    hammer(g)
    tidy(g)
    grid = [''.join(r) for r in g]
    json.dump(grid, open(f'{OUT}/ogre_r3.json', 'w'))
    lint = subprocess.run([sys.executable, os.path.join(bt.ROOT, 'scripts/motion-kit/lint72.py'), f'{OUT}/ogre_r3.json',
                           '--canvas', f'{W}x{H}', '--accents', '3', '--skin', 'YZl', '--legs', '5', '--ink', 'rb'],
                          capture_output=True, text=True).stdout
    open(f'{OUT}/ogre_r3_lint.txt', 'w').write(lint)
    pal = bt.palette(); sp = bt.sprite(grid, pal)
    body = [y for y, r in enumerate(grid) if r.strip('.')]
    sc = 10; z = Image.new('RGBA', (W * sc * 2 + 20, (H - body[0] + 3) * sc), (232, 232, 232, 255))
    big = sp.resize((W * sc, H * sc), Image.NEAREST).crop((0, (body[0] - 2) * sc, W * sc, H * sc))
    z.alpha_composite(big, (0, 0)); z.alpha_composite(big.transpose(Image.FLIP_LEFT_RIGHT), (W * sc + 20, 0))
    z.save(f'{OUT}/ogre_r3_zoom.png')
    knight = [r for r in json.load(open(os.path.join(bt.ROOT, 'scripts/motion-kit/characters/knight.json')))['grid'] if r.strip('.')]
    old = json.load(open(os.path.join(OUT, '..', 'ogre_reskin', 'old_ogre_grids.json')))['ogre_run_f0']
    im = bt.floor_image(230, 80); k = bt.sprite(knight, pal); im.alpha_composite(k, (8, 76 - k.height))
    o = bt.sprite(old, pal); o = o.resize((o.width * 2, o.height * 2), Image.NEAREST); im.alpha_composite(o, (26, 76 - o.height))
    b = sp.resize((W * 2, H * 2), Image.NEAREST); im.alpha_composite(b, (110, 76 - b.height))
    im.resize((im.width * 3, im.height * 3), Image.NEAREST).save(f'{OUT}/ogre_r3_game.png')
    bt.write_piskel(sp, 'ogre_r3', f'{OUT}/ogre_r3.piskel')
    print('\n'.join(grid)); print(lint)

if __name__ == '__main__':
    main()
