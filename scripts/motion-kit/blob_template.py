"""Blob silhouette templates per body type (manual 12 §11, sheet 13 "Big-mob blob template").

A template is a grid of PART codes, not colours: one char per pixel, '.' empty, 'a' #222222 ink between parts.
The grid is the part mask; the json also stores the row map, the feet pivot and the fist anchors. Characters are
painted on top later; motions move the parts.

Parts: h head, t torso, S/s front/back shoulder, F/f front/back fist, L/l front/back leg (front = screen right,
the facing side; the figure faces right in 3/4).

Usage: python3 blob_template.py <out_dir>   (writes big_bulky.json, big_bulky_zoom.png, big_bulky_game.png,
big_bulky_lint.json, big_bulky_lint.txt and big_bulky.piskel; needs Pillow)

The .piskel (1 frame, guide colours) is only for the user to edit the draft in Piskel (sheet 13, 2026-11-26); the
user's edit comes back as a screenshot or file and is read into the part grid again.
"""
import base64, io, json, os, re, subprocess, sys
from PIL import Image

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
OUT = sys.argv[1] if len(sys.argv) > 1 else os.path.join(ROOT, '.superpowers', 'previews', 'character-design', 'blob_templates')
os.makedirs(OUT, exist_ok=True)

# guide colours, as motion_kit stage 2: head grey, body red, front (near) light blue, back (far) dark blue
GUIDE = {'h': (214, 214, 214), 't': (200, 70, 60), 'S': (90, 170, 230), 'F': (90, 170, 230), 'L': (90, 170, 230),
         's': (40, 70, 140), 'f': (40, 70, 140), 'l': (40, 70, 140), 'a': (34, 34, 34)}
LINT_CHARS = {'h': 'Y', 't': 't', 'S': 'P', 'F': 'P', 'L': 'P', 's': 'p', 'f': 'p', 'l': 'p', 'a': 'a'}

W, H = 40, 36

def spans(rows):
    """{row: (x0, x1)} inclusive fills."""
    return rows

def layer(part, fill):
    g = [['.'] * W for _ in range(H)]
    for y, (x0, x1) in fill.items():
        for x in range(x0, x1 + 1): g[y][x] = part
    for y in range(H):   # #222222 ink round the part (4-neighbour); none below the last row (feet: colour only)
        for x in range(W):
            if g[y][x] == '.' and any(0 <= x + dx < W and 0 <= y + dy < H and g[y + dy][x + dx] == part
                                      for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1))):
                g[y][x] = 'a'
    return g

def rows(*items):
    out = {}
    for ys, x0, x1 in items:
        for y in (ys if isinstance(ys, range) else [ys]): out[y] = (x0, x1)
    return out

# bulky type: body 26 rows (10-35), head 10 rows (10-19, ~38 %) sunk between the shoulders, 2 leg rows
BULKY = [   # back to front
    ('l', rows((range(34, 36), 16, 18))),
    ('L', rows((range(34, 36), 21, 23))),
    ('f', rows((range(25, 29), 6, 10))),
    ('s', rows((16, 8, 13), (range(17, 22), 7, 14), (22, 8, 13))),
    ('t', rows((17, 13, 26), (range(18, 29), 11, 28), (range(29, 31), 12, 27), (range(31, 33), 13, 26))),
    ('h', rows((11, 18, 24), (12, 16, 26), (range(13, 17), 15, 27), (17, 16, 26), (18, 17, 25))),
    ('S', rows((16, 26, 31), (range(17, 22), 25, 32), (22, 26, 31))),
    ('F', rows((range(25, 29), 28, 32))),
]

def build(parts):
    g = [['.'] * W for _ in range(H)]
    for part, fill in parts:
        L = layer(part, fill)
        for y in range(H):
            for x in range(W):
                if L[y][x] != '.': g[y][x] = L[y][x]
    return [''.join(r) for r in g]

def extent(grid, codes):
    cells = [(x, y) for y, r in enumerate(grid) for x, c in enumerate(r) if c in codes]
    if not cells: return None
    xs, ys = [c[0] for c in cells], [c[1] for c in cells]
    return {'x': [min(xs), max(xs)], 'y': [min(ys), max(ys)], 'centre': [(min(xs) + max(xs)) / 2, (min(ys) + max(ys)) / 2]}

def render(grid, sc=1):
    im = Image.new('RGBA', (W, H), (0, 0, 0, 0))
    for y, r in enumerate(grid):
        for x, c in enumerate(r):
            if c != '.': im.putpixel((x, y), GUIDE[c] + (255,))
    return im.resize((W * sc, H * sc), Image.NEAREST)

def palette():
    src = open(os.path.join(ROOT, 'src/game/art/gen/0x72.ts')).read()
    blk = src[src.index('export const PALETTE_0X72'):]; blk = blk[:blk.index('}')]
    return {k: tuple(int(v[i:i + 2], 16) for i in (0, 2, 4)) + (255,) for k, v in re.findall(r'"(.)": "#([0-9a-f]{6})"', blk)}

def sprite(rows_, pal):
    im = Image.new('RGBA', (len(rows_[0]), len(rows_)), (0, 0, 0, 0))
    for y, r in enumerate(rows_):
        for x, c in enumerate(r):
            if c != '.': im.putpixel((x, y), pal[c])
    return im

def write_piskel(im, name, path):
    """One-frame, one-layer Piskel file (modelVersion 2) of `im`, for the user to edit."""
    buf = io.BytesIO(); im.save(buf, 'PNG')
    layer = {'name': 'blob', 'opacity': 1, 'frameCount': 1,
             'chunks': [{'layout': [[0]], 'base64PNG': 'data:image/png;base64,' + base64.b64encode(buf.getvalue()).decode()}]}
    doc = {'modelVersion': 2, 'piskel': {'name': name, 'description': 'Bag Rogue big-mob blob template draft (guide colours)',
                                         'fps': 4, 'height': im.height, 'width': im.width, 'hiddenFrames': [],
                                         'layers': [json.dumps(layer)]}}
    json.dump(doc, open(path, 'w'))

def main():
    grid = build(BULKY)
    body = [y for y, r in enumerate(grid) if r.strip('.')]
    feet = [x for x, c in enumerate(grid[-1]) if c not in '.a']
    tpl = {
        'name': 'big_bulky', 'kind': 'big mob (boss), bulky type', 'canvas': [W, H], 'scale': 2,
        'note': 'Part-code grid (manual 13 big-mob blob template). Draft for the user to adjust.',
        'parts': {'h': 'head', 't': 'torso', 'S': 'front shoulder', 's': 'back shoulder', 'F': 'front fist',
                  'f': 'back fist', 'L': 'front leg', 'l': 'back leg', 'a': 'ink'},
        'grid': grid,
        'rows': {'body': [body[0], body[-1]], 'head': extent(grid, 'h')['y'], 'shoulders': extent(grid, 'Ss')['y'],
                 'torso': extent(grid, 't')['y'], 'legs': extent(grid, 'Ll')['y']},
        'pivot_feet': [(min(feet) + max(feet)) / 2, H - 1],
        'anchors': {'front_fist': extent(grid, 'F')['centre'], 'back_fist': extent(grid, 'f')['centre']},
        'extents': {p: extent(grid, p) for p in 'htSsFfLl'},
    }
    json.dump(tpl, open(f'{OUT}/big_bulky.json', 'w'), indent=1, ensure_ascii=False)
    json.dump([''.join(LINT_CHARS.get(c, c) for c in r) for r in grid], open(f'{OUT}/big_bulky_lint.json', 'w'))
    lint = subprocess.run([sys.executable, os.path.join(ROOT, 'scripts/motion-kit/lint72.py'), f'{OUT}/big_bulky_lint.json',
                           '--canvas', f'{W}x{H}', '--skin', 'Y'], capture_output=True, text=True).stdout
    open(f'{OUT}/big_bulky_lint.txt', 'w').write(lint)

    # zoom: guide colours / silhouette / flipped, x10
    sc = 10; z = Image.new('RGBA', (W * sc * 3 + 40, H * sc), (232, 232, 232, 255))
    g = render(grid, sc); z.alpha_composite(g, (0, 0))
    sil = Image.new('RGBA', g.size, (0, 0, 0, 0)); sil.paste((34, 34, 34, 255), (0, 0), g)
    z.alpha_composite(sil, (W * sc + 20, 0)); z.alpha_composite(g.transpose(Image.FLIP_LEFT_RIGHT), (W * sc * 2 + 40, 0))
    top = (body[0] - 2) * sc   # crop the empty rows above, keep a margin under the feet
    out = Image.new('RGBA', (z.width, z.height - top + 2 * sc), (232, 232, 232, 255)); out.alpha_composite(z.crop((0, top, z.width, z.height)), (0, 0))
    out.save(f'{OUT}/big_bulky_zoom.png')
    write_piskel(render(grid), 'big_bulky', f'{OUT}/big_bulky.piskel')

    # game scale on the fortress floor: player knight x1, old ogre x2, blob x2 (all feet on one line), shown x3
    pal = palette()
    knight = json.load(open(os.path.join(ROOT, 'scripts/motion-kit/characters/knight.json')))['grid']
    old = os.path.join(OUT, '..', 'ogre_reskin', 'old_ogre_grids.json')
    ogre = json.load(open(old))['ogre_run_f0'] if os.path.exists(old) else None
    GW, GH = 190, 80; floor = 76
    im = Image.new('RGBA', (GW, GH), (84, 84, 84, 255))
    for y in range(0, GH, 8):
        for x in range((y // 8) % 2 * 8, GW, 16):
            for i in range(7):
                for j in range(7):
                    if x + i < GW and y + j < GH: im.putpixel((x + i, y + j), (95, 96, 97, 255))
    k = sprite([r for r in knight if r.strip('.')], pal); im.alpha_composite(k, (8, floor - k.height))
    if ogre:
        o = sprite(ogre, pal); o = o.resize((o.width * 2, o.height * 2), Image.NEAREST); im.alpha_composite(o, (30, floor - o.height))
    b = render(grid, 2); im.alpha_composite(b, (110, floor - b.height))
    im.resize((GW * 3, GH * 3), Image.NEAREST).save(f'{OUT}/big_bulky_game.png')
    print('\n'.join(grid)); print(json.dumps({k: tpl[k] for k in ('rows', 'pivot_feet', 'anchors')})); print(lint)

if __name__ == '__main__':
    main()
