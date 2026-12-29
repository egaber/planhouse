"""Windows, doors and stairs. Openings are drawn along their wall: u from jamb to jamb, v across it (0 on the wall's axis)."""
import math
import numpy as np
from style import grey, pick, tint


def along(s, run, u):
    """Put the frame on a wall's axis, u metres from the start of its line."""
    if run['axis'] == 'h':
        return s.frame(u, run['line'], 0)
    return s.frame(run['line'], u, 90)


def window(s, st, r, run, lo, hi, t):
    """`out` is the side of the open air: +1 toward increasing v."""
    w = hi - lo
    along(s, run, (lo + hi) / 2)
    h, q = w / 2, t / 2
    ink, lw = st.ink if r.random() < .8 else st.furn, st.fw
    k = st.window if r.random() < .88 else int(r.integers(9))
    paper = st.glass if st.glass is not None else st.paper
    s.box(-h, -q, h, q, ink, 0, paper)
    if k != 5:
        s.line((-h, -q), (h, -q), ink, lw)
        s.line((-h, q), (h, q), ink, lw)
    if r.random() < .6:
        s.line((-h, -q), (-h, q), ink, lw)
        s.line((h, -q), (h, q), ink, lw)
    if k == 0:
        s.line((-h, 0), (h, 0), ink, lw)
    elif k == 1:
        for v in (-q * .3, q * .3):
            s.line((-h, v), (h, v), ink, lw)
    elif k == 2:
        n = 2 if w < 2.6 else pick(r, 2, 3, 4)
        for j in range(n):
            a, b = -h + w * j / n - (.04 if j else 0), -h + w * (j + 1) / n + (.04 if j < n - 1 else 0)
            v = (-1 if j % 2 else 1) * min(.035, q * .35)
            s.box(a, v - .02, b, v + .02, ink, lw, st.paper)
    elif k == 3:
        for v in (-q * .5, 0, q * .5):
            s.line((-h, v), (h, v), ink, lw)
    elif k == 4:
        s.line((-h, 0), (h, 0), ink, lw + 1)
        e = r.uniform(.03, .09)
        side = pick(r, -1, 1)
        s.box(-h - e, side * q, h + e, side * (q + e), ink, lw)
    elif k == 5:
        for v in (-.025, .025):
            s.line((-h, v), (h, v), ink, lw)
        for a in (-1, 1):
            s.line((a * h, -q), (a * h, q), ink, lw)
    elif k == 6:
        f = min(.07, w * .1)
        for a in (-1, 1):
            s.box(a * h - (f if a > 0 else 0), -min(q, .05), a * h + (0 if a > 0 else f), min(q, .05), ink, lw, st.paper)
        s.line((-h + f, 0), (h - f, 0), ink, lw + (1 if r.random() < .5 else 0))
    elif k == 7:
        v = pick(r, -1, 1) * q * .45
        s.box(-h, v - .025, h, v + .025, ink, lw, st.paper)
    else:
        s.line((-h, 0), (h, 0), ink, lw)
        n = 2 if w > .9 else 1
        side = pick(r, -1, 1)
        for j in range(n):
            a = -h if j == 0 else h
            R = w / n
            s.oval(a, side * q, R, R, ink, 1, None, *((0, 90) if (side > 0) == (j == 0) else (90, 180)) if side > 0 else ((-90, 0) if j == 0 else (180, 270)))
            s.line((a, side * q), (a, side * (q + R)), ink, 1)
    if w > 1.5 and k in (0, 1, 3, 7) and r.random() < .5:
        n = pick(r, 2, 3, 4)
        for j in range(1, n):
            s.box(-h + w * j / n - .025, -min(q, .05), -h + w * j / n + .025, min(q, .05), ink, lw, st.paper)
    s.mark('window', [(-h, -q), (h, -q), (h, q), (-h, q)])
    s.home()


def _leaf(s, st, r, u, v, R, dir_u, side, look):
    """One hinged leaf: hinge at (u,v), closed toward dir_u, opening to `side`."""
    ink, lw = st.ink if look['ink'] else st.furn, st.fw
    ang = look['ang']
    end = (u + dir_u * R * math.cos(ang), v + side * R * math.sin(ang))
    th = look['leaf']
    if th:
        nx, ny = -side * math.sin(ang) * dir_u, math.cos(ang)
        n = (-side * dir_u * math.sin(ang) * 0 + dir_u * math.sin(ang), -side * math.cos(ang))
        q = [(u, v), end, (end[0] + n[0] * th, end[1] + n[1] * th), (u + n[0] * th, v + n[1] * th)]
        s.poly(q, ink, lw, st.paper if look['fill'] else (st.ink if look['solid'] else None))
    else:
        s.line((u, v), end, ink, lw + look['bold'])
    n = max(6, int(ang * 9))
    arc = [(u + dir_u * R * math.cos(ang * i / n), v + side * R * math.sin(ang * i / n)) for i in range(n + 1)]
    if look['arc'] == 1:
        for i in range(0, n, 2):
            s.line(arc[i], arc[i + 1], ink, 1)
    elif look['arc'] == 0:
        s.path(arc, ink, max(1, lw * .8))
    elif look['arc'] == 2:
        s.line(arc[0], arc[-1], ink, 1)
    s.mark('swing', [(u, v)] + arc)
    s.point('hinge', u, v)
    pts = [s.pt(*p) for p in [(u, v)] + arc]
    xs, ys = [p[0] for p in pts], [p[1] for p in pts]
    return min(xs), min(ys), max(xs), max(ys)


def door(s, st, r, run, lo, hi, t, kind='hinged', side=None):
    w = hi - lo
    along(s, run, (lo + hi) / 2)
    h, q = w / 2, t / 2
    ink, lw = st.ink, st.fw
    taken = []
    side = side or pick(r, -1, 1)
    if kind == 'gap':
        if r.random() < .55:
            for v in (-q, q):
                s.dashed((-h, v), (h, v), st.furn, 1, .1, .07)
        s.home()
        return taken
    if r.random() < .42:
        for v in ((-q, q) if r.random() < .6 else (pick(r, -q, q),)):
            s.line((-h, v), (h, v), st.furn, 1)
    if r.random() < .3:
        j = r.uniform(.03, .06)
        for a in (-1, 1):
            s.box(min(a * h, a * (h - j)), -q - .01, max(a * h, a * (h - j)), q + .01, ink, lw, st.paper)
    if kind in ('hinged', 'double'):
        k = st.door if r.random() < .9 else int(r.integers(8))
        look = dict(ink=r.random() < .7, leaf=(0, .035, .045, .03, 0, .05, 0, .04)[k], fill=k in (1, 2, 5), solid=k == 7, bold=int(r.random() < .4),
                    ang=math.radians((90, 90, 90, 90, 90, 90, 45, 90)[k]), arc=(0, 0, 0, 1, 0, 0, 0, 0)[k])
        if k == 4 and r.random() < .4:
            look['arc'] = 2
        v = side * (q if r.random() < .72 else 0)
        if kind == 'double':
            u = r.uniform(-.0, .0) if r.random() < .7 else w * r.uniform(.12, .22)
            taken.append(_leaf(s, st, r, -h, v, h + u, 1, side, look))
            taken.append(_leaf(s, st, r, h, v, h - u, -1, side, look))
        else:
            a = pick(r, -1, 1)
            taken.append(_leaf(s, st, r, a * h, v, w, -a, side, look))
    elif kind == 'slide':
        v = side * (q + .03) if r.random() < .5 else 0
        th = .02
        n = pick(r, 1, 1, 2)
        for j in range(n):
            a = pick(r, -1, 1) if n == 1 else (-1 if j else 1)
            x0 = a * (h - w / n) if n == 2 else 0
            off = r.uniform(0, .9) * w if n == 1 else 0
            lo_, hi_ = -h + (off if a > 0 else -off), h + (off if a > 0 else -off)
            if n == 2:
                lo_, hi_ = (-h, .03) if j else (-.03, h)
            s.box(lo_, v - th + j * .045, hi_, v + th + j * .045, ink, lw, st.paper)
        if r.random() < .4:
            a = pick(r, -1, 1)
            s.line((a * w * .3, side * (q + .12)), (-a * w * .1, side * (q + .12)), ink, 1)
    elif kind == 'pocket':
        a = pick(r, -1, 1)
        part = r.uniform(.0, .5) * w
        s.box(a * h if a > 0 else -h - w + part, -.02, h + w - part if a > 0 else -h, .02, ink, 1, st.paper)
        s.box(min(a * h, a * (h - part)), -.02, max(a * h, a * (h - part)), .02, ink, lw)
    elif kind == 'fold':
        n = pick(r, 2, 4)
        m = w / n
        p = [(-h + m * j, side * (q if j % 2 == 0 else q + m * .75)) for j in range(n + 1)]
        s.path(p, ink, lw + 1)
    elif kind == 'garage':
        s.dashed((-h, side * q), (h, side * q), ink, lw)
        s.dashed((-h, side * q * .3), (h, side * q * .3), ink, 1)
    s.mark('door', [(-h, -q), (h, -q), (h, q), (-h, q)])
    s.home()
    return taken


# ---------------------------------------------------------------- stairs
def _arrow(s, st, pts, r):
    ink = st.furn
    s.path(pts, ink, 1)
    (x0, y0), (x1, y1) = pts[-2], pts[-1]
    a = math.atan2(y1 - y0, x1 - x0)
    k = r.uniform(.12, .22)
    head = [(x1, y1), (x1 - k * math.cos(a - .4), y1 - k * math.sin(a - .4)), (x1 - k * math.cos(a + .4), y1 - k * math.sin(a + .4))]
    q = r.integers(3)
    if q == 0:
        s.poly(head, ink, 1, ink)
    elif q == 1:
        s.poly(head, ink, 1)
    else:
        s.path([head[1], head[0], head[2]], ink, 1)
    if r.random() < .5:
        s.oval(pts[0][0], pts[0][1], .05, .05, ink, 1)


def _number(s, st, r, n, u, v, path):
    x, y = s.pt(u, v)
    s.text(str(n), x, y, r.uniform(.07, .11), path, st.furn, 0, 'number')


def _break(s, st, a, b):
    """Cut line across a flight."""
    ink = st.furn
    mx, my = (a[0] + b[0]) / 2, (a[1] + b[1]) / 2
    dx, dy = (b[0] - a[0]), (b[1] - a[1])
    L = math.hypot(dx, dy) or 1
    ux, uy = dx / L * .07, dy / L * .07
    s.path([a, (mx - ux, my - uy), (mx - ux * .2 - uy * 2, my - uy * .2 + ux * 2), (mx + ux * .2 + uy * 2, my + uy * .2 - ux * 2), (mx + ux, my + uy), b], ink, 1)


def straight(s, st, r, w, L, path):
    """u across the flight, v along it from its foot."""
    ink, lw = st.ink if r.random() < .5 else st.furn, st.fw
    n = max(3, int(round(L / r.uniform(.24, .31))))
    fill = st.tone[r.integers(len(st.tone))] if r.random() < .3 else None
    s.box(-w / 2, 0, w / 2, L, ink, lw, fill)
    cut = r.uniform(.45, .8) if r.random() < .45 else None
    numbered = r.random() < .25
    for k in range(1, n):
        v = L * k / n
        if cut and v > cut * L:
            if r.random() < .8:
                s.dashed((-w / 2, v), (w / 2, v), ink, 1, .08, .06)
        else:
            s.line((-w / 2, v), (w / 2, v), ink, lw)
        if numbered:
            _number(s, st, r, k, -w / 2 + .12, v - L / n / 2, path)
    if cut:
        _break(s, st, (-w / 2, cut * L - w * .2), (w / 2, cut * L + w * .2))
    if r.random() < .8:
        _arrow(s, st, [(0, .1), (0, L - .1)] if r.random() < .75 else [(0, L - .1), (0, .1)], r)
    s.mark('stairs', [(-w / 2, 0), (w / 2, 0), (w / 2, L), (-w / 2, L)])


def turned(s, st, r, W, D, w, shape, path):
    """L or U flights inside a W × D well, w wide. Corner of the well at the frame's origin."""
    ink, lw = st.ink if r.random() < .5 else st.furn, st.fw
    g = r.uniform(.24, .30)
    fill = st.tone[r.integers(len(st.tone))] if r.random() < .3 else None
    wind = r.random() < .45
    if shape == 'L':
        # Up the left side, then along the far side.
        hull = [(0, 0), (w, 0), (w, D - w), (W, D - w), (W, D), (0, D)]
        s.poly(hull, ink, lw, fill)
        n = max(2, int(round((D - w) / g)))
        for k in range(1, n + 1):
            s.line((0, (D - w) * k / n), (w, (D - w) * k / n), ink, lw)
        n = max(2, int(round((W - w) / g)))
        for k in range(n):
            u = w + (W - w) * k / n
            s.line((u, D - w), (u, D), ink, lw)
        if wind:
            s.line((w, D - w), (0, D), ink, lw)
            if r.random() < .6:
                s.line((w, D - w), (0, D - w * .45), ink, lw)
                s.line((w, D - w), (w * .45, D), ink, lw)
        _arrow(s, st, [(w / 2, .1), (w / 2, D - w / 2), (W - .1, D - w / 2)], r)
        s.mark('stairs', hull)
    else:
        gap = max(0.0, W - 2 * w)
        s.box(0, 0, W, D, ink, lw, fill)
        well = gap > .04
        n = max(3, int(round((D - w) / g)))
        cut = r.uniform(.4, .8) if r.random() < .4 else None
        for k in range(1, n + 1):
            v = (D - w) * k / n
            s.line((0, v), (w, v), ink, lw)
            if cut and v < cut * (D - w):
                s.dashed((W - w, v), (W, v), ink, 1, .08, .06)
            else:
                s.line((W - w, v), (W, v), ink, lw)
        if well:
            s.box(w, 0, W - w, D - w, ink, lw, st.paper if r.random() < .5 else None)
        else:
            s.line((w, 0), (w, D - w), ink, lw)
        if wind:
            m = W / 2
            for u, v in ((0, D - w * .5), (w * .45, D), (W - w * .45, D), (W, D - w * .5), (0, D), (W, D)):
                s.line((w if u < m else W - w, D - w), (u, v), ink, lw)
        _arrow(s, st, [(w / 2, .1), (w / 2, D - w / 2), (W - w / 2, D - w / 2), (W - w / 2, .1)], r)
        s.mark('stairs', [(0, 0), (W, 0), (W, D), (0, D)])


def spiral(s, st, r, R):
    ink, lw = st.ink if r.random() < .5 else st.furn, st.fw
    s.oval(0, 0, R, R, ink, lw)
    c = r.uniform(.05, .2)
    s.oval(0, 0, c, c, ink, lw)
    n = int(r.integers(10, 17))
    a0 = r.uniform(0, 6.28)
    for k in range(n):
        a = a0 + k * 2 * math.pi / n
        s.line((c * math.cos(a), c * math.sin(a)), (R * math.cos(a), R * math.sin(a)), ink, lw)
    a1 = a0 + r.uniform(3, 5)
    arc = [((R * .6) * math.cos(a0 + (a1 - a0) * i / 12), (R * .6) * math.sin(a0 + (a1 - a0) * i / 12)) for i in range(13)]
    _arrow(s, st, arc, r)
    s.mark('stairs', [(R * math.cos(2 * math.pi * i / 24), R * math.sin(2 * math.pi * i / 24)) for i in range(24)])
