"""One random sheet: a house in plan with everything an architect draws around it, and the labels."""
import math
import cv2
import numpy as np
import notes
import symbols as sy
from layout import Layout, OUT, TERRACE
from openings import door, window
from pen import MASKS, OBJECTS, POINTS, Sheet
from rooms import Room, furnish, stairs
from style import Style, grey, lay, paint_floor, paint_walls, pick, tint, vivid


def cut(intervals, lo, hi):
    out = []
    for a, b in intervals:
        if hi <= a or lo >= b:
            out.append((a, b))
            continue
        if lo - a > .02:
            out.append((a, lo))
        if b - hi > .02:
            out.append((hi, b))
    return out


def openings(r, L, runs, te, ti):
    """Doors that connect every room, windows on the outside."""
    root = {k: k for k in L.rects}

    def find(k):
        while root[k] != k:
            k = root[k]
        return k
    for pair in L.gone:
        a, b = pair
        if a in root and b in root:
            root[find(a)] = find(b)
    inner, outer = [], []
    for run in runs:
        run['open'] = []
        for sp in run['spans']:
            (outer if run['out'] else inner).append((run, sp))
    density = r.uniform(.35, 1.0)
    for i in r.permutation(len(inner)):
        run, sp = inner[i]
        lo, hi = sp[2] + te / 2 + .04, sp[3] - te / 2 - .04
        a, b = find(sp[4]), find(sp[5])
        if hi - lo < .72 or a == b and r.random() > .10:
            continue
        q = r.random()
        if q < .10 and hi - lo > 1.2:
            kind, w = 'gap', min(hi - lo, r.uniform(.8, 3.0))
        elif q < .16 and hi - lo > 1.4:
            kind, w = 'double', r.uniform(1.2, 1.8)
        elif q < .24:
            kind, w = 'slide', r.uniform(.7, 1.6)
        elif q < .28:
            kind, w = 'pocket', r.uniform(.7, 1.0)
        elif q < .30:
            kind, w = 'fold', r.uniform(.7, 1.6)
        else:
            kind, w = 'hinged', pick(r, .6, .7, .7, .75, .8, .8, .85, .9, .9, 1.0)
        w = min(w, hi - lo)
        spare = hi - lo - w
        at = lo + pick(r, 0, min(.12, spare), spare, max(0, spare - .12), spare * r.random())
        run['open'].append(dict(lo=at, hi=at + w, kind=kind, span=sp))
        root[a] = b
    ways = 0
    for i in r.permutation(len(outer)):
        run, sp = outer[i]
        lo, hi = sp[2] + te / 2 + .03, sp[3] - te / 2 - .03
        if hi - lo < .5:
            continue
        deck = TERRACE in (sp[4], sp[5])
        if ways < 1 + (r.random() < .3) and hi - lo > 1.0 and r.random() < .6:
            ways += 1
            w = min(hi - lo, pick(r, .9, 1.0, 1.0, 1.1, 1.2, 1.6))
            at = lo + (hi - lo - w) * r.random()
            run['open'].append(dict(lo=at, hi=at + w, kind='double' if w > 1.3 else 'hinged', span=sp, front=True))
            if hi - at - w > 1.1 and r.random() < .5:
                e = r.uniform(.4, min(2, hi - at - w - .3))
                run['open'].append(dict(lo=at + w + .3, hi=at + w + .3 + e, kind='window', span=sp))
            continue
        if r.random() > density and not deck:
            continue
        n = 1 if hi - lo < 2.4 else pick(r, 1, 1, 2, 2, 3)
        slot = (hi - lo) / n
        for j in range(n):
            w = min(slot - .1, pick(r, .4, .6, .8, 1.0, 1.0, 1.2, 1.4, 1.5, 1.8, 2.0, 2.4, 3.0, 4.0, 9.0))
            if w < .35:
                continue
            at = lo + slot * j + (slot - w) * pick(r, .5, .5, .5, r.random())
            run['open'].append(dict(lo=at, hi=at + w, kind='window', span=sp))
    for run in runs:
        run['open'].sort(key=lambda o: o['lo'])


def pieces(runs):
    """Solid stretches of wall as rectangles, carried through the corners."""
    out = []
    for run in runs:
        ends = []
        for u in (run['lo'], run['hi']):
            across = [q['t'] for q in runs if q['axis'] != run['axis'] and abs(q['line'] - u) < 1e-6 and q['lo'] - 1e-6 <= run['line'] <= q['hi'] + 1e-6]
            ends.append(max(across) / 2 if across else 0)
        stops = [run['lo'] - ends[0]] + [v for o in run['open'] for v in (o['lo'], o['hi'])] + [run['hi'] + ends[1]]
        c, h = run['line'], run['t'] / 2
        for a, b in zip(stops[::2], stops[1::2]):
            if b - a < .015:
                continue
            q = [(a, c - h), (b, c - h), (b, c + h), (a, c + h)] if run['axis'] == 'h' else [(c - h, a), (c + h, a), (c + h, b), (c - h, b)]
            out.append(dict(poly=q, thin=run['t'] < .14, look=run['look'], run=run, lo=a, hi=b))
    return out


def rooms_of(L, runs, te):
    """Clear floor and free wall of every room."""
    out = []
    for k, (x, y, X, Y) in L.rects.items():
        walls, glass, inset = {q: [] for q in 'NSWE'}, {q: [] for q in 'NSWE'}, {}
        for run in runs:
            for sp in run['spans']:
                if k not in sp[4:]:
                    continue
                side = ('N' if sp[5] == k else 'S') if run['axis'] == 'h' else ('W' if sp[5] == k else 'E')
                inset[side] = max(inset.get(side, 0), run['t'] / 2)
                free = [(sp[2] + te * .3, sp[3] - te * .3)]
                for o in run['open']:
                    free = cut(free, o['lo'] - .04, o['hi'] + .04)
                    if o['kind'] == 'window' and o['hi'] > sp[2] and o['lo'] < sp[3]:
                        glass[side].append((max(o['lo'], sp[2] + te * .5), min(o['hi'], sp[3] - te * .5)))
                walls[side] += free
        i = lambda q: inset.get(q, 0)
        box = (x + i('W'), y + i('N'), X - i('E'), Y - i('S'))
        for side in 'NSWE':
            a, b = (box[0], box[2]) if side in 'NS' else (box[1], box[3])
            for d in (walls, glass):
                d[side] = [(max(a, lo), min(b, hi)) for lo, hi in d[side] if min(b, hi) - max(a, lo) > .2]
        out.append((k, box, walls, glass))
    return out


def use(r, m):
    a = m.area
    if a < 1.9:
        return pick(r, 'closet', 'storage', 'wc', 'none', 'lift')
    if a < 3.2:
        return pick(r, 'wc', 'bath', 'bath', 'laundry', 'closet', 'lift', 'storage')
    if a < 7:
        return pick(r, 'bath', 'bath', 'bath', 'laundry', 'closet', 'hall', 'storage', 'bed', 'kitchen')
    if a < 17:
        return pick(r, 'bed', 'bed', 'bed', 'bed', 'office', 'kitchen', 'dining', 'living', 'hall', 'bath', 'none')
    return pick(r, 'living', 'living', 'living', 'kitchen', 'kitchen', 'bed', 'garage', 'none')


def surroundings(s, st, r, L, box, base):
    """Ground outside the walls. Drawn first."""
    x, y, X, Y = box
    m = np.ones((s.H, s.W), np.uint8)
    q = r.random()
    if q < .16 and st.kind != 'cad' or q < .05:
        c = st.green or tint(r, .5, .9, .4)
        s.im[:] = c
        if r.random() < .3:
            lay(s, m, 'dots', .12, tuple(int(v * .8) for v in c), None, 1, False, 3)
    elif q < .24:
        lay(s, m, pick(r, 'grid', 'brick', 'rows'), r.uniform(.2, .8), grey(r.uniform(140, 225)), None, 1, r.random() < .5)
    elif q < .34:
        # Earth around a basement, in a band along the outline.
        e = r.uniform(.4, 1.2)
        k = np.zeros_like(m)
        for a, b, c, d in list(L.rects.values()):
            cv2.rectangle(k, (int((a - e) * s.ppm), int((b - e) * s.ppm)), (int((c + e) * s.ppm), int((d + e) * s.ppm)), 1, -1)
        lay(s, k, pick(r, 'weave', 'diag', 'cross', 'dots', 'weave'), r.uniform(.07, .16), grey(r.uniform(60, 190)), None, 1)
    elif q < .42:
        s.im[:] = grey(r.uniform(150, 245))
    for a, b, c, d in L.terraces:
        k = np.zeros_like(m)
        cv2.rectangle(k, (int(a * s.ppm), int(b * s.ppm)), (int(c * s.ppm), int(d * s.ppm)), 1, -1)
        if r.random() < .5:
            s.im[k > 0] = tint(r, .7, .97, .2)
        lay(s, k, pick(r, 'grid', 'rows', 'plank', 'cols'), r.uniform(.12, .6), grey(r.uniform(120, 215)), None, 1)
        s.box(a, b, c, d, st.site if r.random() < .5 else st.ink, st.fw)
        if r.random() < .6:
            e = r.uniform(.05, .12)
            s.box(a + e, b + e, c - e, d - e, st.site, 1)


def garden(s, st, r, L, box):
    x, y, X, Y = box
    occupied = [(x - .3, y - .3, X + .3, Y + .3)]

    def spot(w, h):
        for _ in range(12):
            a, b = r.uniform(.1, max(.2, s.w - w)), r.uniform(.1, max(.2, s.h - h))
            if all(a + w <= q[0] or a >= q[2] or b + h <= q[1] or b >= q[3] for q in occupied):
                occupied.append((a, b, a + w, b + h))
                return a, b
        return None
    if r.random() < .22:
        w, h = r.uniform(2.2, 4), r.uniform(4, 9)
        if r.random() < .5:
            w, h = h, w
        p = spot(w, h)
        if p:
            a, b = p
            e = r.uniform(.1, .4)
            s.box(a, b, a + w, b + h, st.site, st.fw, None if r.random() < .5 else tint(r, .6, .95, .1))
            blue = None if r.random() < .3 else (int(r.uniform(90, 200)), int(r.uniform(170, 235)), int(r.uniform(215, 255)))
            s.box(a + e, b + e, a + w - e, b + h - e, st.site, st.fw, blue)
            for k in range(int(r.integers(0, 5))):
                if w > h:
                    s.line((a + e + .3 * (k + 1), b + e), (a + e + .3 * (k + 1), b + h - e), st.site, 1)
                else:
                    s.line((a + e, b + e + .3 * (k + 1)), (a + w - e, b + e + .3 * (k + 1)), st.site, 1)
            s.thing('pool', [(a + e, b + e), (a + w - e, b + e), (a + w - e, b + h - e), (a + e, b + h - e)])
    for _ in range(int(r.integers(0, 4)) if r.random() < .3 else 0):
        t = pick(r, 0, 90, 180, 270)
        w, h = (2.2, 5) if t % 180 == 0 else (5, 2.2)
        p = spot(w, h)
        if p:
            if r.random() < .4:
                s.dashed((p[0], p[1]), (p[0] + w, p[1] + h), st.site, 1, .4, .15, True)
                s.dashed((p[0] + w, p[1]), (p[0], p[1] + h), st.site, 1, .4, .15, True)
                s.box(p[0], p[1], p[0] + w, p[1] + h, st.site, 1)
            else:
                s.frame(p[0] + w / 2, p[1] + h / 2, t)
                sy.car(s, r, st)
                s.home()
    for _ in range(int(r.integers(1, 9)) if r.random() < .35 else 0):
        R = r.uniform(.4, 1.7)
        p = spot(R * 1.4, R * 1.4)
        if p:
            s.frame(p[0] + R * .7, p[1] + R * .7)
            sy.tree(s, r, st, R)
            s.home()
    if r.random() < .3:
        c = vivid(r) if r.random() < .4 else grey(r.uniform(60, 180))
        e = r.uniform(.3, 1.6)
        q = [(x - e, y - e), (X + e, y - e * r.uniform(.5, 1.5)), (X + e, Y + e), (x - e, Y + e)]
        for a, b in zip(q, q[1:] + q[:1]):
            s.dashed(a, b, c, max(1, st.fw), .5, .12, r.random() < .7)
    if r.random() < .16:
        # A garden wall or fence: thin double line, not part of the house.
        c = st.site
        e, t = r.uniform(.6, 1.8), r.uniform(.06, .15)
        a, b, c2, d = max(.1, x - e), max(.1, y - e), min(s.w - .1, X + e), min(s.h - .1, Y + e)
        s.box(a, b, c2, d, c, 1)
        s.box(a + t, b + t, c2 - t, d - t, c, 1)


def dimensions(s, st, r, runs, box, path):
    x, y, X, Y = box
    faces = {'h': [], 'v': []}

    def crossing(axis, at):
        out = []
        for run in runs:
            if run['axis'] == axis and run['lo'] - .01 <= at <= run['hi'] + .01:
                if r.random() < .06:
                    continue
                out += [run['line'] - run['t'] / 2, run['line'] + run['t'] / 2]
        out = sorted(out)
        return [v for i, v in enumerate(out) if i == 0 or v - out[i - 1] > .03]
    inside = r.random()
    if inside < .72:
        for _ in range(int(r.integers(1, 5))):
            vertical = r.random() < .5
            at = r.uniform(x + .4, X - .4) if vertical else r.uniform(y + .4, Y - .4)
            stops = crossing('h' if vertical else 'v', at)
            if r.random() < .3 and len(stops) > 4:
                i = r.integers(0, len(stops) - 3)
                stops = stops[i:i + int(r.integers(2, 5))]
            notes.chain(s, st, r, at, stops, vertical, path)
    if r.random() < .7:
        for side in range(4):
            if r.random() < .35:
                continue
            vertical = side >= 2
            low = side % 2 == 0
            edge = (x if low else X) if vertical else (y if low else Y)
            out = -1 if low else 1
            step = r.uniform(.4, .8)
            at = edge + out * step * r.uniform(.8, 1.6)
            jambs, axis = [], []
            for run in runs:
                if run['axis'] == ('v' if vertical else 'h') and run['out'] and abs(run['line'] - edge) < 2.5:
                    jambs += [run['lo'], run['hi']] + [v for o in run['open'] for v in (o['lo'], o['hi'])]
                if run['axis'] == ('h' if vertical else 'v'):
                    axis += [run['line'] - run['t'] / 2, run['line'] + run['t'] / 2] if r.random() < .5 else [run['line']]
            a, b = (y, Y) if vertical else (x, X)
            sets = [sorted({round(v, 2) for v in q if a - .3 <= v <= b + .3}) for q in (jambs, axis)] + [[a, b]]
            for stops in sets[int(r.integers(0, 3)):]:
                stops = [v for i, v in enumerate(stops) if i == 0 or v - stops[i - 1] > .06]
                limit = s.w if vertical else s.h
                if .15 < at < limit - .15:
                    notes.chain(s, st, r, at, stops, vertical, path, -1, -out * step * .5 if r.random() < .6 else 0)
                at += out * step


def loose(s, r, box, te):
    """Walls off the grid: garden walls, slanted and curved ones."""
    x, y, X, Y = box
    out = []

    def bar(ax, ay, bx, by, t):
        L = math.hypot(bx - ax, by - ay)
        if L < .05:
            return
        nx, ny = -(by - ay) / L * t / 2, (bx - ax) / L * t / 2
        out.append(dict(poly=[(ax + nx, ay + ny), (bx + nx, by + ny), (bx - nx, by - ny), (ax - nx, ay - ny)], thin=t < .14, look=0))
    if r.random() < .15:
        t, e = r.uniform(.1, .3), r.uniform(.5, 3)
        a, b, c, d = max(.15, x - e), max(.15, y - e), min(s.w - .15, X + e), min(s.h - .15, Y + e)
        q = [(a, b), (c, b), (c, d), (a, d), (a, b)]
        for p0, p1 in zip(q, q[1:]):
            if r.random() < .7:
                f0, f1 = (0, 1) if r.random() < .6 else sorted(r.uniform(0, 1, 2))
                bar(p0[0] + (p1[0] - p0[0]) * f0, p0[1] + (p1[1] - p0[1]) * f0, p0[0] + (p1[0] - p0[0]) * f1, p0[1] + (p1[1] - p0[1]) * f1, t)
    if r.random() < .14:
        for _ in range(int(r.integers(1, 4))):
            a, L, t = r.uniform(0, 6.28), r.uniform(1, 5), pick(r, r.uniform(.08, .2), te)
            cx, cy = r.uniform(x, X), r.uniform(y, Y)
            bar(cx, cy, cx + L * math.cos(a), cy + L * math.sin(a), t)
    if r.random() < .10:
        R, a0, a1, t = r.uniform(1.2, 9), r.uniform(0, 6.28), r.uniform(.6, 2.6), r.uniform(.1, .35)
        cx, cy = r.uniform(x - 2, X + 2), r.uniform(y - 2, Y + 2)
        n = max(5, int(R * a1 / .35))
        p = [(cx + R * math.cos(a0 + a1 * i / n), cy + R * math.sin(a0 + a1 * i / n)) for i in range(n + 1)]
        for q0, q1 in zip(p, p[1:]):
            bar(*q0, *q1, t)
    return out


def site(s, st, r, L, box, te, path, words):
    """A house on its plot: walls that run out into the garden, paving, beds, a pergola, steps, and all the writing that goes with them."""
    x, y, X, Y = box
    out, w, h = [], s.w, s.h
    near = dict(W=x, N=y, E=w - X, S=h - Y)

    def bar(ax, ay, bx, by, t):
        L_ = math.hypot(bx - ax, by - ay)
        if L_ < .2:
            return
        nx, ny = -(by - ay) / L_ * t / 2, (bx - ax) / L_ * t / 2
        ux, uy = (bx - ax) / L_ * t / 2, (by - ay) / L_ * t / 2
        out.append(dict(poly=[(ax + nx - ux, ay + ny - uy), (bx + nx + ux, by + ny + uy), (bx - nx + ux, by - ny + uy), (ax - nx - ux, ay - ny - uy)], thin=t < .14, look=0))
    e = {k: max(.12, v * r.uniform(.04, .5)) if v > 1.5 else .12 for k, v in near.items()}
    a, b, c, d = e['W'], e['N'], w - e['E'], h - e['S']
    t = r.uniform(.12, .3)
    full = r.random() < .55
    sides = dict(N=((a, b), (c, b)), E=((c, b), (c, d)), S=((c, d), (a, d)), W=((a, d), (a, b)))
    for k, (p0, p1) in sides.items():
        if r.random() < (.85 if full else .4):
            gates = [0, 1]
            if r.random() < .35:
                g = r.uniform(.2, .7)
                gates = [0, g, min(1, g + r.uniform(.08, .3)), 1]
            for f0, f1 in zip(gates[::2], gates[1::2]):
                bar(p0[0] + (p1[0] - p0[0]) * f0, p0[1] + (p1[1] - p0[1]) * f0, p0[0] + (p1[0] - p0[0]) * f1, p0[1] + (p1[1] - p0[1]) * f1, t)
    # Walls from the house to the edge of the plot.
    for _ in range(int(r.integers(0, 4))):
        k = pick(r, 'W', 'N', 'E', 'S')
        if near[k] < 1.5:
            continue
        f = r.uniform(.3, 1)
        if k in 'WE':
            v = pick(r, y, Y, r.uniform(y, Y))
            bar(x if k == 'W' else X, v, (x + (a - x) * f) if k == 'W' else (X + (c - X) * f), v, pick(r, t, te))
        else:
            u = pick(r, x, X, r.uniform(x, X))
            bar(u, y if k == 'N' else Y, u, (y + (b - y) * f) if k == 'N' else (Y + (d - Y) * f), pick(r, t, te))
    m = np.ones((s.H, s.W), np.uint8)
    for k, v in near.items():
        if v < 1.6:
            continue
        # What lies on this side of the house.
        zone = dict(W=(a, y, x, Y), E=(X, y, c, Y), N=(a, b, c, y), S=(a, Y, c, d))[k]
        for _ in range(int(r.integers(0, 4))):
            q = sorted(r.uniform(zone[0], zone[2], 2)) + sorted(r.uniform(zone[1], zone[3], 2))
            if q[1] - q[0] < .5 or q[3] - q[2] < .5:
                continue
            kind = r.integers(6)
            s.home()
            if kind < 2:
                z = np.zeros_like(m)
                cv2.rectangle(z, (int(q[0] * s.ppm), int(q[2] * s.ppm)), (int(q[1] * s.ppm), int(q[3] * s.ppm)), 1, -1)
                if r.random() < .5:
                    s.im[z > 0] = tint(r, .6, .95, .25) if st.kind != 'cad' or r.random() < .4 else grey(r.uniform(195, 245))
                lay(s, z, pick(r, 'grid', 'rows', 'cols', 'dots', 'brick', 'diag', 'plank'), r.uniform(.1, .6), grey(r.uniform(110, 225)), None, 1, r.random() < .3)
                s.box(q[0], q[2], q[1], q[3], st.site, st.fw)
            elif kind == 2:
                # A pergola: beams side by side on posts.
                wide = q[1] - q[0] > q[3] - q[2]
                n = max(3, int((q[1] - q[0] if wide else q[3] - q[2]) / r.uniform(.3, 1.2)))
                g = r.uniform(.05, .14)
                s.box(q[0], q[2], q[1], q[3], st.site, 1)
                for i in range(n):
                    f = (i + .5) / n
                    p = [(q[0] + (q[1] - q[0]) * f, q[2]), (q[0] + (q[1] - q[0]) * f, q[3])] if wide else [(q[0], q[2] + (q[3] - q[2]) * f), (q[1], q[2] + (q[3] - q[2]) * f)]
                    for o in (-g / 2, g / 2):
                        z0, z1 = [(u + o, v_) if wide else (u, v_ + o) for u, v_ in p]
                        s.dashed(z0, z1, st.site, 1, .2, .1) if r.random() < .3 else s.line(z0, z1, st.site, 1)
                if r.random() < .6:
                    z = r.uniform(.12, .3)
                    for u in (q[0], q[1] - z):
                        for v_ in (q[2], q[3] - z):
                            out.append(dict(poly=[(u, v_), (u + z, v_), (u + z, v_ + z), (u, v_ + z)], thin=False, look=0))
            elif kind == 3:
                # Stepping stones or steps.
                n = int(r.integers(2, 9))
                wide = q[1] - q[0] > q[3] - q[2]
                g = r.uniform(.0, .3)
                for i in range(n):
                    f0, f1 = (i + g / 2) / n, (i + 1 - g / 2) / n
                    s.box(*((q[0] + (q[1] - q[0]) * f0, q[2], q[0] + (q[1] - q[0]) * f1, q[3]) if wide else (q[0], q[2] + (q[3] - q[2]) * f0, q[1], q[2] + (q[3] - q[2]) * f1)), st.site, 1)
            elif kind == 4:
                for o in (0, r.uniform(.04, .12)):
                    s.box(q[0] + o, q[2] + o, q[1] - o, q[3] - o, st.site, 1)
            else:
                R = min(q[1] - q[0], q[3] - q[2]) / 2
                s.oval((q[0] + q[1]) / 2, (q[2] + q[3]) / 2, R, R, st.site, 1)
        for _ in range(int(r.integers(0, 6))):
            u, v_ = r.uniform(zone[0], zone[2]), r.uniform(zone[1], zone[3])
            g = r.random()
            if g < .4:
                notes.label(s, st, r, pick(r, 'garden', 'garden', 'pool', 'terrace', 'garage', 'well'), u, v_, r.uniform(8, 200), words, st.lang)
            elif g < .65:
                notes.level(s, st, r, u, v_, path)
            elif g < .85:
                notes.leader(s, st, r, u, v_, words, st.lang)
            else:
                notes.chain(s, st, r, v_ if r.random() < .5 else u, sorted(r.uniform(*((zone[0], zone[2]) if r.random() < .5 else (zone[1], zone[3])), int(r.integers(2, 6)))), bool(r.random() < .5), path)
    return out


def hole(s, st, r, x, y, X, Y):
    """The sign for an opening in the floor: a black wedge along two of its edges, a cross, or both."""
    how = r.random()
    if how < .72:
        e, f = float(r.uniform(.1, .42)), float(r.uniform(.1, .42))
        if r.random() < .5:
            x, X, e = X, x, -e
        if r.random() < .5:
            y, Y, f = Y, y, -f
        shade = st.ink if r.random() < .7 else tuple(int(v) for v in r.integers(20, 120, 1).repeat(3))
        s.poly([(x, y), (X, y), (x + e, y + f), (x, Y)], st.ink, 1, shade)
    if how > .6:
        for a, b in (((x, y), (X, Y)), ((x, Y), (X, y))):
            if r.random() < .5:
                s.line(a, b, st.furn, 1)
            else:
                s.dashed(a, b, st.furn, 1, r.uniform(.1, .3), r.uniform(.06, .15))


def compose(r):
    ppm = math.exp(r.uniform(math.log(33), math.log(95)))
    L = Layout(r)
    left, top, right, low = (float(r.uniform(.5, 4.2)) for _ in range(4))
    plot = r.random() < .32
    if plot:
        left, top, right, low = (float(v if r.random() < .4 else r.uniform(2, 11)) for v in (left, top, right, low))
    w, h = L.W + left + right, L.H + top + low
    ppm = min(ppm, math.sqrt(3.4e6 / (w * h)))
    st = Style(r, ppm)
    s = Sheet(w, h, ppm, st.paper)
    L.xs, L.ys = L.xs + left, L.ys + top
    move = lambda q: (q[0] + left, q[1] + top, q[2] + left, q[3] + top)
    L.rects = {k: move(q) for k, q in L.rects.items()}
    L.terraces = [move(q) for q in L.terraces]
    te, ti = float(r.uniform(.18, .46)), float(r.uniform(.07, .2))
    ti = min(ti, te)
    runs = L.runs(L.spans())
    varied = r.random() < .13
    for run in runs:
        run['t'] = te if run['out'] else (te * r.uniform(.7, 1) if r.random() < .12 else ti)
        run['look'] = int(r.integers(0, 3)) if varied else 0
    openings(r, L, runs, te, ti)
    path = notes.face(r, 'en' if st.lang != 'he' or r.random() < .7 else 'he')
    words = notes.face(r, st.lang)
    box = (left, top, left + L.W, top + L.H)
    surroundings(s, st, r, L, box, path)
    if r.random() < .8:
        garden(s, st, r, L, box)
    fences = site(s, st, r, L, box, te, path, words) if plot else []
    # Floors.
    group = {k: k for k in L.rects}
    for pair in L.gone:
        a, b = sorted(pair)
        if a in group and b in group:
            old, new = group[b], group[a]
            group = {k: new if g == old else g for k, g in group.items()}
    parts = rooms_of(L, runs, te)
    ms = []
    for k, q, walls, glass in parts:
        m = Room(k, q, walls, glass, [])
        m.kind = use(r, m)
        ms.append(m)
    seed = int(r.integers(1 << 30))
    for m in ms:
        x, y, X, Y = L.rects[m.k]
        poly = [(x, y), (X, y), (X, Y), (x, Y)]
        paint_floor(s, st, poly, np.random.default_rng(seed + group[m.k]), m.kind in ('bath', 'wc', 'laundry'))
        s.mark('inside', poly)
    # Doors come before furniture, which has to keep clear of them.
    solid = pieces(runs)
    extra = []
    if r.random() < .16:
        for _ in range(int(r.integers(1, 6))):
            c = r.uniform(.2, .5)
            run = runs[r.integers(len(runs))]
            u, v = pick(r, run['lo'], run['hi']), run['line']
            if r.random() < .3:
                u, v = r.uniform(box[0], box[2]), r.uniform(box[1], box[3])
            elif run['axis'] == 'v':
                u, v = v, u
            extra.append(dict(poly=[(u - c / 2, v - c / 2), (u + c / 2, v - c / 2), (u + c / 2, v + c / 2), (u - c / 2, v + c / 2)], thin=False, look=0 if r.random() < .7 else 1))
    extra += loose(s, r, box, te) + fences
    if r.random() < .12:
        # Cladding or insulation drawn as another line outside the wall.
        e = r.uniform(.03, .12)
        for q in solid:
            run = q['run']
            if run['out']:
                sign = -1 if run['spans'][0][4] < 0 else 1
                v = run['line'] + sign * (run['t'] / 2 + e)
                s.line((q['lo'], v), (q['hi'], v), st.ink, 1) if run['axis'] == 'h' else s.line((v, q['lo']), (v, q['hi']), st.ink, 1)
    paint_walls(s, st, solid + extra, r)
    swings = []
    for run in runs:
        for o in run['open']:
            t = run['t'] - (st.ww * 1.2 / ppm if st.edge is not None else 0)
            if o['kind'] == 'window':
                window(s, st, r, run, o['lo'], o['hi'], run['t'])
                continue
            side = None
            if o.get('front') and r.random() < .7:
                sp = o['span']
                side = 1 if sp[4] < 0 else -1
                side = side if run['axis'] == 'h' else -side
            got = door(s, st, r, run, o['lo'], o['hi'], max(.05, t), o['kind'], side)
            swings += got
            # Keep both sides of any door clear.
            c, a, b = run['line'], o['lo'], o['hi']
            swings.append((a, c - .5, b, c + .5) if run['axis'] == 'h' else (c - .5, a, c + .5, b))
    for m in ms:
        m.busy = [q for q in swings if q[0] < m.X and q[2] > m.x and q[1] < m.Y and q[3] > m.y]
    flight = r.random() < .62
    for i in r.permutation(len(ms)):
        m = ms[i]
        if flight and 4 < m.area and stairs(s, r, st, m, path):
            flight = r.random() < .12
            if m.area < 9:
                m.kind = 'stairs'
        if r.random() < (.86 if st.kind != 'cad' else .74):
            furnish(s, r, st, m, path)
    names = r.random() < .8
    for m in ms:
        kind = m.kind if m.kind != 'none' else pick(r, 'bed', 'living', 'storage', 'gym', 'safe', 'tech', 'void', 'void', 'office')
        if kind == 'void' and r.random() < .85 or m.area < 5 and r.random() < .03:
            hole(s, st, r, m.x, m.y, m.X, m.Y)
        if names and r.random() < .9 and m.area > 1.5:
            notes.label(s, st, r, kind, (m.x + m.X) / 2 + r.uniform(-.2, .2) * m.w, (m.y + m.Y) / 2 + r.uniform(-.25, .25) * m.h, m.area, words, st.lang)
        if r.random() < .08:
            notes.level(s, st, r, r.uniform(m.x + .2, m.X), r.uniform(m.y + .2, m.Y), path)
    for a, b, c, d in L.terraces:
        if names:
            notes.label(s, st, r, pick(r, 'terrace', 'terrace', 'garden', 'well'), (a + c) / 2, (b + d) / 2, (c - a) * (d - b), words, st.lang)
    if r.random() < .8:
        dimensions(s, st, r, runs, box, path)
    if r.random() < .14:
        notes.axes(s, st, r, L.xs, L.ys, (box[0] - r.uniform(.4, 2), box[1] - r.uniform(.4, 2), box[2] + r.uniform(.4, 2), box[3] + r.uniform(.4, 2)), path)
    for _ in range(int(r.integers(1, 5)) if r.random() < .3 else 0):
        a, b = r.uniform(0, w - 1), r.uniform(0, h - 1)
        c, d = min(w, a + r.uniform(.8, 7)), min(h, b + r.uniform(.8, 7))
        for p0, p1 in (((a, b), (c, b)), ((c, b), (c, d)), ((c, d), (a, d)), ((a, d), (a, b))):
            s.dashed(p0, p1, st.furn, 1, r.uniform(.1, .3), r.uniform(.06, .15))
    for _ in range(int(r.integers(1, 9)) if r.random() < .45 else 0):
        notes.leader(s, st, r, r.uniform(0, w), r.uniform(0, h), words, st.lang)
    for _ in range(int(r.integers(1, 4)) if r.random() < .25 else 0):
        notes.section(s, st, r, r.uniform(0, w), r.uniform(0, h), path)
    if r.random() < .12:
        notes.north(s, st, r, r.uniform(.8, w - .8), pick(r, .9, h - .9), path)
    if r.random() < .3:
        t = notes.TITLES[st.lang]
        s.text(notes.visual(t[r.integers(len(t))]), w / 2 + r.uniform(-2, 2), pick(r, .5, h - .5), r.uniform(.25, .5), words, st.word, 0, 'word')
        if r.random() < .6:
            s.text(pick(r, '1:100', '1 : 100', '1:50', 'SCALE 1:100', '1:200', 'M 1:100'), w / 2, h - .15, .2, path, st.word, 0, 'number')
    if r.random() < .14:
        a, b = r.uniform(2, 5), r.uniform(1, 5)
        notes.title_block(s, st, r, pick(r, 0, w - a), pick(r, 0, h - b), a, b, words, st.lang)
    # What a perfect reader would find, for tests.
    s.truth = dict(rooms=[dict(box=[float(v) for v in L.rects[m.k]], group=int(group[m.k]) if not isinstance(group[m.k], tuple) else str(group[m.k]), kind=m.kind) for m in ms],
                   doors=[(run, o) for run in runs for o in run['open']], runs=runs, named=names, kind=st.kind, wall=st.wall_mode)
    if st.kind == 'blueprint':
        back = np.array(pick(r, (25, 60, 140), (10, 40, 90), (20, 20, 25), (30, 80, 120)), np.float32)
        g = s.im.astype(np.float32).mean(2, keepdims=True) / 255
        s.im = (back * g + np.array((240, 245, 255), np.float32) * (1 - g)).astype(np.uint8)
    return s
