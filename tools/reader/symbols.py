"""Plan symbols. Each one stands with its back to a wall: u runs along the wall, v away from it."""
import math


def _c(r, *options):
    return options[r.integers(len(options))]


def wall_hung(s, r, st):
    """A toilet in front of a concealed cistern: a low wall, a seat in the shape of a U, its hole near the wall."""
    w, t, ink, lw, fill = r.uniform(.34, .40), r.uniform(.12, .22), st.furn, st.fw, st.solid(r)
    d, wide = t + r.uniform(.46, .56), r.uniform(.5, 1.1)
    if r.random() < .85:
        s.box(-wide / 2, 0, wide / 2, t, ink, lw, None)

    def seat(a, b, close):
        q = [(-a, t), (-a, d - b - a)] + [(a * math.cos(math.pi - k * math.pi / 10), d - b - a + a * math.sin(k * math.pi / 10)) for k in range(1, 10)] + [(a, d - b - a), (a, t)]
        if close:
            s.poly(q, ink, lw, fill)
        else:
            s.path(q, ink, lw)
    seat(w / 2, 0, r.random() < .6)
    e = r.uniform(.03, .06)
    if r.random() < .5:
        seat(w / 2 - e, e, False)
    else:
        v = t + (d - t) * r.uniform(.52, .6)
        s.oval(0, v, w / 2 - e, (d - t) / 2 - e, ink, lw)
    if r.random() < .8:
        q = r.uniform(.03, .07)
        s.oval(0, t + r.uniform(.1, .2), q, q * r.uniform(1, 1.6), ink, lw)
    s.thing('toilet', [(-w / 2, 0), (w / 2, 0), (w / 2, d), (-w / 2, d)])
    return w, d


def toilet(s, r, st):
    if r.random() < .34:
        return wall_hung(s, r, st)
    w, d = r.uniform(.34, .42), r.uniform(.52, .72)
    ink, lw, fill = st.furn, st.fw, st.solid(r)
    tank = r.random() < .72
    t = r.uniform(.13, .20) if tank else 0
    if tank:
        s.box(-w / 2 * r.uniform(.95, 1.25), 0, w / 2 * r.uniform(.95, 1.25), t, ink, lw, fill, _c(r, 0, .03))
    cv = t + (d - t) * .5
    ru, rv = w / 2, (d - t) / 2
    kind = r.integers(5)
    if kind == 0:
        s.oval(0, cv, ru, rv, ink, lw, fill)
        s.oval(0, cv + .01, ru * .72, rv * .74, ink, lw)
    elif kind == 1:
        s.oval(0, cv, ru, rv, ink, lw, fill, power=.7)
        s.oval(0, cv + rv * .1, ru * .66, rv * .66, ink, lw)
        s.oval(0, cv - rv * .4, .025, .025, ink, lw)
    elif kind == 2:
        pts = [(-ru, t), (ru, t), (ru, cv)] + [(ru * math.cos(a), cv + rv * math.sin(a)) for a in [k * math.pi / 10 for k in range(1, 10)]] + [(-ru, cv)]
        s.poly(pts, ink, lw, fill)
        s.oval(0, cv + rv * .1, ru * .68, rv * .62, ink, lw)
    elif kind == 3:
        s.box(-ru, t, ru, d, ink, lw, fill, ru * .8)
        s.box(-ru * .7, t + .06, ru * .7, d - .06, ink, lw, None, ru * .55)
    else:
        s.oval(0, cv, ru, rv, ink, lw, fill)
        s.line((-ru * .8, t + .05), (ru * .8, t + .05), ink, lw)
    s.thing('toilet', [(-w / 2, 0), (w / 2, 0), (w / 2, d), (-w / 2, d)])
    return w, d


def basin(s, r, st, w=None, double=False):
    w = w or r.uniform(.4, 1.3)
    d = r.uniform(.36, .56)
    ink, lw, fill = st.furn, st.fw, st.solid(r)
    counter = w > .62 or r.random() < .5
    if counter:
        s.box(-w / 2, 0, w / 2, d, ink, lw, fill, 0)
    n = 2 if double or w > 1.25 and r.random() < .6 else 1
    for k in range(n):
        u = (k - (n - 1) / 2) * w / n if n > 1 else r.uniform(-.1, .1) * (w - .45)
        bw = min(w / n * .8, r.uniform(.36, .56)) / 2
        bd = d * r.uniform(.28, .40)
        kind = r.integers(5)
        if n == 1 and counter and w > .8 and r.random() < .5:
            # At one end of a long top.
            u = _c(r, -1, 1) * (w / 2 - bw - r.uniform(.04, .2))
        if not counter:
            bw, bd = w / 2, d / 2
        v = d / 2
        if kind == 0:
            s.oval(u, v, bw, bd, ink, lw, fill if not counter else None)
        elif kind == 1:
            s.box(u - bw, v - bd, u + bw, v + bd, ink, lw, fill if not counter else None, .04)
            if r.random() < .5:
                s.box(u - bw + .04, v - bd + .05, u + bw - .04, v + bd - .03, ink, lw, None, .03)
        elif kind == 2:
            s.oval(u, v, bw, bd, ink, lw, None, power=.6)
        elif kind == 4:
            s.oval(u, v, bw, bd, ink, lw, fill if not counter else None)
            s.oval(u, v, bw * .86, bd * .82, ink, lw)
        else:
            s.box(u - bw, v - bd, u + bw, v + bd, ink, lw, None)
        # Many are drawn without a drain and a tap.
        bare = r.random() < .3
        if r.random() < .7 and not bare:
            s.oval(u, v, .02, .02, ink, 1)
        if r.random() < .6 and not bare:
            s.line((u, .03), (u, v - bd * .4), ink, lw)
        if r.random() < .25 and not bare:
            s.oval(u, .06, .025, .025, ink, 1)
    s.thing('basin', [(-w / 2, 0), (w / 2, 0), (w / 2, d), (-w / 2, d)])
    return w, d


def bath(s, r, st):
    w, d = r.uniform(1.4, 1.85), r.uniform(.68, .9)
    ink, lw, fill = st.furn, st.fw, st.solid(r)
    if r.random() < .22:
        one = r.random() < .4
        s.oval(0, d / 2 + .05, w / 2, d / 2, ink, lw + one, fill)
        if not one:
            s.oval(0, d / 2 + .05, w / 2 * .88, d / 2 * .8, ink, lw)
        if r.random() < .4:
            s.thing('bath', [(w / 2 * math.cos(a * math.pi / 12), d / 2 + .05 + d / 2 * math.sin(a * math.pi / 12)) for a in range(24)])
            return w, d
    else:
        s.box(-w / 2, 0, w / 2, d, ink, lw, fill)
        a = r.uniform(.05, .09)
        k = r.integers(4)
        if k == 0:
            s.box(-w / 2 + a, a, w / 2 - a, d - a, ink, lw, None, d * .22)
        elif k == 1:
            pts = [(-w / 2 + a, a), (w / 2 - d / 2, a)] + [(w / 2 - d / 2 + (d / 2 - a) * math.cos(t), d / 2 + (d / 2 - a) * math.sin(t))
                                                          for t in [(-90 + q * 18) * math.pi / 180 for q in range(1, 10)]] + [(w / 2 - d / 2, d - a), (-w / 2 + a, d - a)]
            s.poly(pts, ink, lw)
        elif k == 2:
            s.oval(0, d / 2, w / 2 - a, d / 2 - a, ink, lw, None, power=.55)
        else:
            s.box(-w / 2 + a, a, w / 2 - a, d - a, ink, lw, None, .05)
    s.oval(_c(r, -1, 1) * (w / 2 - .22), d / 2, .03, .03, ink, 1)
    s.thing('bath', [(-w / 2, 0), (w / 2, 0), (w / 2, d), (-w / 2, d)])
    return w, d


def shower(s, r, st, w=None, d=None):
    w = w or r.uniform(.75, 1.5)
    d = d or r.uniform(.75, 1.1)
    ink, lw = st.furn, st.fw
    if r.random() < .3:
        # Nothing but a pane of glass around it, and perhaps a bench.
        g = lw + r.integers(3)
        s.box(-w / 2, 0, w / 2, d, ink, 0, st.solid(r) if r.random() < .5 else None)
        s.path([(-w / 2, 0), (-w / 2, d), (w / 2, d), (w / 2, 0)], st.ink if r.random() < .6 else ink, g)
        if r.random() < .25:
            q = r.uniform(.25, .4)
            s.box(-w / 2 + .06, .04, w / 2 - .06, q, ink, lw)
        if r.random() < .25:
            s.oval(0, d / 2, .05, .05, ink, 1)
        s.thing('shower', [(-w / 2, 0), (w / 2, 0), (w / 2, d), (-w / 2, d)])
        return w, d
    s.box(-w / 2, 0, w / 2, d, ink, lw, st.solid(r))
    k = r.integers(6)
    if k in (0, 1):
        s.line((-w / 2, 0), (w / 2, d), ink, lw)
        s.line((w / 2, 0), (-w / 2, d), ink, lw)
    elif k == 2:
        s.box(-w / 2 + .06, .06, w / 2 - .06, d - .06, ink, lw, None, .05)
    elif k == 3:
        for q in range(1, 5):
            s.line((-w / 2, d * q / 5), (w / 2, d * q / 5), ink, 1)
    elif k == 4:
        s.line((-w / 2, 0), (0, d / 2), ink, 1)
        s.line((w / 2, 0), (0, d / 2), ink, 1)
    s.oval(0 if k != 5 else -w / 4, d / 2, .05, .05, ink, 1)
    if r.random() < .4:
        s.oval(0, .15, .09, .09, ink, lw)
    if r.random() < .5:
        s.line((-w / 2, d), (w / 2 * r.uniform(-.2, 1), d), ink, lw + 1)
    s.thing('shower', [(-w / 2, 0), (w / 2, 0), (w / 2, d), (-w / 2, d)])
    return w, d


def sink(s, r, st, u, v):
    """Kitchen sink set into a counter, around (u,v)."""
    ink, lw = st.furn, st.fw
    w, d = _c(r, .5, .6, .8, .86), r.uniform(.38, .5)
    s.box(u - w / 2, v - d / 2, u + w / 2, v + d / 2, ink, lw, st.solid(r), _c(r, 0, .04))
    n = 2 if w > .7 else 1
    drain = n == 1 and r.random() < .4
    for k in range(n):
        cw = (w - .06) / n
        x = u - w / 2 + .03 + k * cw
        if drain:
            cw *= .58
        s.box(x + .015, v - d / 2 + .06, x + cw - .015, v + d / 2 - .03, ink, lw, None, _c(r, 0, .05))
        s.oval(x + cw / 2, v, .025, .025, ink, 1)
    if drain:
        for q in range(4):
            s.line((u + w * .12 + q * .06, v - d * .3), (u + w * .12 + q * .06, v + d * .35), ink, 1)
    s.line((u, v - d / 2 + .02), (u, v - d * .1), ink, lw)
    s.thing('sink', [(u - w / 2, v - d / 2), (u + w / 2, v - d / 2), (u + w / 2, v + d / 2), (u - w / 2, v + d / 2)])


def hob(s, r, st, u, v):
    ink, lw = st.furn, st.fw
    w, d = _c(r, .56, .58, .6, .75, .9), r.uniform(.46, .54)
    s.box(u - w / 2, v - d / 2, u + w / 2, v + d / 2, ink, lw, st.solid(r) if r.random() < .7 else st.dark(r), _c(r, 0, .02))
    ring = ink if st.last_light else (215, 215, 215)
    five = w > .7
    for a in (-1, 1):
        for b in (-1, 1):
            R = r.uniform(.06, .095)
            x, y = u + a * w * .27, v + b * d * .24
            s.oval(x, y, R, R, ring, lw)
            if r.random() < .5:
                s.oval(x, y, R * .55, R * .55, ring, 1)
            if r.random() < .25:
                s.line((x - R, y), (x + R, y), ring, 1)
                s.line((x, y - R), (x, y + R), ring, 1)
    if five:
        s.oval(u, v, .11, .11, ring, lw)
    s.thing('hob', [(u - w / 2, v - d / 2), (u + w / 2, v - d / 2), (u + w / 2, v + d / 2), (u - w / 2, v + d / 2)])


def fridge(s, r, st, u, w=None, d=.62):
    w = w or r.uniform(.6, .95)
    ink, lw = st.furn, st.fw
    s.box(u - w / 2, 0, u + w / 2, d, ink, lw, st.solid(r))
    k = r.integers(4)
    if k == 0:
        s.line((u - w / 2, 0), (u + w / 2, d), ink, lw)
        s.line((u + w / 2, 0), (u - w / 2, d), ink, lw)
    elif k == 1:
        s.box(u - w / 2 + .04, .04, u + w / 2 - .04, d - .08, ink, lw)
    elif k == 2:
        s.line((u - w / 2, d - .06), (u + w / 2, d - .06), ink, lw)
    else:
        s.line((u - w / 2, d), (u + w / 2, 0), ink, lw)
    s.thing('fridge', [(u - w / 2, 0), (u + w / 2, 0), (u + w / 2, d), (u - w / 2, d)])


def counter(s, r, st, u0, u1, d, fittings=(), closed=False):
    """A run of base units from u0 to u1, with a sink, a hob or a fridge on it."""
    ink, lw = st.furn, st.fw
    s.box(u0, 0, u1, d, ink, lw, st.counter)
    s.thing('counter', [(u0, 0), (u1, 0), (u1, d), (u0, d)])
    if st.units:
        n = max(1, round((u1 - u0) / .6))
        for k in range(1, n):
            u = u0 + (u1 - u0) * k / n
            s.line((u, 0), (u, d), ink, 1)
    if st.uppers:
        s.dashed((u0, d * .58), (u1, d * .58), ink, 1, .08, .05)
    if closed:
        n = max(1, round((u1 - u0) / .6))
        for k in range(n):
            a, b = u0 + (u1 - u0) * k / n, u0 + (u1 - u0) * (k + 1) / n
            s.box(a, 0, b, d, ink, lw)
            s.line((a, 0), (b, d), ink, 1)
            s.line((b, 0), (a, d), ink, 1)
    for k, u in fittings:
        if k == 'sink':
            sink(s, r, st, u, d / 2)
        elif k == 'hob':
            hob(s, r, st, u, d / 2)
        elif k == 'fridge':
            fridge(s, r, st, u, None, d + r.uniform(0, .06))
        elif k == 'dish':
            s.box(u - .3, .01, u + .3, d, ink, lw)
            s.line((u - .3, d - .05), (u + .3, d - .05), ink, 1)


def island(s, r, st, w, d, stools=True, fit=None):
    ink, lw = st.furn, st.fw
    s.box(-w / 2, 0, w / 2, d, ink, lw, st.counter)
    s.thing('counter', [(-w / 2, 0), (w / 2, 0), (w / 2, d), (-w / 2, d)])
    if fit == 'hob':
        hob(s, r, st, r.uniform(-.2, .2) * w, d / 2)
    elif fit == 'sink':
        sink(s, r, st, r.uniform(-.2, .2) * w, d / 2)
    if stools:
        n = max(2, int(w / .6))
        R = r.uniform(.16, .22)
        k = r.integers(3)
        for j in range(n):
            u = -w / 2 + w * (j + .5) / n
            if k == 0:
                s.oval(u, d + R * .7, R, R, ink, lw, st.solid(r))
            elif k == 1:
                s.box(u - R, d - .05, u + R, d + R * 1.7, ink, lw, st.solid(r), .05)
            else:
                s.oval(u, d + R * .6, R, R, ink, lw, st.solid(r))
                s.oval(u, d + R * .6, R * 1.15, R * 1.15, ink, lw, None, 10, 170)


def washer(s, r, st, w=None):
    w = w or r.uniform(.55, .68)
    d = r.uniform(.55, .68)
    ink, lw = st.furn, st.fw
    s.box(-w / 2, 0, w / 2, d, ink, lw, st.solid(r), _c(r, 0, .03))
    R = min(w, d) * r.uniform(.30, .47)
    s.oval(0, d / 2, R, R, ink, lw)
    if r.random() < .5:
        s.oval(0, d / 2, R * .78, R * .78, ink, 1)
    if r.random() < .4:
        s.line((-w / 2, .09), (w / 2, .09), ink, 1)
    s.thing('washer', [(-w / 2, 0), (w / 2, 0), (w / 2, d), (-w / 2, d)])
    return w, d


def bed(s, r, st, w=None):
    w = w or _c(r, .8, .9, 1.0, 1.2, 1.4, 1.6, 1.6, 1.8, 2.0)
    d = r.uniform(1.9, 2.12)
    ink, lw, fill = st.furn, st.fw, st.solid(r)
    head = _c(r, 0, 0, .06, .1)
    if head:
        s.box(-w / 2 - _c(r, 0, .04), 0, w / 2 + _c(r, 0, .04), head, ink, lw, st.solid(r))
    s.box(-w / 2, head, w / 2, d, ink, lw, fill, _c(r, 0, 0, .06))
    n = 2 if w > 1.3 else 1
    pw, ph = w / n * r.uniform(.72, .9), r.uniform(.3, .48)
    for k in range(n):
        u = (k - (n - 1) / 2) * w / n
        s.box(u - pw / 2, head + .06, u + pw / 2, head + .06 + ph, ink, lw, st.solid(r), _c(r, 0, .05, .12))
        if r.random() < .15:
            s.line((u - pw / 2, head + .06), (u + pw / 2, head + .06 + ph), ink, 1)
            s.line((u + pw / 2, head + .06), (u - pw / 2, head + .06 + ph), ink, 1)
    k = r.integers(5)
    e = head + ph + r.uniform(.12, .3)
    if k == 0:
        s.line((-w / 2, e), (w / 2, e), ink, lw)
    elif k == 1:
        s.line((-w / 2, e), (w / 2, e), ink, lw)
        s.line((w / 2, e), (w * .05, e + .4), ink, lw)
        s.line((w * .05, e + .4), (-w / 2, e), ink, lw)
    elif k == 2:
        s.line((-w / 2, e), (w / 2, e + .35), ink, lw)
    elif k == 3:
        s.box(-w / 2, d - .7, w / 2, d - .25, ink, lw, st.solid(r))
        s.line((-w / 2, e), (w / 2, e), ink, lw)
    s.thing('bed', [(-w / 2, 0), (w / 2, 0), (w / 2, d), (-w / 2, d)])
    if n == 2 or r.random() < .4:
        for q in (-1, 1):
            if r.random() < .8:
                a, z = q * (w / 2 + .04), q * (w / 2 + r.uniform(.4, .55))
                s.box(min(a, z), .02, max(a, z), r.uniform(.36, .5), ink, lw, st.solid(r))
                if r.random() < .5:
                    s.oval((a + z) / 2, .22, .1, .1, ink, 1)
    return w, d


def closet(s, r, st, w, d=None):
    d = d or r.uniform(.5, .66)
    ink, lw = st.furn, st.fw
    s.box(-w / 2, 0, w / 2, d, ink, lw, st.wood(r))
    n = max(1, round(w / _c(r, .5, .6, .9, 1.0, 1.2, 9)))
    k = st.closet
    for j in range(n):
        a, b = -w / 2 + w * j / n, -w / 2 + w * (j + 1) / n
        if n > 1:
            s.line((a, 0), (a, d), ink, lw)
        if k == 0:
            s.line((a, 0), (b, d), ink, 1)
            s.line((b, 0), (a, d), ink, 1)
        elif k == 1:
            s.line((a, d), (b, 0), ink, 1)
        elif k == 2:
            m = int((b - a) / .09)
            for q in range(1, m):
                u = a + (b - a) * q / m
                t = r.uniform(-.05, .05)
                s.line((u - t, d * .18), (u + t, d * .82), ink, 1)
    if k == 2:
        s.line((-w / 2, d / 2), (w / 2, d / 2), ink, 1)
    if k == 3:
        s.dashed((-w / 2, d * .5), (w / 2, d * .5), ink, 1, .07, .05)
    if r.random() < .25:
        s.line((-w / 2, d - .04), (w / 2, d - .04), ink, 1)
    s.thing('closet', [(-w / 2, 0), (w / 2, 0), (w / 2, d), (-w / 2, d)])
    return w, d


def sofa(s, r, st, w=None, corner=None):
    w = w or _c(r, .8, .9, 1.6, 1.9, 2.2, 2.6, 3.0)
    d = r.uniform(.78, 1.02)
    ink, lw, fill = st.furn, st.fw, st.solid(r)
    arm, back = r.uniform(.1, .22), r.uniform(.14, .26)
    R = _c(r, 0, .05, .1)
    s.box(-w / 2, 0, w / 2, d, ink, lw, fill, R)
    hull = [(-w / 2, 0), (w / 2, 0), (w / 2, d), (-w / 2, d)]
    if corner is None:
        corner = w > 2 and r.random() < .3
    if corner:
        L = r.uniform(1.4, 2.0)
        q = _c(r, -1, 1)
        a, b = q * (w / 2 - .9), q * w / 2
        s.box(min(a, b), d, max(a, b), L, ink, lw, fill, R)
        hull = [(min(a, b), d), (max(a, b), d), (max(a, b), L), (min(a, b), L)]
        s.thing('sofa', hull)
        hull = [(-w / 2, 0), (w / 2, 0), (w / 2, d), (-w / 2, d)]
    n = max(1, round((w - 2 * arm) / .72))
    k = r.integers(3)
    if k < 2:
        s.line((-w / 2 + arm, back), (w / 2 - arm, back), ink, lw)
        for q in (-1, 1):
            s.line((q * (w / 2 - arm), 0 if k else back), (q * (w / 2 - arm), d), ink, lw)
        for j in range(1, n):
            u = -w / 2 + arm + (w - 2 * arm) * j / n
            s.line((u, back if r.random() < .8 else 0), (u, d), ink, lw)
    else:
        for j in range(n):
            a, b = -w / 2 + arm + (w - 2 * arm) * j / n, -w / 2 + arm + (w - 2 * arm) * (j + 1) / n
            s.box(a + .01, back, b - .01, d - .02, ink, lw, None, .06)
            s.box(a + .02, .03, b - .02, back, ink, lw, None, .04)
    s.thing('sofa', hull)
    return w, d


def coffee(s, r, st, w, d):
    ink, lw = st.furn, st.fw
    k = r.integers(4)
    if k == 0:
        s.oval(0, d / 2, w / 2, d / 2, ink, lw, st.wood(r))
    else:
        s.box(-w / 2, 0, w / 2, d, ink, lw, st.wood(r), _c(r, 0, .06))
        if k == 1:
            s.box(-w / 2 + .05, .05, w / 2 - .05, d - .05, ink, 1)


def chair(s, r, st, u, v, deg, w=.44):
    """Small chair whose back is away from the table."""
    ink, lw = st.furn, st.fw
    a = math.radians(deg)
    c, q = math.cos(a), math.sin(a)
    p = lambda x, y: (u + c * x - q * y, v + q * x + c * y)
    h = w / 2
    k = st.chair
    if k == 0:
        s.poly([p(-h, -h), p(h, -h), p(h, h), p(-h, h)], ink, lw, st.solid(r))
        s.line(p(-h, h * .72), p(h, h * .72), ink, lw)
    elif k == 1:
        s.poly([p(h * math.cos(t), h * math.sin(t)) for t in [i * math.pi / 8 for i in range(16)]], ink, lw, st.solid(r))
        s.path([p(h * 1.12 * math.cos(t), h * 1.12 * math.sin(t)) for t in [math.pi * (.12 + .76 * i / 8) for i in range(9)]], ink, lw)
    elif k == 2:
        s.poly([p(-h, -h), p(h, -h), p(h * .85, h), p(-h * .85, h)], ink, lw, st.solid(r))
    else:
        s.poly([p(-h, -h), p(h, -h), p(h, h * .5), p(h * .7, h), p(-h * .7, h), p(-h, h * .5)], ink, lw, st.solid(r))
        s.path([p(-h * .8, h * .5), p(0, h * .75), p(h * .8, h * .5)], ink, lw)


def table(s, r, st, w, d, seats=True):
    """Dining table centred on the frame, with its chairs. Returns the overall size."""
    ink, lw = st.furn, st.fw
    round_ = abs(w - d) < .25 and r.random() < .7
    gap = r.uniform(.12, .3)
    pts = []
    if seats:
        if round_:
            n = _c(r, 4, 4, 5, 6)
            a0 = r.uniform(0, 90)
            for k in range(n):
                a = math.radians(a0 + 360 * k / n)
                R = w / 2 + gap
                pts.append((R * math.cos(a), R * math.sin(a), math.degrees(a) - 90))
        else:
            n = max(1, int(w / .62))
            for k in range(n):
                u = -w / 2 + w * (k + .5) / n
                pts += [(u, d / 2 + gap, 0), (u, -d / 2 - gap, 180)]
            if r.random() < .5:
                pts += [(w / 2 + gap, 0, -90), (-w / 2 - gap, 0, 90)]
        for u, v, a in pts:
            chair(s, r, st, u, v, a)
    if round_:
        s.oval(0, 0, w / 2, w / 2, ink, lw, st.wood(r))
    elif r.random() < .12:
        s.oval(0, 0, w / 2, d / 2, ink, lw, st.wood(r))
    else:
        s.box(-w / 2, -d / 2, w / 2, d / 2, ink, lw, st.wood(r), _c(r, 0, 0, .06))
    m = gap + .2 if pts else 0
    side = m if not round_ and len(pts) % 2 == 0 and any(abs(v) < .01 for _, v, _ in pts) or round_ else 0
    s.thing('table', [(-w / 2 - side, -d / 2 - m), (w / 2 + side, -d / 2 - m), (w / 2 + side, d / 2 + m), (-w / 2 - side, d / 2 + m)])


def desk(s, r, st, w=None):
    w = w or r.uniform(1.0, 2.0)
    d = r.uniform(.5, .75)
    ink, lw = st.furn, st.fw
    s.box(-w / 2, 0, w / 2, d, ink, lw, st.wood(r))
    if r.random() < .5:
        s.box(-.2, .1, .2, .16, ink, lw)
        if r.random() < .5:
            s.box(-.2, .3, .2, .43, ink, 1)
    chair(s, r, st, r.uniform(-.15, .15), d + .14, 0, .48)
    s.thing('desk', [(-w / 2, 0), (w / 2, 0), (w / 2, d + .3), (-w / 2, d + .3)])
    return w, d + .3


def media(s, r, st, w):
    ink, lw = st.furn, st.fw
    d = r.uniform(.25, .5)
    s.box(-w / 2, 0, w / 2, d, ink, lw, st.wood(r))
    if r.random() < .7:
        s.box(-w * .3, d * .3, w * .3, d * .5, ink, lw, st.dark(r) if r.random() < .5 else None)
    return w, d


def fireplace(s, r, st):
    w, d = r.uniform(1.0, 1.7), r.uniform(.35, .6)
    ink, lw = st.furn, st.fw
    s.box(-w / 2, 0, w / 2, d, ink, lw)
    s.poly([(-w * .3, d), (-w * .22, d * .3), (w * .22, d * .3), (w * .3, d)], ink, lw)
    return w, d


def piano(s, r, st):
    ink, lw = st.furn, st.fw
    s.poly([(-.75, 0), (.75, 0), (.75, .6), (.5, 1.1), (.2, 1.5), (-.35, 1.6), (-.75, 1.3)], ink, lw, st.solid(r))
    s.line((-.75, .22), (.75, .22), ink, lw)
    return 1.5, 1.6


def plant(s, r, st, R):
    ink, lw = st.furn, st.fw
    n = r.integers(5, 11)
    if r.random() < .5:
        s.oval(0, 0, R * .5, R * .5, ink, lw)
    for k in range(n):
        a = 2 * math.pi * k / n + r.uniform(-.2, .2)
        q = R * r.uniform(.7, 1)
        s.line((0, 0), (q * math.cos(a), q * math.sin(a)), ink, 1)
        if n < 8:
            b = a + .25
            s.path([(0, 0), (q * .6 * math.cos(b), q * .6 * math.sin(b)), (q * math.cos(a), q * math.sin(a)), (q * .6 * math.cos(a - .25), q * .6 * math.sin(a - .25))], ink, 1, True)


def lift(s, r, st, w, d):
    ink, lw = st.furn, st.fw
    s.box(-w / 2, 0, w / 2, d, ink, lw)
    if r.random() < .5:
        s.box(-w / 2 + .1, .1, w / 2 - .1, d - .1, ink, lw)
    s.line((-w / 2, 0), (w / 2, d), ink, 1)
    s.line((w / 2, 0), (-w / 2, d), ink, 1)
    s.thing('lift', [(-w / 2, 0), (w / 2, 0), (w / 2, d), (-w / 2, d)])


def car(s, r, st):
    """Centred, nose toward +v."""
    L, w = r.uniform(4.0, 4.9), r.uniform(1.7, 1.95)
    ink, lw, fill = st.site, st.fw, st.solid(r)
    h, q = w / 2, L / 2
    s.box(-h, -q, h, q, ink, lw, fill, r.uniform(.25, .5))
    s.path([(-h * .86, q * .42), (-h * .6, q * .1), (h * .6, q * .1), (h * .86, q * .42)], ink, lw, True)
    s.path([(-h * .8, -q * .72), (-h * .62, -q * .5), (h * .62, -q * .5), (h * .8, -q * .72)], ink, lw, True)
    s.box(-h * .62, -q * .5, h * .62, q * .1, ink, lw)
    if r.random() < .5:
        for a in (-1, 1):
            s.line((a * h * .9, -q * .5), (a * h * .9, q * .3), ink, 1)
            s.poly([(a * h, q * .28), (a * (h + .16), q * .22), (a * (h + .14), q * .16)], ink, lw)
    s.thing('car', [(-h, -q), (h, -q), (h, q), (-h, q)])


def tree(s, r, st, R):
    ink, lw = st.site, 1
    k = st.tree
    fill = st.green if st.green is not None and r.random() < .8 else None
    if k == 0:
        n = int(r.integers(9, 18))
        pts = []
        for i in range(n * 2):
            a = math.pi * i / n
            q = R * (1 if i % 2 else r.uniform(.8, .92))
            pts.append((q * math.cos(a), q * math.sin(a)))
        s.poly(pts, ink, lw, fill)
        for i in range(0, n * 2, 2):
            s.line((0, 0), (pts[i][0] * .8, pts[i][1] * .8), ink, 1)
    elif k == 1:
        s.oval(0, 0, R, R, ink, lw, fill)
        s.oval(0, 0, .06, .06, ink, lw)
        for i in range(int(R * 14)):
            a, q = r.uniform(0, 6.28), R * math.sqrt(r.random())
            s.line((q * math.cos(a), q * math.sin(a)), (q * math.cos(a) + r.uniform(-.12, .12), q * math.sin(a) + r.uniform(-.12, .12)), ink, 1)
    elif k == 2:
        for i in range(int(20 + R * 20)):
            a = r.uniform(0, 6.28)
            q0, q1 = R * r.uniform(0, .5), R * r.uniform(.6, 1)
            s.line((q0 * math.cos(a), q0 * math.sin(a)), (q1 * math.cos(a + .1), q1 * math.sin(a + .1)), ink, 1)
    else:
        n = int(r.integers(6, 12))
        for i in range(n):
            a = 2 * math.pi * i / n
            s.oval(R * .72 * math.cos(a), R * .72 * math.sin(a), R * .34, R * .34, ink, lw, fill, math.degrees(a) - 100, math.degrees(a) + 100)
        s.oval(0, 0, .08, .08, ink, lw)
