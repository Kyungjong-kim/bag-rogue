"""Template motions for the big-mob blob templates (sheet 13 "Big-mob blob template", motion answers 2026-11-26).

- run 4, 150 ms: the 0x72 walker (12 §7.2). The rigid upper body (head, shoulders, torso) bobs 0/-1/0/+1 px; the
  head never moves sideways. The feet stay on the last row: f1 strides 1 px wider on each side, f2/f3 close in
  1 px on each side. Legs grow a row when the body rises and tuck under the torso when it sinks.
  Fists swing opposite to their leg, 1 px: on the stride the near fist goes up and the far fist down, on f3 the
  other way.
- idle 4, 200 ms: breathing sinks, never stretches up ("어깨 들썩임"). f0 rest; f1 torso, shoulders and fists sink
  1 (the head a frame late); f2 the head sinks too and the shoulders drop 1 more; f3 the shoulders come back to 1.

Parts move as rigid blobs; ink is added after compositing (right and bottom of the outer silhouette).
Usage: python3 blob_motion.py <out_dir> [template]   (default big_bulky; needs Pillow)
"""
import json, os, sys
from PIL import Image

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
OUT = sys.argv[1] if len(sys.argv) > 1 else None
NAME = sys.argv[2] if len(sys.argv) > 2 else 'big_bulky'
sys.argv = sys.argv[:2]
import blob_template as bt   # noqa: E402  slop-exempt: needs sys.path set and argv trimmed before import

W, H = bt.W, bt.H
ORDER = 'lLfstShF'   # back to front: far leg, near leg, far fist, far shoulder, torso, head, near shoulder, near fist

RUN = {'ms': 150, 'frames': [   # body dy, near-leg dx, far-leg dx, near-fist dy, far-fist dy (relative to the body)
    dict(body=0, L=0, l=0, F=0, f=0),
    dict(body=-1, L=-1, l=1, F=-1, f=1),
    dict(body=0, L=1, l=-1, F=0, f=0),
    dict(body=1, L=1, l=-1, F=1, f=-1),
]}
IDLE = {'ms': 200, 'frames': [   # dy per part group
    dict(head=0, torso=0, shoulders=0, fists=0),
    dict(head=0, torso=1, shoulders=1, fists=1),
    dict(head=1, torso=1, shoulders=2, fists=1),
    dict(head=1, torso=1, shoulders=1, fists=1),
]}

def parts(flat):
    return {p: [(x, y) for y, r in enumerate(flat) for x, c in enumerate(r) if c == p] for p in ORDER}

def compose(P, moves, leg_dx, torso_dy):
    """moves: part -> (dx, dy). Legs keep their feet on the last row; a raised torso stretches them by repeating each
    leg's top row, a lowered torso covers their top."""
    g = [['.'] * W for _ in range(H)]
    for p in ORDER:
        cells = P[p]
        if p in 'Ll':
            dx = leg_dx[p]; top = min(y for _, y in cells)
            extra = [(x, top - k) for k in range(1, -torso_dy + 1) for x, y in cells if y == top] if torso_dy < 0 else []
            for x, y in cells + extra: g[y][x + dx] = p
        else:
            dx, dy = moves[p]
            for x, y in cells: g[y + dy][x + dx] = p
    return [''.join(r) for r in g]

def run_frames(P):
    out = []
    for f in RUN['frames']:
        b = f['body']
        moves = {p: (0, b) for p in 'htSs'}
        moves['F'] = (0, b + f['F']); moves['f'] = (0, b + f['f'])
        out.append(compose(P, moves, {'L': f['L'], 'l': f['l']}, b))
    return out

def idle_frames(P):
    out = []
    for f in IDLE['frames']:
        moves = {'h': (0, f['head']), 't': (0, f['torso']), 'S': (0, f['shoulders']), 's': (0, f['shoulders']),
                 'F': (0, f['fists']), 'f': (0, f['fists'])}
        out.append(compose(P, moves, {'L': 0, 'l': 0}, f['torso']))
    return out

def mask(g): return {(x, y) for y, r in enumerate(g) for x, c in enumerate(r) if c != '.'}

def gates(frames, name):
    heads = [bt.extent(g, 'h') for g in frames]
    feet = [[x for x, c in enumerate(g[-1]) if c not in '.a'] for g in frames]
    diffs = [len(mask(frames[i]) ^ mask(frames[(i + 1) % len(frames)])) for i in range(len(frames))]
    return {
        'motion': name,
        'head_sideways_px': max(h['x'][0] for h in heads) - min(h['x'][0] for h in heads),
        'head_vertical_px': max(h['y'][0] for h in heads) - min(h['y'][0] for h in heads),
        'silhouette_diff_consecutive': diffs,
        'frames_with_feet_on_last_row': sum(bool(f) for f in feet),
        'feet_centre': [round((min(f) + max(f)) / 2, 1) for f in feet],
    }

def strip(frames, sc):
    im = Image.new('RGBA', (W * sc * len(frames) + 10 * (len(frames) - 1), H * sc), (232, 232, 232, 255))
    for i, g in enumerate(frames):
        im.alpha_composite(bt.render(g, sc), (i * (W * sc + 10), 0))
    return im

def gif(frames, ms, path, sc=6, bg=(232, 232, 232, 255)):
    imgs = []
    for g in frames:
        im = Image.new('RGBA', (W * sc, H * sc), bg); im.alpha_composite(bt.render(g, sc)); imgs.append(im.convert('P'))
    imgs[0].save(path, save_all=True, append_images=imgs[1:], duration=ms, loop=0, disposal=2)

def main():
    out = OUT or os.path.join(bt.ROOT, '.superpowers', 'previews', 'character-design', 'blob_templates')
    out = os.path.join(out, f'{NAME}_motion'); os.makedirs(out, exist_ok=True)
    P = parts(bt.flat_grid(NAME))
    motions = {'run': (run_frames(P), RUN['ms']), 'idle': (idle_frames(P), IDLE['ms'])}
    report = {'template': NAME, 'motions': {}}
    for m, (flat, ms) in motions.items():
        frames = [bt.outer_ink(f) for f in flat]
        report['motions'][m] = {'ms': ms, 'gates': gates(frames, m), 'lint': []}
        for i, g in enumerate(frames):
            legs = bt.extent(g, 'Ll')['y']
            lint = bt.lint_grid(g, f'{NAME}_{m}_f{i}', legs[1] - legs[0] + 1)
            report['motions'][m]['lint'].append([l for l in lint.splitlines() if l.startswith('FAIL')])
            bt.render(g).save(f'{out}/{m}_f{i}.png')
        strip(frames, 8).save(f'{out}/{m}_sheet.png')
        gif(frames, ms, f'{out}/{m}.gif')
        report['motions'][m]['grids'] = frames
    # all motions side by side, looping on a common clock (run 4 x 150 = 600 ms, idle 4 x 200 = 800 ms -> 2400 ms)
    run, idle = motions['run'][0], motions['idle'][0]
    sc, tick = 6, 50; both = []
    for t in range(0, 2400, tick):
        im = Image.new('RGBA', (W * sc * 2 + 20, H * sc), (232, 232, 232, 255))
        im.alpha_composite(bt.render(bt.outer_ink(run[(t // RUN['ms']) % 4]), sc), (0, 0))
        im.alpha_composite(bt.render(bt.outer_ink(idle[(t // IDLE['ms']) % 4]), sc), (W * sc + 20, 0))
        both.append(im.convert('P'))
    both[0].save(f'{out}/all_motions.gif', save_all=True, append_images=both[1:], duration=tick, loop=0, disposal=2)
    # game scale: on the fortress floor beside the player knight (x1), blob x2, run
    pal = bt.palette()
    knight = [r for r in json.load(open(os.path.join(bt.ROOT, 'scripts/motion-kit/characters/knight.json')))['grid'] if r.strip('.')]
    k = bt.sprite(knight, pal); games = []
    for g in [bt.outer_ink(f) for f in run]:
        im = bt.floor_image(120, 80); im.alpha_composite(k, (10, 76 - k.height))
        b = bt.render(g, 2); im.alpha_composite(b, (36, 76 - b.height))
        games.append(im.resize((im.width * 3, im.height * 3), Image.NEAREST).convert('P'))
    games[0].save(f'{out}/run_game.gif', save_all=True, append_images=games[1:], duration=RUN['ms'], loop=0)
    json.dump(report, open(f'{out}/motion_qa.json', 'w'), indent=1, ensure_ascii=False)
    for m, r in report['motions'].items(): print(m, json.dumps(r['gates']), r['lint'])

if __name__ == '__main__':
    main()
