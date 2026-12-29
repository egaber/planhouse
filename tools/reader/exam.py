"""Sheets with the answers beside them: python exam.py <folder> <count> [seed]"""
import json
import os
import struct
import sys
import cv2
import numpy as np
from plans import compose
from wear import wear

out, count = sys.argv[1], int(sys.argv[2])
r = np.random.default_rng(int(sys.argv[3]) if len(sys.argv) > 3 else 11)
os.makedirs(out, exist_ok=True)
for i in range(count):
    s = compose(r)
    im = wear(s.im, r)
    rooms = np.zeros((s.H, s.W), np.uint8)
    keys = {}
    for q in s.truth['rooms']:
        k = keys.setdefault(str(q['group']), len(keys) + 1)
        x, y, X, Y = (int(round(v * s.ppm)) for v in q['box'])
        rooms[y:Y, x:X] = k
    house = np.zeros((s.H, s.W), np.uint8)
    for run in s.truth['runs']:
        a, b, c, h = run['lo'], run['hi'], run['line'], run['t'] / 2
        x, y, X, Y = (a, c - h, b, c + h) if run['axis'] == 'h' else (c - h, a, c + h, b)
        house[int(y * s.ppm):int(Y * s.ppm) + 1, int(x * s.ppm):int(X * s.ppm) + 1] = 1
    # 1 wall, 2 window, 3 door, 4 plain gap; everything else that is solid is not part of the house.
    kind = np.where(house > 0, 1, 0).astype(np.uint8)
    kind[(s.mask['window'] > 0) & (house > 0)] = 2
    kind[(s.mask['door'] > 0) & (house > 0)] = 3
    for run in s.truth['runs']:
        for o in run['open']:
            if o['kind'] == 'gap':
                a, b, c, h = o['lo'], o['hi'], run['line'], run['t'] / 2
                x, y, X, Y = (a, c - h, b, c + h) if run['axis'] == 'h' else (c - h, a, c + h, b)
                kind[int(y * s.ppm):int(Y * s.ppm) + 1, int(x * s.ppm):int(X * s.ppm) + 1] = 4
    rooms[house > 0] = 0
    base = os.path.join(out, f'e{i:02d}')
    with open(base + '.raw', 'wb') as f:
        f.write(struct.pack('<ii', s.W, s.H) + cv2.cvtColor(im, cv2.COLOR_RGB2RGBA).tobytes())
    with open(base + '.key', 'wb') as f:
        f.write(kind.tobytes() + rooms.tobytes())
    opens = [dict(kind=o['kind'], w=o['hi'] - o['lo'], x=((o['lo'] + o['hi']) / 2 if run['axis'] == 'h' else run['line']) * s.ppm, y=(run['line'] if run['axis'] == 'h' else (o['lo'] + o['hi']) / 2) * s.ppm) for run, o in s.truth['doors']]
    json.dump(dict(ppm=s.ppm, rooms=[dict(id=keys[str(q['group'])], kind=q['kind']) for q in s.truth['rooms']], opens=opens, style=s.truth['kind'], wall=s.truth['wall'], sized=len(s.points['tick'])), open(base + '.json', 'w'))
    cv2.imwrite(base + '.png', im[..., ::-1])
