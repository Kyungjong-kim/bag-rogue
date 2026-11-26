"""Blob silhouette templates per body type (manual 12 §11, sheet 13 "Big-mob blob template").

A template is a grid of PART codes, not colours: one char per pixel, '.' empty, 'a' #222222 ink. Ink goes only on
the right and bottom sides of the outer silhouette, outside the colours (user 2026-11-26, "오른쪽·아래만 잉크",
"A 바깥만"); parts inside are told apart by colour now and by shading once painted.
The grid is the part mask; the json also stores the row map, the feet pivot and the fist anchors. Characters are
painted on top later; motions move the parts.

Parts: h head, t torso, S/s near/far shoulder, F/f near/far fist, L/l near/far leg. Near = screen-left (light),
far = screen-right (dark), as the knight (user 2026-11-26); the head leans right, the figure faces right in 3/4.

Sources: the user's own drawings (Piskel), read cell by cell as flat colours: B near (light blue), D far (dark
blue), h head, t torso, a ink. Each connected B/D piece is labelled shoulder / fist / leg by position.
Templates: big_bulky (edit 1 + answers), big_slim (edit 1; the drawn inner ink is replaced by the neighbouring part).

Usage: python3 blob_template.py <out_dir>   (per template: <name>.json, _zoom.png, _game.png, _lint.json,
_lint.txt and .piskel; needs Pillow)

The .piskel (1 frame, guide colours, no ink) is only for the user to edit in Piskel (sheet 13, 2026-11-26).
"""
import base64, io, json, os, re, subprocess, sys
from PIL import Image

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
OUT = sys.argv[1] if len(sys.argv) > 1 else os.path.join(ROOT, '.superpowers', 'previews', 'character-design', 'blob_templates')
os.makedirs(OUT, exist_ok=True)

# guide colours, as motion_kit stage 2: head grey, body red, near light blue, far dark blue
GUIDE = {'h': (214, 214, 214), 't': (200, 70, 60), 'S': (90, 170, 230), 'F': (90, 170, 230), 'L': (90, 170, 230),
         's': (40, 70, 140), 'f': (40, 70, 140), 'l': (40, 70, 140), 'a': (34, 34, 34)}
LINT_CHARS = {'h': 'Y', 't': 't', 'S': 'P', 'F': 'P', 'L': 'P', 's': 'p', 'f': 'p', 'l': 'p', 'a': 'a'}

W, H = 40, 36

# the user's bulky proportion (edit 1, 2026-11-26), 28 rows; the last row is the feet
USER_BULKY_1 = [
    '.............................',
    '.............................',
    '...............hhhh..........',
    '.............hhhhhhh.........',
    '............hhhhhhhhh........',
    '............hhhhhhhhh........',
    '......BBBBBBhhhhhhhhhDDD.....',
    '.....BBBBBBBhhhhhhhhhtDDDD...',
    '.....BBBBBBBhhhhhhhhhttDDD...',
    '.....BBBBBBBthhhhhhhhttDDD...',
    '.....BBBBBBtttthhhhhhttDDD...',
    '.....BBBBBtttttttttttttDD....',
    '.....BBBBttttttttttttttDD....',
    '......tttttttttttttttttD.....',
    '......ttttttttttttttttt......',
    '......ttttttttttttttttt......',
    '...BB..ttttttttttttttt..DD...',
    '..BBBB..tttttttttttttt..DDD..',
    '..BBBBB..tttttttttttt..DDDD..',
    '..BBBBB...tttttttttt..DDDDD..',
    '..BBBBB....tttttttt...DDDDD..',
    '..BBBBB....tttttttt...DDDDD..',
    '...BBB.....tttttttt....DDD...',
    '...........BBBBBBDD..........',
    '...........BBBBBDDD..........',
    '...........BBB..DDD..........',
    '...........BB...DDD..........',
    '...........BB...DD...........',
]

# the user's lean proportion (slim edit 1, 2026-11-26), 29 rows; 'a' = ink the user drew
USER_SLIM_1 = [
    '...........hhha........', '..........hhhhha.......', '.........hhhhhha.......', '.........hhhhhha.......',
    '.........hhhhhha.......', '..........hhhhha.......', '..........hhhhaa.......', '......BBBBBahhaDaa.....',
    '.....BBBBBataaaaDDa....', '.....BBBBBattttaDDa....', '.....BBBBaattttaDDa....', '.....BBBatttttttaDa....',
    '.....BBaatttttttaDa....', '........ttttttttaaa....', '....a...tttttttta......', '....Ba...tttttttaa.....',
    '....BBa..tttttttaDa....', '...BBBa...ttttttaDDa...', '...BBBa...ttttttaDDa...', '...BBBa...ttttttaDDa...',
    '...BBBa...ttttttaDDa...', '....BBa...ttttttaDa....', '....aaa...aaaaaaaa.....', '..........BBBaDDa......',
    '..........BBBaDDa......', '.........BBBaDDDa......', '.........BBa.DDa.......', '.........BBa.DDa.......',
    '.........BBa.DDa.......',
]

def drop_ink(src):
    """Remove drawn ink. An ink cell that sits between two coloured cells (looking past other ink, across or down)
    is inside the figure: it was the right/bottom edge of a part, so it takes that part (the one above it on a
    horizontal ink line, else the one on its left, else above). Any other ink cell becomes empty (the outer ink is
    added again later)."""
    g = [list(r) for r in src]; h, w = len(g), len(g[0])
    def first(x, y, dx, dy):
        while 0 <= x < w and 0 <= y < h and g[y][x] == 'a': x += dx; y += dy
        return g[y][x] if 0 <= x < w and 0 <= y < h else '.'
    out = [r[:] for r in g]
    for y in range(h):
        for x in range(w):
            if g[y][x] != 'a': continue
            L, R, U, D = first(x - 1, y, -1, 0), first(x + 1, y, 1, 0), first(x, y - 1, 0, -1), first(x, y + 1, 0, 1)
            across, down = L != '.' and R != '.', U != '.' and D != '.'
            if not (across or down): out[y][x] = '.'; continue
            line = (x and g[y][x - 1] == 'a') or (x < w - 1 and g[y][x + 1] == 'a')
            up = g[y - 1][x] if y else '.'; left = g[y][x - 1] if x else '.'
            out[y][x] = up if line and up not in '.a' else left if left not in '.a' else up if up not in '.a' else (L if across else U)
    return [''.join(r) for r in out]

def label(src):
    """B/D pieces -> shoulder / fist / leg (top piece = shoulder, piece on the last row = leg, the rest = fist)."""
    g = [list(r) for r in src]; h, w = len(g), len(g[0])
    for colour, codes in (('B', 'SFL'), ('D', 'sfl')):
        seen = set(); pieces = []
        for y in range(h):
            for x in range(w):
                if g[y][x] == colour and (x, y) not in seen:
                    stack, cells = [(x, y)], []
                    seen.add((x, y))
                    while stack:
                        cx, cy = stack.pop(); cells.append((cx, cy))
                        for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1)):
                            nx, ny = cx + dx, cy + dy
                            if 0 <= nx < w and 0 <= ny < h and g[ny][nx] == colour and (nx, ny) not in seen:
                                seen.add((nx, ny)); stack.append((nx, ny))
                    pieces.append(cells)
        assert len(pieces) == 3, f'{colour}: expected shoulder, fist and leg, found {len(pieces)} pieces'
        pieces.sort(key=lambda c: min(y for _, y in c))
        for cells, code in zip(pieces, codes):
            for x, y in cells: g[y][x] = code
    return [''.join(r) for r in g]

def apply_answers(src):
    """The user's answers on the inked edit 1 (sheet 13, 2026-11-26): fists 1 px outward ("틈 1px 더 벌리기"),
    the far leg's lower 3 rows a straight 2 px cylinder ("2px로 가늘게")."""
    g = [list(r) for r in src]; h, w = len(g), len(g[0])
    moved = [(x, y, c) for y in range(h) for x in range(w) for c in [g[y][x]] if c in 'Ff']
    for x, y, c in moved: g[y][x] = '.'
    for x, y, c in moved: g[y][x - 1 if c == 'F' else x + 1] = c
    far = [[x for x in range(w) if g[y][x] == 'l'] for y in range(h)]
    x0 = min(far[h - 1])
    for y in range(h - 3, h):
        for x in far[y]: g[y][x] = '.'
        g[y][x0] = g[y][x0 + 1] = 'l'
    return [''.join(r) for r in g]

def place(src):
    """Into W x H: feet on the last row, feet centred (±1 px) so a flip does not jump."""
    rows_ = [r for r in src]
    while rows_ and not rows_[0].strip('.'): rows_.pop(0)
    feet = [x for x, c in enumerate(rows_[-1]) if c != '.']
    dx = round((W - 1) / 2 - (min(feet) + max(feet)) / 2); dy = H - len(rows_)
    g = [['.'] * W for _ in range(H)]
    for y, r in enumerate(rows_):
        for x, c in enumerate(r):
            if c != '.': g[y + dy][x + dx] = c
    return g

def outer_ink(g):
    """#222222 on the right and bottom sides of the outer silhouette, outside the colours; none under the feet."""
    out = [list(r) for r in g]
    for y in range(H):
        for x in range(W):
            if g[y][x] == '.' and ((x and g[y][x - 1] != '.') or (y and g[y - 1][x] != '.')):
                out[y][x] = 'a'
    return [''.join(r) for r in out]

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
    doc = {'modelVersion': 2, 'piskel': {'name': name, 'description': 'Bag Rogue big-mob blob template (guide colours)',
                                         'fps': 4, 'height': im.height, 'width': im.width, 'hiddenFrames': [],
                                         'layers': [json.dumps(layer)]}}
    json.dump(doc, open(path, 'w'))

TEMPLATES = {
    'big_bulky': ('big mob (boss), bulky type', lambda: apply_answers(label(USER_BULKY_1))),
    'big_slim': ('big mob (boss), lean type', lambda: label(drop_ink(USER_SLIM_1))),
}

def flat_grid(name):
    """The template's part grid in W x H, without ink (motions move these parts, then ink is added)."""
    return [''.join(r) for r in place(TEMPLATES[name][1]())]

def lint_grid(grid, name, legs):
    json.dump([''.join(LINT_CHARS.get(c, c) for c in r) for r in grid], open(f'{OUT}/{name}_lint.json', 'w'))
    return subprocess.run([sys.executable, os.path.join(ROOT, 'scripts/motion-kit/lint72.py'), f'{OUT}/{name}_lint.json',
                           '--canvas', f'{W}x{H}', '--skin', 'Y', '--legs', str(legs), '--ink', 'rb'],
                          capture_output=True, text=True).stdout

def floor_image(GW, GH):
    """The fortress floor (0x72 #545454 with #5f6061 flagstones)."""
    im = Image.new('RGBA', (GW, GH), (84, 84, 84, 255))
    for y in range(0, GH, 8):
        for x in range((y // 8) % 2 * 8, GW, 16):
            for i in range(7):
                for j in range(7):
                    if x + i < GW and y + j < GH: im.putpixel((x + i, y + j), (95, 96, 97, 255))
    return im

def write_template(name):
    flat = flat_grid(name)
    grid = outer_ink(flat)
    body = [y for y, r in enumerate(grid) if r.strip('.')]
    feet = [x for x, c in enumerate(grid[-1]) if c not in '.a']
    legs = extent(grid, 'Ll')['y']
    tpl = {
        'name': name, 'kind': TEMPLATES[name][0], 'canvas': [W, H], 'scale': 2,
        'note': "Part-code grid from the user's Piskel drawing (manual 13 big-mob blob template). Ink: right and bottom sides of the outer silhouette.",
        'parts': {'h': 'head', 't': 'torso', 'S': 'near shoulder', 's': 'far shoulder', 'F': 'near fist',
                  'f': 'far fist', 'L': 'near leg', 'l': 'far leg', 'a': 'ink'},
        'grid': grid, 'flat': flat,
        'rows': {'body': [body[0], body[-1]], 'head': extent(grid, 'h')['y'], 'shoulders': extent(grid, 'Ss')['y'],
                 'torso': extent(grid, 't')['y'], 'legs': legs},
        'pivot_feet': [(min(feet) + max(feet)) / 2, H - 1],
        'anchors': {'near_fist': extent(grid, 'F')['centre'], 'far_fist': extent(grid, 'f')['centre']},
        'extents': {p: extent(grid, p) for p in 'htSsFfLl'},
    }
    json.dump(tpl, open(f'{OUT}/{name}.json', 'w'), indent=1, ensure_ascii=False)
    lint = lint_grid(grid, name, legs[1] - legs[0] + 1)
    open(f'{OUT}/{name}_lint.txt', 'w').write(lint)

    # zoom: flat parts / with ink / silhouette / flipped, x10
    sc = 10; z = Image.new('RGBA', (W * sc * 4 + 60, H * sc), (232, 232, 232, 255))
    g = render(grid, sc)
    z.alpha_composite(render(flat, sc), (0, 0)); z.alpha_composite(g, (W * sc + 20, 0))
    sil = Image.new('RGBA', g.size, (0, 0, 0, 0)); sil.paste((34, 34, 34, 255), (0, 0), g)
    z.alpha_composite(sil, (W * sc * 2 + 40, 0)); z.alpha_composite(g.transpose(Image.FLIP_LEFT_RIGHT), (W * sc * 3 + 60, 0))
    top = (body[0] - 2) * sc   # crop the empty rows above, keep a margin under the feet
    out = Image.new('RGBA', (z.width, z.height - top + 2 * sc), (232, 232, 232, 255)); out.alpha_composite(z.crop((0, top, z.width, z.height)), (0, 0))
    out.save(f'{OUT}/{name}_zoom.png')
    write_piskel(render(flat), name, f'{OUT}/{name}.piskel')

    # game scale on the fortress floor: player knight x1, old ogre x2, blob x2 (all feet on one line), shown x3
    pal = palette()
    knight = json.load(open(os.path.join(ROOT, 'scripts/motion-kit/characters/knight.json')))['grid']
    old = os.path.join(OUT, '..', 'ogre_reskin', 'old_ogre_grids.json')
    ogre = json.load(open(old))['ogre_run_f0'] if os.path.exists(old) else None
    floor = 76; im = floor_image(190, 80)
    k = sprite([r for r in knight if r.strip('.')], pal); im.alpha_composite(k, (8, floor - k.height))
    if ogre:
        o = sprite(ogre, pal); o = o.resize((o.width * 2, o.height * 2), Image.NEAREST); im.alpha_composite(o, (30, floor - o.height))
    b = render(grid, 2); im.alpha_composite(b, (110, floor - b.height))
    im.resize((im.width * 3, im.height * 3), Image.NEAREST).save(f'{OUT}/{name}_game.png')
    print(name); print('\n'.join(grid)); print(json.dumps({k: tpl[k] for k in ('rows', 'pivot_feet', 'anchors')})); print(lint)

def main():
    for name in TEMPLATES: write_template(name)

if __name__ == '__main__':
    main()
