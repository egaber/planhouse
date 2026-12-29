"""Show what the reader sees: python look.py <checkpoint> <out folder> <image>[@pixels per metre] ..."""
import os, sys
import numpy as np, cv2, torch
from model import Reader, FINE
from pen import MASKS, OBJECTS, POINTS

ck, out = sys.argv[1:3]
net = Reader().eval()
net.load_state_dict(torch.load(ck, map_location='cpu')['ema'])
torch.set_num_threads(6)
colour = dict(wall=(40, 40, 220), window=(230, 160, 0), door=(0, 170, 0), swing=(120, 220, 120), stairs=(200, 0, 200), inside=(0, 210, 255), number=(255, 90, 0), word=(0, 120, 255))
hues = [(0, 0, 0)] + [tuple(int(v) for v in cv2.cvtColor(np.uint8([[[int(i * 180 / 17), 210, 235]]]), cv2.COLOR_HSV2BGR)[0, 0]) for i in range(17)]


def run(im):
    h, w = im.shape[:2]
    pad = np.full(((h + 31) // 32 * 32, (w + 31) // 32 * 32, 3), 255, np.uint8)
    pad[:h, :w] = im
    x = torch.from_numpy(pad[..., ::-1].copy()).permute(2, 0, 1)[None].float() / 255
    with torch.no_grad():
        f, c, s = net(x)
    return f[0].numpy(), c[0].numpy(), s[0, 0].numpy(), pad


if __name__ == '__main__':
    os.makedirs(out, exist_ok=True)
    for a in sys.argv[3:]:
        name, _, ppm = a.partition('@')
        im = cv2.imdecode(np.fromfile(name, np.uint8), cv2.IMREAD_COLOR)
        ppm = float(ppm or 56)
        k = 56 / ppm
        im = cv2.resize(im, None, fx=k, fy=k, interpolation=cv2.INTER_AREA if k < 1 else cv2.INTER_CUBIC)
        f, c, s, pad = run(im)
        n, p = len(MASKS), len(POINTS)
        up = lambda q: cv2.resize(q, (pad.shape[1], pad.shape[0]), interpolation=cv2.INTER_LINEAR)
        sig = lambda q: 1 / (1 + np.exp(-q))
        view = cv2.cvtColor(cv2.cvtColor(pad, cv2.COLOR_BGR2GRAY), cv2.COLOR_GRAY2BGR).astype(np.float32) * .45 + 255 * .55
        for i, m in enumerate(MASKS):
            q = sig(f[i]) if i < FINE else sig(up(c[i]))
            a = .12 if m == 'inside' else .8
            view += (np.float32(colour[m]) - view) * (q > .5)[..., None] * a
        obj = up(c[n + p:].argmax(0).astype(np.float32)).round().astype(int)
        t = np.stack([np.where(obj == i, 1., 0) for i in range(len(OBJECTS))])
        view2 = pad.astype(np.float32) * .5 + 127
        for i in range(1, len(OBJECTS)):
            view2 += (np.float32(hues[i]) - view2) * (obj == i)[..., None] * .55
        view2 = view2.clip(0, 255).astype(np.uint8)
        for i in range(1, len(OBJECTS)):
            num, lab, st, ce = cv2.connectedComponentsWithStats((obj == i).astype(np.uint8))
            for j in range(1, num):
                if st[j, 4] > 60:
                    cv2.putText(view2, OBJECTS[i], (int(ce[j][0]) - 20, int(ce[j][1])), cv2.FONT_HERSHEY_SIMPLEX, .45, (0, 0, 0), 1, cv2.LINE_AA)
        view = view.clip(0, 255).astype(np.uint8)
        for i, col in enumerate([(0, 0, 255), (255, 0, 0)]):
            heat = sig(up(c[n + i]))
            top = (heat > .35) & (heat == cv2.dilate(heat, np.ones((9, 9))))
            for y, x in zip(*np.nonzero(top)):
                cv2.circle(view, (int(x), int(y)), 6, col, 2, cv2.LINE_AA)
        base = os.path.splitext(os.path.basename(name))[0]
        seen = sig(up(c[MASKS.index('inside')])) > .5
        sc = cv2.resize(s, (pad.shape[1], pad.shape[0]))
        print(base, im.shape, 'own scale guess', round(56 * 2 ** float(np.median(sc[seen])) / k, 1) if seen.any() else None)
        for tag, v in (('masks', view), ('objects', view2)):
            cv2.imencode('.png', v.clip(0, 255).astype(np.uint8))[1].tofile(os.path.join(out, f'{base}-{tag}.png'))


