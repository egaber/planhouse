"""How one office draws: inks, line weights, wall poché, floor fills."""
import math
import cv2
import numpy as np


def grey(v):
    return (int(v),) * 3


def pick(r, *options):
    return options[r.integers(len(options))]


def vivid(r):
    """Random saturated ink in BGR-agnostic RGB."""
    h = r.random() * 6
    c, x = 1.0, 1 - abs(h % 2 - 1)
    rgb = [(c, x, 0), (x, c, 0), (0, c, x), (0, x, c), (x, 0, c), (c, 0, x)][int(h) % 6]
    v, s = r.uniform(.45, .95), r.uniform(.6, 1)
    return tuple(int(255 * v * (1 - s + s * q)) for q in rgb)


def tint(r, lo=.78, hi=.97, sat=.2):
    base = r.uniform(lo, hi)
    return tuple(int(255 * min(1, max(0, base + r.uniform(-sat, sat) * .5))) for _ in range(3))


class Style:
    def __init__(self, r, ppm):
        self.r = r
        k = ppm / 56
        self.kind = pick(r, *['cad'] * 9, *['colour'] * 4, *['market'] * 3, 'blueprint')
        self.paper = (255, 255, 255)
        if r.random() < .15:
            self.paper = tint(r, .9, .98, .05)
        self.ink = grey(r.choice([0, 0, 0, 20, 45, 70]))
        self.furn = self.ink if r.random() < .5 else grey(r.uniform(30, 165))
        self.dim = self.ink if r.random() < .45 else grey(r.uniform(20, 160))
        self.word = self.ink
        self.site = grey(r.uniform(40, 185))
        if self.kind == 'colour':
            self.furn, self.dim, self.site = (vivid(r) if r.random() < .6 else q for q in (self.furn, self.dim, self.site))
            if r.random() < .3:
                self.word = vivid(r)
        # Line weights in pixels at this scale.
        thin = max(.6, r.uniform(.7, 1.7) * k)
        self.fw = thin
        self.dw = max(.6, r.uniform(.6, 1.4) * k)
        self.ww = max(1.0, r.uniform(1.0, 3.0) * k)
        self.furn_fill = r.random()
        self.tone = [self.paper, (255, 255, 255), tint(r), tint(r, .6, .9)]
        self.last_light = True
        self.counter = None if r.random() < .6 else pick(r, *self.tone)
        self.units = r.random() < .35
        self.uppers = r.random() < .4
        self.closet = int(r.integers(6))
        self.chair = int(r.integers(4))
        self.tree = int(r.integers(4))
        self.green = None if r.random() < .5 else (int(r.uniform(90, 200)), int(r.uniform(150, 225)), int(r.uniform(80, 170)))
        # Walls: solid, outlined or hatched.
        self.wall_mode = pick(r, *['solid'] * 6, *['grey'] * 7, *['hollow'] * 5, *['hatch'] * 3, *['pale'] * 4, *['paint'] * 3)
        edge = self.ink
        if self.wall_mode == 'solid':
            self.wall, self.edge = grey(r.choice([0, 0, 25, 45, 60])), None
        elif self.wall_mode == 'grey':
            self.wall, self.edge = grey(r.uniform(60, 175)), edge if r.random() < .85 else None
        elif self.wall_mode in ('hollow', 'hatch'):
            self.wall, self.edge = self.paper, edge
        elif self.wall_mode == 'pale':
            self.wall, self.edge = grey(r.uniform(180, 245)), edge
        else:
            self.wall, self.edge = vivid(r), edge if r.random() < .6 else None
        self.hatch = int(r.integers(6))
        self.thin_solid = self.wall_mode not in ('solid',) and r.random() < .22
        if self.kind == 'market':
            self.furn_fill = r.uniform(.5, 1)
            if r.random() < .6:
                self.wall, self.edge = pick(r, (grey(r.uniform(20, 90)), None), (grey(r.uniform(170, 235)), edge))
                self.wall_mode = 'solid'
        # Floors.
        f = r.random()
        self.floors = 'none' if f < .50 else 'light' if f < .74 else 'dark' if f < .87 else 'mixed'
        if self.kind == 'market':
            self.floors = pick(r, 'light', 'mixed', 'mixed')
        self.floor_tones = [tint(r, .8, .97, .15) for _ in range(4)]
        if self.floors == 'dark':
            self.floor_tones = [tint(r, .25, .6, .1) for _ in range(3)]
            if r.random() < .6:
                self.wall, self.edge, self.wall_mode = grey(r.uniform(165, 245)), edge, 'pale'
        self.window = int(r.integers(9))
        self.glass = None if r.random() < .75 else tint(r, .7, .95, .3)
        self.door = int(r.integers(8))
        self.lang = pick(r, 'he', 'he', 'he', 'en', 'en', 'en', 'xx')
        self.units_of_dims = pick(r, 'cm', 'cm', 'cm', 'cm', 'm', 'm', 'mm', 'mm', 'm2', 'ft')
        self.tick = int(r.integers(6))
        self.dim_size = r.uniform(.11, .24)
        self.word_size = r.uniform(.13, .32)

    def solid(self, r):
        """Fill of a piece of furniture."""
        if r.random() > self.furn_fill:
            return None
        return self.tone[r.integers(len(self.tone))]

    def wood(self, r):
        if r.random() > self.furn_fill:
            return None
        if self.kind == 'market' or self.floors in ('mixed', 'dark'):
            v = r.uniform(.3, .85)
            return (int(255 * v), int(255 * v * .8), int(255 * v * .6))
        return self.tone[r.integers(len(self.tone))]

    def dark(self, r):
        self.last_light = False
        return grey(r.uniform(20, 90))


def stroke_pattern(h, w, kind, pitch, color, paper, lw, phase=0):
    """Repeating line work the size of the picture."""
    out = np.empty((h, w, 3), np.uint8)
    out[:] = paper
    pitch = max(3, int(round(pitch)))
    d = h + w
    if kind in ('diag', 'anti', 'cross'):
        for q in range(-h + phase % pitch, w + h, pitch):
            if kind != 'anti':
                cv2.line(out, (q, h), (q + h, 0), color, lw, cv2.LINE_AA)
            if kind != 'diag':
                cv2.line(out, (q, 0), (q + h, h), color, lw, cv2.LINE_AA)
    elif kind == 'grid':
        for x in range(phase % pitch, w, pitch):
            cv2.line(out, (x, 0), (x, h), color, lw)
        for y in range(phase % pitch, h, pitch):
            cv2.line(out, (0, y), (w, y), color, lw)
    elif kind in ('rows', 'cols'):
        for q in range(phase % pitch, h if kind == 'rows' else w, pitch):
            cv2.line(out, (0, q) if kind == 'rows' else (q, 0), (w, q) if kind == 'rows' else (q, h), color, lw)
    elif kind == 'weave':
        # Herringbone earth around basements.
        p = pitch * 4
        for y in range(-p, h + p, p):
            for x in range(-p, w + p, p):
                odd = ((x // p) + (y // p)) % 2
                for k in range(4):
                    t = k * pitch
                    if odd:
                        cv2.line(out, (x + t, y), (x + t + p // 2, y + p // 2), color, lw, cv2.LINE_AA)
                    else:
                        cv2.line(out, (x + t + p // 2, y), (x + t, y + p // 2), color, lw, cv2.LINE_AA)
    elif kind == 'dots':
        rng = np.random.default_rng(phase)
        n = int(h * w / (pitch * pitch))
        for x, y in zip(rng.integers(0, w, n), rng.integers(0, h, n)):
            cv2.circle(out, (int(x), int(y)), lw, color, -1, cv2.LINE_AA)
    elif kind == 'brick':
        for j, y in enumerate(range(0, h, pitch)):
            cv2.line(out, (0, y), (w, y), color, lw)
            for x in range(pitch if j % 2 else 0, w, pitch * 2):
                cv2.line(out, (x, y), (x, y + pitch), color, lw)
    elif kind == 'plank':
        rng = np.random.default_rng(phase)
        for y in range(0, h, pitch):
            cv2.line(out, (0, y), (w, y), color, lw)
            for x in range(int(rng.integers(0, pitch * 8)), w, pitch * 9):
                cv2.line(out, (x, y), (x, y + pitch), color, lw)
    return out


def lay(sheet, mask, kind, pitch_m, color, paper, lw=1, turn=False, phase=0):
    """Put a pattern inside a mask."""
    ys, xs = np.nonzero(mask)
    if len(ys) == 0:
        return
    y0, y1, x0, x1 = ys.min(), ys.max() + 1, xs.min(), xs.max() + 1
    h, w = y1 - y0, x1 - x0
    pat = stroke_pattern(w if turn else h, h if turn else w, kind, pitch_m * sheet.ppm, color, paper if paper is not None else (255, 0, 255), lw, phase)
    if turn:
        pat = np.rot90(pat)
    roi, m = sheet.im[y0:y1, x0:x1], mask[y0:y1, x0:x1].astype(bool)
    if paper is None:
        m &= np.any(pat != np.array((255, 0, 255), np.uint8), axis=2)
        # Antialiased edges would carry the key colour along.
        pat = np.where(np.abs(pat.astype(int) - np.array(color)).sum(2, keepdims=True) < 250, pat, np.array(color, np.uint8)).astype(np.uint8)
        pat[:] = color
    roi[m] = pat[m]


def paint_walls(s, st, pieces, r):
    """Walls as one body: edges first, then the fill hides the joints between pieces."""
    groups = {}
    for p in pieces:
        groups.setdefault(p.get('look', 0), []).append(p)
    looks = {}
    for key, group in groups.items():
        if key == 0:
            wall, edge, mode = st.wall, st.edge, st.wall_mode
        else:
            wall, edge, mode = pick(r, (vivid(r), st.edge, 'paint'), (grey(r.uniform(0, 80)), None, 'solid'), (st.paper, st.ink, 'hollow'), (grey(r.uniform(90, 230)), st.ink, 'grey'))
        looks[key] = (wall, edge, mode)
        if edge is not None:
            for p in group:
                s.path(p['poly'], edge, st.ww * 2, True)
    for key, group in groups.items():
        wall, edge, mode = looks[key]
        thin = []
        for p in group:
            solid = st.thin_solid and p.get('thin')
            s.fill(p['poly'], st.ink if solid else wall)
            if not solid:
                thin.append(p)
        if mode == 'hatch' and thin:
            m = np.zeros((s.H, s.W), np.uint8)
            for p in thin:
                cv2.fillPoly(m, [s.px(p['poly']).reshape(-1, 1, 2)], 1, cv2.LINE_8, 4)
            m = cv2.erode(m, np.ones((2, 2), np.uint8))
            kind = ['diag', 'anti', 'cross', 'dots', 'brick', 'diag'][st.hatch]
            lay(s, m, kind, r.uniform(.05, .12), st.ink if r.random() < .7 else grey(130), wall, 1, False, int(r.integers(99)))
    for p in pieces:
        s.mark('wall', p['poly'])


def paint_floor(s, st, poly, r, wet=False):
    """Colour or pattern of one room."""
    m = np.zeros((s.H, s.W), np.uint8)
    cv2.fillPoly(m, [s.px(poly).reshape(-1, 1, 2)], 1, cv2.LINE_8, 4)
    if st.floors != 'none' and r.random() < .92:
        c = st.floor_tones[r.integers(len(st.floor_tones))]
        s.im[m > 0] = c
    else:
        c = None
    q = r.random()
    line = grey(r.uniform(110, 225)) if c is None else tuple(int(v * r.uniform(.72, .93)) for v in c)
    if wet and q < .38 or q < .07:
        lay(s, m, 'grid', r.uniform(.2, .6), line, None, 1, False, int(r.integers(50)))
    elif not wet and (st.floors in ('mixed', 'dark') and q < .55 or q < .14):
        lay(s, m, pick(r, 'plank', 'rows', 'plank'), r.uniform(.1, .22), line, None, 1, r.random() < .5, int(r.integers(50)))
