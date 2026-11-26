"""Ogre round 3: the final frames and manifest for the developer (manual 12 §1: final-round<N>/<character>/).

Writes <out_dir>/ogre/: base, run 4, idle 4, the four attack animations (keys, in-betweens, smear frames, with their
own canvas and feet pivot each), the hammerSwing's swing-effect layer, the rock art, and manifest.json. Every PNG is
1x on a transparent background, 0x72 palette.

Usage: python3 ogre_r3_export.py <final-round dir>   (needs Pillow)
"""
import json, os, subprocess, sys

HERE = os.path.dirname(os.path.abspath(__file__))
FINAL = sys.argv[1]
OUT = os.path.join(FINAL, 'ogre')
sys.path.insert(0, os.path.dirname(HERE)); sys.path.insert(0, HERE); sys.argv = sys.argv[:1] + [OUT]
import blob_template as bt          # noqa: E402  slop-exempt: needs sys.path set and argv trimmed before import
import ogre_r3_motion as om         # noqa: E402  slop-exempt: same
import ogre_r3_paint as pp          # noqa: E402  slop-exempt: same

PHASE = {   # what each key is for, so the game can line the animation up with its telegraph / act / recover
    'rest': 'rest', 'quake_f0': 'anticipation', 'quake_f1': 'anticipation (hold: the quake warning)', 'quake_f2': 'impact (stomp)',
    'swing_up': 'anticipation (hold: the swing warning, swingUp)', 'swing': 'impact (swing)', 'swing_end': 'follow-through (swingEnd)',
    'lift_f0': 'anticipation (hoist)', 'lift_f1': 'anticipation (hold: rock overhead, the boulder warning)', 'lift_f2': 'release (the rock leaves here)',
    'slam_f0': 'anticipation (crouch while the slam mark tracks)', 'slam_f1': 'air (the slam is locked, the jump)', 'slam_f2': 'impact (slam)',
}

def save(grid, path, pal):
    bt.sprite(grid, pal).save(path)

def fx_frame(fx, meta):
    """The swing effect cells (base coords) as their own frame: canvas round them, pivot = the body's feet pivot."""
    xs = [x for x, _ in fx]; ys = [y for _, y in fx]
    x0, y0 = min(xs), min(ys); w, h = max(xs) - x0 + 1, max(ys) - y0 + 1
    g = [['.'] * w for _ in range(h)]
    for (x, y), c in fx.items(): g[y - y0][x - x0] = c
    return [''.join(r) for r in g], {'canvas': [w, h], 'pivot_feet': [26.5 - x0, 35 - y0]}

def main():
    os.makedirs(OUT, exist_ok=True); pal = bt.palette()
    commit = subprocess.run(['git', 'rev-parse', '--short', 'HEAD'], capture_output=True, text=True, cwd=bt.ROOT).stdout.strip()
    man = {
        'name': 'ogre (fortress boss), round 3',
        'source': 'scripts/motion-kit/characters/ogre_r3_*.py (base: ogre_r3_user1.json, the user\'s Piskel edit)',
        'generated_from_commit': commit, 'palette': '0x72 only',
        'enemy_art': 'ENEMY_ART ogre: scale 2, radius 20 (unchanged)',
        'anchor': ('Every frame has its own canvas and feet pivot (pixel-centre coords; feet are the last row). To keep the '
                   'ogre where the old 40x36 art stood (origin 0.5, 0.5: feet edge 18 px below the origin), use '
                   'originalOrigin-style origins: origin = ((pivot_x + 0.5) / w, (pivot_y + 1 - 18) / h).'),
        'death': 'no frames: the 0x72 death look (DEATH_POP), as every character',
        'motions': {}, 'fx': {}, 'rock': {},
    }
    base = om.BASE; save(base, f'{OUT}/base.png', pal)
    man['base'] = {'file': 'base.png', 'canvas': [len(base[0]), len(base)], 'pivot_feet': [26.5, 35]}
    P = om.label(); fr, calc = om.frames(P)
    for m, ms in (('run', om.RUN['ms']), ('idle', om.IDLE['ms'])):
        files = []
        for i, g in enumerate(fr[m]):
            save(g, f'{OUT}/{m}_f{i}.png', pal); files.append(f'{m}_f{i}.png')
        man['motions'][m] = {'frames': files, 'ms_per_frame': ms, 'loop': True, 'canvas': [len(base[0]), len(base)], 'pivot_feet': [26.5, 35]}
    for attack in pp.orig.GROUPS:
        frames = []; fxs = []
        for i, (kind, k, ms) in enumerate(pp.frames_of(attack)):
            grid, meta = pp.paint_key(k); f = f'{attack}_{i:02d}.png'; save(grid, f'{OUT}/{f}', pal)
            frames.append({'file': f, 'ms': ms, 'kind': kind if kind in ('tween', 'smear') else 'key', 'key': kind if kind not in ('tween', 'smear') else None,
                           'phase': PHASE.get(kind), **meta})
            if k.get('fx'):
                g2, m2 = fx_frame(k['fx'], meta); f2 = f'{attack}_fx_{i:02d}.png'; save(g2, f'{OUT}/{f2}', pal)
                fxs.append({'file': f2, 'with_frame': f, 'draw': 'behind the body', **m2})
        man['motions'][attack] = {'frames': frames, 'loop': False,
                                  'note': 'keys held for their ms (anticipation long, impact = hit-stop), in-betweens 70 ms, smear 50 ms'}
        if fxs: man['fx'][f'{attack}_trail'] = {'frames': fxs, 'note': 'swing effect: crescent trail, white -> ice blue -> grey'}
    rock = json.load(open(os.path.join(os.path.dirname(FINAL.rstrip('/')), 'ogre_r3', 'rock', 'rock.json')))
    for k, g in rock.items():
        save(g, f'{OUT}/{k}.png', pal); man['rock'][k] = {'file': f'{k}.png', 'canvas': [len(g[0]), len(g)]}
    man['rock']['note'] = 'same keys and canvases as fortressFx.ts; embedded / crumble pivot stays (19, 26); scale 2'
    lift = pp.orig.KEYS['lift_f1']['rock']; rel = pp.orig.KEYS['lift_f2']['rock']
    man['rock']['held'] = {'lift_f1_rock_centre_from_feet': [lift[0] - 26.5, lift[1] - 35],
                           'lift_f2_release_from_feet': [rel[0] - 26.5, rel[1] - 35], 'unit': 'sprite px (x2 in the world)'}
    man['lint'] = {'waived_by_pose': 'a lifted foot (quake keys 0/1, swing_up, swing_end), the wide stride (swing), the air key (slam_f1): '
                                     'feet checks only (sheet 13)', 'sheet': 'docs/manual/13-character-sheets.md, Ogre round 3'}
    man['not_use'] = {
        'ogre_reskin/ (all)': '사용 X — 1·2차 시안(재색칠, 정면, 묻지 않고 그린 것, r2)',
        'ogre_r3/poses/': '사용 X — 파트를 통째로 옮긴 1차 공격 키(관절 리그 이전)',
        'ogre_r3/rig_blobs/': '사용 X — 동작 확인용 블롭 단계',
        'ogre_r3/painted/': '미리보기 — 최종 프레임은 이 폴더(final-round2/ogre)',
        'ogre_r3/*.piskel, ogre_r3_zoom.png, ogre_r3_game.png': '사용 X — 사용자 수정 전 초안',
    }
    man['game_wiring_needed'] = ('The attacks are short animations now (user: "짧은 애니로"), not one held pose: play them on the '
                                 'boss pose instead of ENEMY_POSE_FRAMES, holding the frame marked "hold" through the warning; '
                                 'the rock is drawn by the attack until lift_f2, then the thrown-rock art takes over.')
    json.dump(man, open(f'{OUT}/manifest.json', 'w'), indent=1, ensure_ascii=False)
    print('ok', len(os.listdir(OUT)), 'files')

if __name__ == '__main__':
    main()
