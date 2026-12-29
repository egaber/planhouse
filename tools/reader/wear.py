"""Age a clean drawing into a scan, a photo of a print or a screenshot, and cut training tiles from it."""
import math
import cv2
import numpy as np
from pen import MASKS, POINTS

TILE = 512


def turn(s, r):
    """Whole-sheet rotation. Scans lean a little; some houses stand at an angle on the page."""
    q = r.random()
    if q < .45:
        return
    a = r.normal(0, .5) if q < .93 else r.uniform(-45, 45)
    h, w = s.H, s.W
    c, n = abs(math.cos(math.radians(a))), abs(math.sin(math.radians(a)))
    W, H = int(w * c + h * n), int(h * c + w * n)
    if abs(a) < 3:
        W, H = w, h
    M = cv2.getRotationMatrix2D((w / 2, h / 2), a, 1)
    M[0, 2] += W / 2 - w / 2
    M[1, 2] += H / 2 - h / 2
    edge = tuple(int(v) for v in np.median(s.im[:4].reshape(-1, 3), 0))
    s.im = cv2.warpAffine(s.im, M, (W, H), flags=cv2.INTER_LINEAR, borderValue=edge)
    for k in MASKS:
        s.mask[k] = cv2.warpAffine(s.mask[k], M, (W, H), flags=cv2.INTER_NEAREST)
    s.obj = cv2.warpAffine(s.obj, M, (W, H), flags=cv2.INTER_NEAREST)
    f = lambda x, y: (M[0, 0] * x + M[0, 1] * y + M[0, 2], M[1, 0] * x + M[1, 1] * y + M[1, 2])
    for k in POINTS:
        s.points[k] = [f(*p) for p in s.points[k]]
    for t in s.texts:
        t['x'], t['y'] = f(t['x'], t['y'])
        t['deg'] += a
    s.W, s.H = W, H


def bend(s, r):
    """A sheet photographed from the side, or drawn by hand: straight lines are no longer quite straight."""
    if r.random() > .16:
        return
    h, w = s.H, s.W
    y, x = np.mgrid[0:h, 0:w].astype(np.float32)
    dx, dy = np.zeros((h, w), np.float32), np.zeros((h, w), np.float32)
    if r.random() < .6:
        k = r.uniform(-.05, .05, 2)
        z = 1 + k[0] * (x / w - .5) + k[1] * (y / h - .5)
        dx += (x - w / 2) * (1 / z - 1)
        dy += (y - h / 2) * (1 / z - 1)
    if r.random() < .7:
        cell, a = int(r.uniform(60, 500)), r.uniform(.3, 2.2) * s.ppm / 56
        dx += noise(r, h, w, cell) * a
        dy += noise(r, h, w, cell) * a
    edge = tuple(int(v) for v in np.median(s.im[:4].reshape(-1, 3), 0))
    f = lambda q, how, v: cv2.remap(q, x + dx, y + dy, how, borderMode=cv2.BORDER_CONSTANT, borderValue=v)
    s.im = f(s.im, cv2.INTER_LINEAR, edge)
    for k in MASKS:
        s.mask[k] = f(s.mask[k], cv2.INTER_NEAREST, 0)
    s.obj = f(s.obj, cv2.INTER_NEAREST, 0)

    def back(px, py):
        i, j = min(h - 1, max(0, int(py))), min(w - 1, max(0, int(px)))
        return px - float(dx[i, j]), py - float(dy[i, j])
    for k in POINTS:
        s.points[k] = [back(*q) for q in s.points[k]]
    for t in s.texts:
        t['x'], t['y'] = back(t['x'], t['y'])


def noise(r, h, w, cells):
    g = r.normal(0, 1, (max(2, h // cells + 2), max(2, w // cells + 2))).astype(np.float32)
    return cv2.resize(g, (w, h), interpolation=cv2.INTER_CUBIC)


def wear(im, r):
    """uint8 RGB in, uint8 RGB out, same size."""
    h, w = im.shape[:2]
    if r.random() < .5:
        im = cv2.cvtColor(cv2.cvtColor(im, cv2.COLOR_RGB2GRAY), cv2.COLOR_GRAY2RGB)
    # A trip through another resolution.
    q = r.random()
    if q < .5:
        f = r.uniform(.45, 1.0) if q < .35 else r.uniform(1.0, 1.8)
        a = [cv2.INTER_AREA, cv2.INTER_LINEAR, cv2.INTER_CUBIC, cv2.INTER_NEAREST][r.choice(4, p=[.4, .3, .22, .08])]
        b = [cv2.INTER_LINEAR, cv2.INTER_CUBIC, cv2.INTER_NEAREST][r.choice(3, p=[.5, .4, .1])]
        im = cv2.resize(cv2.resize(im, None, fx=f, fy=f, interpolation=a), (w, h), interpolation=b)
    if r.random() < .3:
        im = cv2.GaussianBlur(im, (0, 0), r.uniform(.4, 1.3))
    x = im.astype(np.float32) / 255
    if r.random() < .4:
        # Faded or heavy ink.
        x = x ** r.uniform(.45, 2.0)
    if r.random() < .45:
        lo, hi = r.uniform(0, .38), r.uniform(.78, 1)
        x = lo + x * (hi - lo)
    if r.random() < .22:
        x = x + noise(r, h, w, int(r.uniform(80, 400)))[..., None] * r.uniform(.01, .07)
    if r.random() < .14:
        # Strokes that broke up in the copier.
        m = noise(r, h, w, int(r.uniform(3, 9)))[..., None]
        x = np.where(m > r.uniform(1.1, 1.9), np.minimum(1, x + r.uniform(.2, .8)), x)
    if r.random() < .5:
        x = x + r.normal(0, r.uniform(.004, .06), (h, w, 1 if r.random() < .7 else 3)).astype(np.float32)
    if r.random() < .06:
        t = r.uniform(.45, .8)
        x = (x.mean(2, keepdims=True) > t).astype(np.float32).repeat(3, 2)
    if r.random() < .1:
        x = x * np.array([r.uniform(.85, 1) for _ in range(3)], np.float32)
    if r.random() < .04:
        x = 1 - x
    out = (np.clip(x, 0, 1) * 255).astype(np.uint8)
    if r.random() < .5:
        ok, buf = cv2.imencode('.jpg', out[..., ::-1], [cv2.IMWRITE_JPEG_QUALITY, int(r.uniform(18, 92))])
        out = cv2.imdecode(buf, cv2.IMREAD_COLOR)[..., ::-1]
    return np.ascontiguousarray(out)


def spots(points, x0, y0, n, sigma):
    """Soft dots at labelled points."""
    out = np.zeros((n, n), np.float32)
    R = int(sigma * 3) + 1
    for x, y in points:
        x, y = x - x0, y - y0
        if x < -R or y < -R or x > n + R or y > n + R:
            continue
        a, b, c, d = max(0, int(x) - R), min(n, int(x) + R + 2), max(0, int(y) - R), min(n, int(y) + R + 2)
        if b <= a or d <= c:
            continue
        u, v = np.arange(a, b), np.arange(c, d)[:, None]
        out[c:d, a:b] = np.maximum(out[c:d, a:b], np.exp(-((u + .5 - x) ** 2 + (v + .5 - y) ** 2) / (2 * sigma * sigma)))
    return out


def tiles(s, r, count):
    """Crops of the worn sheet with half-resolution labels."""
    pad = max(0, TILE - s.H), max(0, TILE - s.W)
    if any(pad):
        a, b = pad[0] // 2, pad[1] // 2
        edge = tuple(int(v) for v in np.median(s.im[:4].reshape(-1, 3), 0))
        box = (a, pad[0] - a, b, pad[1] - b)
        s.im = cv2.copyMakeBorder(s.im, *box, cv2.BORDER_CONSTANT, value=edge)
        for k in MASKS:
            s.mask[k] = cv2.copyMakeBorder(s.mask[k], *box, cv2.BORDER_CONSTANT, value=0)
        s.obj = cv2.copyMakeBorder(s.obj, *box, cv2.BORDER_CONSTANT, value=0)
        for k in POINTS:
            s.points[k] = [(x + b, y + a) for x, y in s.points[k]]
        s.H, s.W = s.im.shape[:2]
    im = wear(s.im, r)
    out = []
    flip_ok = True
    for _ in range(count):
        y0, x0 = int(r.integers(0, s.H - TILE + 1)), int(r.integers(0, s.W - TILE + 1))
        cut = (slice(y0, y0 + TILE), slice(x0, x0 + TILE))
        masks = np.stack([s.mask[k][cut] for k in MASKS])
        dots = np.stack([spots(s.points[k], x0, y0, TILE, 2.6 * max(.7, s.ppm / 56)) for k in POINTS])
        out.append((im[cut], masks, s.obj[cut], dots, math.log2(s.ppm / 56)))
    return out
