"""Ogre round 3 motions: run 4 + idle 4 on the approved base (sheet 13, "Ogre round 3").

The bulky template's motion is the starting point; the ogre's numbers are worked out from its own body (user
2026-11-26: "블랍템플릿은 기본인거고, 그걸 그대로 적용하려하지마. 어느정도는 계산이 필요해"):

- Legs: 3 px each, 5 rows, with the tabard tail (2 px) hanging between them and drawn in front. Contact A strides
  2 px at the foot (near back, far forward: nothing in the way). Contact B strides 1 px (near forward, far back):
  both legs move toward the tail, and 1 px keeps at least 2 px of each leg in sight. The feet centre stays within
  1 px of the canvas centre in every frame.
- Hammer and fists: one rigid piece (both fists hold the handle). It moves with the upper body only (user:
  "몸과 같이만"): the run's bob, and the torso's forward lean at the grip rows, so the handle never bends.
  Its head is 1 row off the ground at rest; the run only lifts it, the idle sink sets it on the ground.
- Upper body: the template run v2 (bob 0/-1/0/-1, 1 px lean, 150 ms) and idle (sink 1, head a frame late,
  shoulders drop 1 more, 200 ms).

Usage: python3 ogre_r3_motion.py <out_dir>   (needs Pillow)
"""
import json, math, os, subprocess, sys
from PIL import Image

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = sys.argv[1]
sys.path.insert(0, os.path.dirname(HERE)); sys.argv = sys.argv[:1] + [OUT]
import blob_template as bt   # noqa: E402  slop-exempt: needs sys.path set and argv trimmed before import
import blob_motion as bm     # noqa: E402  slop-exempt: same

BASE = json.load(open(os.path.join(HERE, 'ogre_r3_user1.json')))
H, W = len(BASE), len(BASE[0])
bm.W = W; bm.H = H   # the motion helpers work on this canvas

RUN = {'ms': 150, 'lean': 1, 'frames': [   # body dy, near/far leg dx at the foot
    dict(body=0, L=-2, l=2),    # contact A
    dict(body=-1, L=0, l=0),    # passing, in the air
    dict(body=0, L=1, l=-1),    # contact B: 1 px, the tail sits between the legs
    dict(body=-1, L=0, l=0),
]}
IDLE = bm.IDLE
DEFAULT = {'h': 'Y', 'S': 'P', 's': '#', 't': 'w', 'F': '#', 'L': '7', 'l': 'w', 'f': '#'}

def label():
    """Part code per cell of the painted base: legs, the tail (torso), head, shoulders, torso, and the hammer with
    both fists (F, one rigid piece)."""
    def code(x, y, c):
        if y >= 31 and 22 <= x <= 24: return 'L'
        if y >= 31 and 29 <= x <= 31: return 'l'
        if 26 <= x <= 27 and 30 <= y <= 33: return 't'        # the tabard tail between the legs
        if c in 'YZc': return 'h' if y <= 18 else 'F'          # head (ear, teeth) / the fists
        if c in 'PS#':
            if 17 <= x <= 23 and 14 <= y <= 20: return 'S'
            if 33 <= x <= 37 and 13 <= y <= 19: return 's'
            return 'F'                                        # hammer head, handle, end cap
        return 't'                                            # tabard and its trim
    codes = [''.join('.' if c == '.' else 'a' if c == 'a' else code(x, y, c) for x, c in enumerate(r))
             for y, r in enumerate(BASE)]
    own = bt.ink_owner(codes)
    P = {p: [] for p in bm.ORDER}
    for y, r in enumerate(BASE):
        for x, c in enumerate(r):
            if c == '.': continue
            p = own.get((x, y)) if c == 'a' else codes[y][x]
            if p: P[p].append((x, y, c))
    return P

def finish(codes, paint):
    """Part codes back to paint: each placed cell keeps its source colour; a gap filled or a leg row added takes
    its part's base colour, and added ink stays ink."""
    def cell(x, y, k):
        if k in '.a': return k
        c = paint.get((x, y))
        return c if c and c != 'a' else DEFAULT[k]
    return [''.join(cell(x, y, k) for x, k in enumerate(r)) for y, r in enumerate(codes)]

def frames(P):
    top0, mid = bm.lean_break(P)
    grip = [y for x, y, c in P['F'] if c in 'YZ']
    gy = sum(grip) / len(grip)
    hlean = lambda lean: math.ceil(lean * (mid - gy) / (mid - top0)) if gy < mid else 0
    out = {'run': [], 'idle': []}
    for f in RUN['frames']:
        b = f['body']; paint = {}
        moves = {p: (0, b) for p in 'htSs'}; moves['F'] = (hlean(RUN['lean']), b); moves['f'] = (0, b)
        out['run'].append(finish(bm.compose(P, moves, {'L': f['L'], 'l': f['l']}, b, RUN['lean'], False, paint), paint))
    for f in IDLE['frames']:
        paint = {}
        moves = {'h': (0, f['head']), 't': (0, f['torso']), 'S': (0, f['shoulders']), 's': (0, f['shoulders']),
                 'F': (0, f['fists']), 'f': (0, f['fists'])}
        out['idle'].append(finish(bm.compose(P, moves, {'L': 0, 'l': 0}, f['torso'], 0, False, paint), paint))
    return out, {'lean_break_row': mid, 'grip_row': round(gy, 1), 'hammer_lean_px': hlean(RUN['lean'])}

def lint(g, tag):
    path = f'{OUT}/{tag}.json'; json.dump(g, open(path, 'w'))
    return subprocess.run([sys.executable, os.path.join(bt.ROOT, 'scripts/motion-kit/lint72.py'), path, '--canvas', f'{W}x{H}',
                           '--accents', '3', '--skin', 'YZl', '--legs', '6', '--ink', 'rb', '--skip', 'eyes,toe'],
                          capture_output=True, text=True).stdout

def rb_bare(g):
    return [(x, y, g[y][x]) for y in range(H) for x in range(W) if g[y][x] not in '.a' and any(
        0 <= x + dx < W and 0 <= y + dy < H and g[y + dy][x + dx] == '.' and not (dy and x and g[y][x - 1] == '.')
        for dx, dy in ((1, 0), (0, 1)))]

def main():
    os.makedirs(OUT, exist_ok=True)
    P = label(); fr, calc = frames(P)
    pal = bt.palette(); report = {'calc': calc, 'motions': {}}
    for m, ms in (('run', RUN['ms']), ('idle', IDLE['ms'])):
        gs = fr[m]; imgs = []
        feet = [[x for x, c in enumerate(g[-1]) if c not in '.a'] for g in gs]
        heads = [[(x, y) for y, r in enumerate(g) for x, c in enumerate(r) if c in 'YZc' and y <= 19] for g in gs]
        report['motions'][m] = {
            'ms': ms,
            'feet_centre': [(min(f) + max(f)) / 2 for f in feet],
            'head_top_row': [min(y for _, y in h) for h in heads],
            'hammer_bottom_row': [max(y for y, r in enumerate(g) for x, c in enumerate(r[:16]) if c not in '.a') for g in gs],
            'silhouette_diff': [len(bm.mask(gs[i]) ^ bm.mask(gs[(i + 1) % 4])) for i in range(4)],
            'lint_fail': [[l for l in lint(g, f'{m}_f{i}').splitlines() if l.startswith('FAIL')] for i, g in enumerate(gs)],
            'rb_bare': [rb_bare(g) for g in gs],
            'grids': gs,
        }
        for i, g in enumerate(gs):
            sp = bt.sprite(g, pal); sp.save(f'{OUT}/{m}_f{i}.png')
            im = Image.new('RGBA', (W * 6, H * 6), (232, 232, 232, 255)); im.alpha_composite(sp.resize((W * 6, H * 6), Image.NEAREST))
            imgs.append(im)
        sheet = Image.new('RGBA', (W * 6 * 4 + 30, H * 6), (232, 232, 232, 255))
        for i, im in enumerate(imgs): sheet.alpha_composite(im, (i * (W * 6 + 10), 0))
        sheet.save(f'{OUT}/{m}_sheet.png')
        q = [im.convert('P') for im in imgs]; q[0].save(f'{OUT}/{m}.gif', save_all=True, append_images=q[1:], duration=ms, loop=0)
    games = []   # game scale on the fortress floor beside the player knight
    knight = [r for r in json.load(open(os.path.join(HERE, 'knight.json')))['grid'] if r.strip('.')]
    k = bt.sprite(knight, pal)
    for g in fr['run']:
        im = bt.floor_image(150, 80); im.alpha_composite(k, (8, 76 - k.height))
        b = bt.sprite(g, pal).resize((W * 2, H * 2), Image.NEAREST); im.alpha_composite(b, (36, 76 - b.height))
        games.append(im.resize((450, 240), Image.NEAREST).convert('P'))
    games[0].save(f'{OUT}/run_game.gif', save_all=True, append_images=games[1:], duration=RUN['ms'], loop=0)
    json.dump(report, open(f'{OUT}/motion_qa.json', 'w'), indent=1)
    print(json.dumps(calc))
    for m, r in report['motions'].items():
        print(m, {k: v for k, v in r.items() if k not in ('grids',)})

if __name__ == '__main__':
    main()
