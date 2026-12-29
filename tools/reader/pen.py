"""Drawing and labelling in metres. Every stroke goes to the picture; masks go to the labels."""
import math
import os
import cv2
import numpy as np
from PIL import Image, ImageDraw, ImageFont

OBJECTS = ['none', 'toilet', 'basin', 'bath', 'shower', 'counter', 'sink', 'hob', 'fridge', 'washer', 'bed', 'closet',
           'sofa', 'table', 'desk', 'lift', 'car', 'pool']
OBJ = {name: i for i, name in enumerate(OBJECTS)}
MASKS = ['wall', 'window', 'door', 'swing', 'stairs', 'inside', 'number', 'word']
POINTS = ['hinge', 'tick']

SHIFT = 4
ONE = 1 << SHIFT

FONT_DIR = os.environ.get('PLAN_FONTS', r'C:\Windows\Fonts')
LATIN = ['arial', 'arialn', 'calibri', 'calibril', 'segoeui', 'segoeuil', 'tahoma', 'verdana', 'times', 'cour', 'consola',
         'framd', 'gothic', 'trebuc', 'georgia', 'cambria', 'bahnschrift', 'simplex', 'romans', 'isocpeur', 'micross', 'l_10646',
         'arialbd', 'calibrib', 'segoeuib', 'tahomabd', 'verdanab', 'lucon', 'BRITANIC', 'CENTURY', 'GILSANUB', 'GIL_____', 'swissl',
         'comic', 'segoepr', 'ITCKRIST', 'BRADHITC', 'candara', 'corbel', 'constan', 'ebrima', 'sylfaen', 'msyi', 'taile', 'palab', 'pala']
HEBREW = ['ahronbd', 'arial', 'arialbd', 'calibri', 'calibrib', 'calibril', 'cour', 'david', 'davidbd', 'frank', 'gisha', 'gishabd',
          'lvnm', 'lvnmbd', 'l_10646', 'micross', 'mriam', 'mriamc', 'nrkis', 'rod', 'segoeui', 'segoeuib', 'segoeuil', 'tahoma',
          'tahomabd', 'times', 'timesbd']


def _fonts(names):
    out = []
    for n in names:
        for ext in ('ttf', 'TTF', 'ttc'):
            p = os.path.join(FONT_DIR, f'{n}.{ext}')
            if os.path.exists(p):
                out.append(p)
                break
    return out


FONTS = {'latin': _fonts(LATIN), 'hebrew': _fonts(HEBREW)}
_cache = {}


def font(path, px):
    key = (path, px)
    f = _cache.get(key)
    if f is None:
        if len(_cache) > 500:
            _cache.clear()
        f = _cache[key] = ImageFont.truetype(path, px)
    return f


def text_mask(text, path, px, spacing=0.0):
    """Coverage of one line of text, cropped to its ink."""
    f = font(path, px)
    if spacing:
        w = int(sum(f.getlength(c) * (1 + spacing) for c in text)) + px
        im = Image.new('L', (max(1, w), px * 2), 0)
        d = ImageDraw.Draw(im)
        x = px * .3
        for c in text:
            d.text((x, px * .35), c, fill=255, font=f)
            x += f.getlength(c) * (1 + spacing)
    else:
        w = int(f.getlength(text)) + px
        im = Image.new('L', (max(1, w), px * 2), 0)
        ImageDraw.Draw(im).text((px * .3, px * .35), text, fill=255, font=f)
    box = im.getbbox()
    if not box:
        return None
    return np.asarray(im.crop(box))


class Sheet:
    """A picture and its labels, `ppm` pixels to the metre. y points down, as on the page."""

    def __init__(self, w, h, ppm, paper=(255, 255, 255)):
        self.ppm = ppm
        self.W, self.H = int(round(w * ppm)), int(round(h * ppm))
        self.w, self.h = w, h
        self.im = np.empty((self.H, self.W, 3), np.uint8)
        self.im[:] = paper
        self.mask = {k: np.zeros((self.H, self.W), np.uint8) for k in MASKS}
        self.obj = np.zeros((self.H, self.W), np.uint8)
        self.points = {k: [] for k in POINTS}
        self.texts = []
        self.at = (0.0, 0.0, 0.0, 1.0)

    # -- frames ---------------------------------------------------------------
    def frame(self, x, y, deg=0.0, flip=1.0):
        """Local axes for a symbol: u across, v away from its wall."""
        self.at = (x, y, math.radians(deg), flip)
        return self

    def home(self):
        self.at = (0.0, 0.0, 0.0, 1.0)

    def pt(self, u, v):
        x, y, a, f = self.at
        u *= f
        c, s = math.cos(a), math.sin(a)
        return x + c * u - s * v, y + s * u + c * v

    def px(self, pts):
        q = np.array([self.pt(u, v) for u, v in pts], np.float64) * self.ppm
        return np.round(q * ONE).astype(np.int32)

    # -- ink --------------------------------------------------------------------
    def lw(self, w):
        return max(1, int(round(w)))

    def line(self, a, b, color=(0, 0, 0), w=1):
        p, q = self.px([a, b])
        cv2.line(self.im, tuple(map(int, p)), tuple(map(int, q)), color, self.lw(w), cv2.LINE_AA, SHIFT)

    def path(self, pts, color=(0, 0, 0), w=1, closed=False):
        cv2.polylines(self.im, [self.px(pts).reshape(-1, 1, 2)], closed, color, self.lw(w), cv2.LINE_AA, SHIFT)

    def dashed(self, a, b, color=(0, 0, 0), w=1, on=.15, off=.1, dot=False):
        L = math.hypot(b[0] - a[0], b[1] - a[1])
        if L < 1e-6:
            return
        ux, uy = (b[0] - a[0]) / L, (b[1] - a[1]) / L
        t = 0.0
        k = 0
        while t < L:
            e = min(L, t + (on if not dot or k % 2 == 0 else on * .12))
            self.line((a[0] + ux * t, a[1] + uy * t), (a[0] + ux * e, a[1] + uy * e), color, w)
            t = e + off
            k += 1

    def fill(self, pts, color):
        cv2.fillPoly(self.im, [self.px(pts).reshape(-1, 1, 2)], color, cv2.LINE_AA, SHIFT)

    def poly(self, pts, color=(0, 0, 0), w=1, fill=None):
        if fill is not None:
            self.fill(pts, fill)
        if w:
            self.path(pts, color, w, True)

    def box(self, u0, v0, u1, v1, color=(0, 0, 0), w=1, fill=None, r=0.0):
        self.poly(rounded(u0, v0, u1, v1, r) if r else [(u0, v0), (u1, v0), (u1, v1), (u0, v1)], color, w, fill)

    def oval(self, u, v, ru, rv, color=(0, 0, 0), w=1, fill=None, a0=0.0, a1=360.0, power=1.0):
        n = max(10, int((a1 - a0) / 9))
        pts = []
        for i in range(n + (a1 - a0 < 360)):
            t = math.radians(a0 + (a1 - a0) * i / n)
            c, s = math.cos(t), math.sin(t)
            pts.append((u + ru * math.copysign(abs(c) ** power, c), v + rv * math.copysign(abs(s) ** power, s)))
        if fill is not None:
            self.fill(pts, fill)
        if w:
            self.path(pts, color, w, a1 - a0 >= 360)

    # -- labels -------------------------------------------------------------------
    def mark(self, name, pts, value=1):
        cv2.fillPoly(self.mask[name], [self.px(pts).reshape(-1, 1, 2)], value, cv2.LINE_8, SHIFT)

    def thing(self, name, pts):
        cv2.fillPoly(self.obj, [self.px(pts).reshape(-1, 1, 2)], OBJ[name], cv2.LINE_8, SHIFT)

    def point(self, name, u, v):
        x, y = self.pt(u, v)
        self.points[name].append((x * self.ppm, y * self.ppm))

    def erase(self, x, y, X, Y):
        """Something opaque covers this part of the sheet."""
        a, b, c, d = (int(round(v * self.ppm)) for v in (x, y, X, Y))
        a, b = max(0, a), max(0, b)
        for m in [*self.mask.values(), self.obj]:
            m[b:d, a:c] = 0
        for k, pts in self.points.items():
            self.points[k] = [p for p in pts if not (a <= p[0] <= c and b <= p[1] <= d)]
        self.texts = [t for t in self.texts if not (a <= t['x'] <= c and b <= t['y'] <= d)]

    # -- words ----------------------------------------------------------------------
    def text(self, s, x, y, size, path, color=(0, 0, 0), deg=0, kind='word', paper=None, bold=0, spacing=0.0, squeeze=1.0, value=None):
        """Centred text. deg=90 reads upwards, as on vertical dimension lines."""
        px = int(round(size * self.ppm * 1.35))
        if px < 6:
            return
        m = text_mask(s, path, px, spacing)
        if m is None:
            return
        if squeeze != 1.0:
            m = cv2.resize(m, (max(1, int(m.shape[1] * squeeze)), m.shape[0]), interpolation=cv2.INTER_AREA)
        if bold:
            m = cv2.dilate(m, np.ones((2, 2), np.uint8))
        w, h = m.shape[1], m.shape[0]
        cx, cy = x * self.ppm, y * self.ppm
        if deg % 180 == 90:
            m = np.rot90(m, 1 if deg % 360 == 90 else 3)
        elif deg:
            d = int(math.hypot(w, h)) + 4
            M = cv2.getRotationMatrix2D((w / 2, h / 2), deg, 1)
            M[0, 2] += d / 2 - w / 2
            M[1, 2] += d / 2 - h / 2
            m = cv2.warpAffine(m, M, (d, d), flags=cv2.INTER_LINEAR)
        mh, mw = m.shape
        x0, y0 = int(round(cx - mw / 2)), int(round(cy - mh / 2))
        X0, Y0, X1, Y1 = max(0, x0), max(0, y0), min(self.W, x0 + mw), min(self.H, y0 + mh)
        if X1 <= X0 or Y1 <= Y0:
            return
        if paper is not None:
            pad = max(1, int(px * .12))
            self.im[max(0, y0 - pad):y0 + mh + pad, max(0, x0 - pad):x0 + mw + pad] = paper
        a = m[Y0 - y0:Y1 - y0, X0 - x0:X1 - x0].astype(np.float32)[..., None] / 255
        roi = self.im[Y0:Y1, X0:X1]
        roi[:] = np.round(roi * (1 - a) + np.array(color, np.float32) * a).astype(np.uint8)
        # Turned rectangle of the ink, a hair wider so that thin strokes stay inside.
        r = math.radians(-deg)
        c, si = math.cos(r), math.sin(r)
        q = max(1.0, px * .06)
        corners = [(sx * (w / 2 + q), sy * (h / 2 + q)) for sx, sy in ((-1, -1), (1, -1), (1, 1), (-1, 1))]
        pts = np.array([[(cx + c * u - si * v) * ONE, (cy + si * u + c * v) * ONE] for u, v in corners]).round().astype(np.int32)
        cv2.fillPoly(self.mask[kind], [pts.reshape(-1, 1, 2)], 1, cv2.LINE_8, SHIFT)
        self.texts.append(dict(text=s, x=cx, y=cy, w=w + 2 * q, h=h + 2 * q, deg=deg, kind=kind, value=value))


def rounded(u0, v0, u1, v1, r):
    r = min(r, abs(u1 - u0) / 2, abs(v1 - v0) / 2)
    out = []
    for cx, cy, a in ((u1 - r, v0 + r, -90), (u1 - r, v1 - r, 0), (u0 + r, v1 - r, 90), (u0 + r, v0 + r, 180)):
        for k in range(5):
            t = math.radians(a + 90 * k / 4)
            out.append((cx + r * math.cos(t), cy + r * math.sin(t)))
    return out
