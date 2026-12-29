"""Furniture and fittings: what stands where in a room."""
import math
import symbols as sy
from openings import spiral, straight, turned
from style import pick

SIDES = ('N', 'S', 'W', 'E')


class Room:
    """A rectangle of clear floor with its walls. `walls[side]` lists solid stretches, `glass[side]` windows."""

    def __init__(self, k, box, walls, glass, busy):
        self.k, self.box, self.walls, self.glass, self.busy = k, box, walls, glass, list(busy)
        self.x, self.y, self.X, self.Y = box
        self.w, self.h = self.X - self.x, self.Y - self.y
        self.area = self.w * self.h
        self.kind = None

    def rect(self, side, u, w, d, off=0.0):
        a, b = u - w / 2, u + w / 2
        if side == 'N':
            return a, self.y + off, b, self.y + off + d
        if side == 'S':
            return a, self.Y - off - d, b, self.Y - off
        if side == 'W':
            return self.x + off, a, self.x + off + d, b
        return self.X - off - d, a, self.X - off, b

    def free(self, q, pad=.02):
        x, y, X, Y = q
        if x < self.x - .02 or y < self.y - .02 or X > self.X + .02 or Y > self.Y + .02:
            return False
        return all(X <= b[0] + pad or x >= b[2] - pad or Y <= b[1] + pad or y >= b[3] - pad for b in self.busy)

    def frame(self, s, side, u, off=0.0):
        if side == 'N':
            return s.frame(u, self.y + off, 0)
        if side == 'S':
            return s.frame(u, self.Y - off, 180)
        if side == 'W':
            return s.frame(self.x + off, u, -90)
        return s.frame(self.X - off, u, 90)

    def spots(self, r, w, d, glass=False, sides=SIDES, corner=None, off=0.0):
        """Places along the walls where a w × d piece fits, in random order."""
        out = []
        for side in sides:
            for lo, hi in self.walls[side] + (self.glass[side] if glass else []):
                if hi - lo < w - .01:
                    continue
                us = [lo + w / 2, hi - w / 2, r.uniform(lo + w / 2, hi - w / 2) if hi - lo > w else lo + w / 2, (lo + hi) / 2]
                if corner is True:
                    us = us[:2]
                if corner is False:
                    us = us[2:]
                for u in us:
                    if self.free(self.rect(side, u, w, d, off)):
                        out.append((side, u))
        return [out[i] for i in r.permutation(len(out))]

    def put(self, s, r, w, d, draw, glass=False, sides=SIDES, corner=None, room=0.0, off=0.0):
        """Draw a piece against a wall if there is a place for it. `room` keeps space in front."""
        for side, u in self.spots(r, w, d + room, glass, sides, corner, off):
            self.frame(s, side, u, off)
            draw()
            s.home()
            self.busy.append(self.rect(side, u, w, d + room * .5, off))
            return side, u
        return None


def bathroom(s, r, st, m):
    seq = ['toilet', 'basin']
    if m.area > 2.6:
        seq.insert(0, pick(r, 'bath', 'shower', 'shower'))
    if m.area > 6:
        seq += ['shower' if seq[0] == 'bath' else 'bath']
    if m.area > 8:
        seq += ['basin']
    for k in seq:
        if k == 'toilet':
            m.put(s, r, .8, .68, lambda: sy.toilet(s, r, st), True, room=.25)
        elif k == 'basin':
            w = r.uniform(.45, 1.4) if m.area > 3 else r.uniform(.35, .7)
            m.put(s, r, w, .52, lambda: sy.basin(s, r, st, w), True, room=.2)
        elif k == 'bath':
            m.put(s, r, 1.8, .85, lambda: sy.bath(s, r, st), True, corner=True)
        else:
            w, d = r.uniform(.8, 1.6), r.uniform(.8, 1.05)
            m.put(s, r, w, d, lambda: sy.shower(s, r, st, w, d), True, corner=True)
    if r.random() < .12:
        m.put(s, r, .65, .65, lambda: sy.washer(s, r, st, .6))


def kitchen(s, r, st, m):
    d = r.uniform(.58, .66)
    best = None
    for side in SIDES:
        for lo, hi in join(m.walls[side], m.glass[side]):
            if hi - lo > 1.8 and (best is None or hi - lo > best[2] - best[1]):
                best = (side, lo, hi)
    if not best:
        return
    side, lo, hi = best
    L = min(hi - lo, r.uniform(2.4, 5.2))
    if r.random() < .5:
        lo = hi - L
    else:
        hi = lo + L
    if not m.free(m.rect(side, (lo + hi) / 2, L, d)):
        return
    things, u = [], -L / 2 + r.uniform(.45, .8)
    order = [['sink', 'hob', 'fridge'], ['fridge', 'sink', 'hob'], ['hob', 'sink', 'dish'], ['fridge', 'hob', 'sink'], ['sink', 'dish', 'hob', 'fridge'], ['sink', 'hob']][r.integers(6)]
    isle = min(m.w, m.h) > 3.3 and r.random() < .5
    for k in order:
        if isle and k == 'hob' and r.random() < .5:
            continue
        if u + .45 > L / 2:
            break
        things.append((k, u))
        u += r.uniform(.8, 1.5)
    m.frame(s, side, (lo + hi) / 2)
    sy.counter(s, r, st, -L / 2, L / 2, d, things)
    s.home()
    m.busy.append(m.rect(side, (lo + hi) / 2, L, d + .5))
    # A return along the neighbouring wall.
    if r.random() < .5:
        first = side in 'NW'
        for other in ('W', 'E') if side in 'NS' else ('N', 'S'):
            for a, b in join(m.walls[other], m.glass[other]):
                e = min(b - a, r.uniform(1.2, 3)) - d
                if e < .7:
                    continue
                near = a if first else b
                corner_lo = (m.y if side in 'NS' else m.x) if first else (m.Y if side in 'NS' else m.X)
                if abs(near - corner_lo) > .3:
                    continue
                c = near + (d + e / 2) * (1 if first else -1)
                q = m.rect(other, c, e, d)
                if any(q[2] > b_[0] + .02 and q[0] < b_[2] - .02 and q[3] > b_[1] + .02 and q[1] < b_[3] - .02 for b_ in m.busy[:-1]):
                    continue
                m.frame(s, other, c)
                sy.counter(s, r, st, -e / 2, e / 2, d, [(pick(r, 'sink', 'hob', 'fridge'), 0)] if e > 1 and r.random() < .5 else [], r.random() < .2)
                s.home()
                m.busy.append(m.rect(other, c, e, d + .4))
                break
            else:
                continue
            break
    if isle:
        w, e = r.uniform(1.5, 3), r.uniform(.7, 1.2)
        off = d + r.uniform(.95, 1.3)
        u = (lo + hi) / 2 + r.uniform(-.3, .3)
        if m.free(m.rect(side, u, w, e + .5, off), .0) or m.free(m.rect(side, u, w, e + .3, off + .3), .0):
            m.frame(s, side, u, off)
            sy.island(s, r, st, w, e, r.random() < .8, pick(r, None, 'hob', 'sink'))
            s.home()
            m.busy.append(m.rect(side, u, w, e + .5, off))


def join(a, b):
    out = []
    for lo, hi in sorted(a + b):
        if out and lo - out[-1][1] < .05:
            out[-1] = (out[-1][0], max(hi, out[-1][1]))
        else:
            out.append((lo, hi))
    return out


def bedroom(s, r, st, m):
    if min(m.w, m.h) < 2.1:
        return
    big = m.area > 9.5
    w = pick(r, 1.4, 1.6, 1.8) if big else pick(r, .8, .9, .9, 1.2)
    m.put(s, r, w + (1.0 if big else .1), 2.1, lambda: sy.bed(s, r, st, w), r.random() < .3, corner=False if big else None)
    if not big and r.random() < .3:
        m.put(s, r, w + .1, 2.1, lambda: sy.bed(s, r, st, w))
    if r.random() < .8:
        for L in (r.uniform(1.6, 3.4), r.uniform(1, 1.6)):
            if m.put(s, r, L, .62, lambda: sy.closet(s, r, st, L), room=.4):
                break
    if r.random() < .45:
        m.put(s, r, 1.4, .6, lambda: sy.desk(s, r, st, 1.35), True, room=.5)
    if r.random() < .2:
        m.put(s, r, 1.1, .45, lambda: sy.media(s, r, st, 1.1))


def living(s, r, st, m, dining=True):
    L = r.uniform(1.8, 3.0)
    got = m.put(s, r, L, 1.0, lambda: sy.sofa(s, r, st, L), True, off=pick(r, 0, .05, .3), room=.6)
    if got:
        side, u = got
        opp = dict(N='S', S='N', W='E', E='W')[side]
        a = r.uniform(.7, 1.3)
        q = m.rect(side, u, a, .6, 1.35)
        if m.free(q, .3):
            m.frame(s, side, u, 1.35)
            sy.coffee(s, r, st, a, r.uniform(.5, .8))
            s.home()
        if r.random() < .7:
            m.put(s, r, 1.8, .5, lambda: sy.media(s, r, st, 1.7), sides=(opp,))
        for _ in range(int(r.integers(0, 3))):
            m.put(s, r, .95, .95, lambda: sy.sofa(s, r, st, .85, False), True, off=.1)
    elif r.random() < .8:
        # Seating in the middle of the floor.
        x, y = r.uniform(m.x + 1.4, max(m.x + 1.41, m.X - 1.4)), r.uniform(m.y + 1.4, max(m.y + 1.41, m.Y - 1.4))
        if m.free((x - 1.2, y - .6, x + 1.2, y + .6)):
            s.frame(x, y - .45, pick(r, 0, 180) if m.w > m.h else pick(r, 90, -90))
            sy.sofa(s, r, st, 2.0)
            s.home()
            m.busy.append((x - 1.2, y - 1.2, x + 1.2, y + 1.2))
    if dining:
        for _ in range(6):
            a, b = pick(r, (.9, .9), (1.2, .8), (1.6, .9), (2.0, 1.0), (2.4, 1.0), (1.2, 1.2))
            t = pick(r, 0, 90)
            w, h = (a, b) if t == 0 else (b, a)
            x = r.uniform(m.x + w / 2 + .7, max(m.x + w / 2 + .71, m.X - w / 2 - .7))
            y = r.uniform(m.y + h / 2 + .7, max(m.y + h / 2 + .71, m.Y - h / 2 - .7))
            q = (x - w / 2 - .5, y - h / 2 - .5, x + w / 2 + .5, y + h / 2 + .5)
            if m.free(q):
                s.frame(x, y, t)
                sy.table(s, r, st, a, b)
                s.home()
                m.busy.append(q)
                break
    if r.random() < .15:
        m.put(s, r, 1.5, .5, lambda: sy.fireplace(s, r, st))
    if r.random() < .05:
        m.put(s, r, 1.6, 1.7, lambda: sy.piano(s, r, st))
    if r.random() < .3:
        m.put(s, r, .6, .6, lambda: (s.frame(*s.pt(0, .3)), sy.plant(s, r, st, .3)), corner=True)


def stairs(s, r, st, m, path):
    """A flight that fits the room, along one of its walls. Returns True if one was drawn."""
    kind = pick(r, 'I', 'I', 'L', 'U', 'U', 'S')
    w = r.uniform(.8, 1.2)
    for _ in range(8):
        if kind == 'I':
            L = r.uniform(2.2, 4.6)
            side = pick(r, *SIDES)
            span = m.w if side in 'NS' else m.h
            if span < L:
                kind = pick(r, 'L', 'U')
                continue
            for lo, hi in m.walls[side]:
                if hi - lo < L * .8:
                    continue
                c = min(max((lo + hi) / 2, (m.x if side in 'NS' else m.y) + L / 2), (m.X if side in 'NS' else m.Y) - L / 2)
                q = m.rect(side, c, L, w)
                if m.free(q):
                    m.frame(s, side, c)
                    x, y = s.pt(-L / 2, w / 2)
                    a = math.degrees(s.at[2]) - 90
                    if r.random() < .5:
                        x, y = s.pt(L / 2, w / 2)
                        a += 180
                    s.frame(x, y, a)
                    straight(s, st, r, w, L, path)
                    s.home()
                    m.busy.append(q)
                    return True
        elif kind == 'S':
            R = r.uniform(.75, 1.05)
            if min(m.w, m.h) > 2 * R + .1:
                x, y = pick(r, m.x + R + .03, m.X - R - .03), pick(r, m.y + R + .03, m.Y - R - .03)
                q = (x - R, y - R, x + R, y + R)
                if m.free(q):
                    s.frame(x, y)
                    spiral(s, st, r, R)
                    s.home()
                    m.busy.append(q)
                    return True
            kind = 'L'
        else:
            W = 2 * w + pick(r, 0, .1, .3, .8) if kind == 'U' else r.uniform(w + 1.0, w + 2.4)
            D = r.uniform(w + 1.3, w + 3.0)
            deg, f = pick(r, 0, 90, 180, 270), pick(r, 1, -1)
            bw, bh = (W, D) if deg % 180 == 0 else (D, W)
            if bw > m.w or bh > m.h:
                w = max(.75, w * .92)
                continue
            left, top = r.random() < .5, r.random() < .5
            x = m.x if left else m.X - bw
            y = m.y if top else m.Y - bh
            q = (x, y, x + bw, y + bh)
            if not m.free(q):
                continue
            # The corner that maps onto the box's lower corner depends on the turn.
            cx, cy = x + bw / 2, y + bh / 2
            a = math.radians(deg)
            u, v = f * W / 2, D / 2
            s.frame(cx - (math.cos(a) * u - math.sin(a) * v), cy - (math.sin(a) * u + math.cos(a) * v), deg, f)
            turned(s, st, r, W, D, w, kind, path)
            s.home()
            m.busy.append(q)
            return True
    return False


def furnish(s, r, st, m, path):
    k = m.kind
    if k in ('bath', 'wc'):
        bathroom(s, r, st, m)
    elif k == 'kitchen':
        kitchen(s, r, st, m)
        if m.area > 14 and r.random() < .7:
            living(s, r, st, m, True)
        elif m.area > 9 and r.random() < .5:
            for _ in range(4):
                x, y = r.uniform(m.x + 1, max(m.x + 1.01, m.X - 1)), r.uniform(m.y + 1, max(m.y + 1.01, m.Y - 1))
                if m.free((x - 1, y - .9, x + 1, y + .9)):
                    s.frame(x, y, pick(r, 0, 90))
                    sy.table(s, r, st, 1.2, .8)
                    s.home()
                    break
    elif k == 'bed':
        bedroom(s, r, st, m)
    elif k == 'living':
        living(s, r, st, m, r.random() < .5)
    elif k == 'dining':
        for _ in range(5):
            x, y = (m.x + m.X) / 2 + r.uniform(-.4, .4), (m.y + m.Y) / 2 + r.uniform(-.4, .4)
            if m.free((x - 1.2, y - 1, x + 1.2, y + 1)):
                s.frame(x, y, pick(r, 0, 90))
                sy.table(s, r, st, r.uniform(1.4, 2.4), r.uniform(.85, 1.1))
                s.home()
                break
    elif k == 'office':
        m.put(s, r, 1.7, .75, lambda: sy.desk(s, r, st, 1.6), True, room=.5)
        if r.random() < .6:
            L = r.uniform(1.2, 2.6)
            m.put(s, r, L, .4, lambda: sy.closet(s, r, st, L, .38))
    elif k == 'laundry':
        for _ in range(int(r.integers(1, 3))):
            m.put(s, r, .66, .66, lambda: sy.washer(s, r, st), True)
        L = r.uniform(.9, 2)
        m.put(s, r, L, .6, lambda: sy.counter(s, r, st, -L / 2, L / 2, .6, [('sink', 0)] if r.random() < .6 else []), True)
    elif k == 'closet':
        for _ in range(int(r.integers(1, 4))):
            L = r.uniform(.9, 2.6)
            m.put(s, r, L, .6, lambda: sy.closet(s, r, st, L), room=.2)
    elif k == 'lift':
        s.frame((m.x + m.X) / 2, m.y)
        sy.lift(s, r, st, m.w, m.h)
        s.home()
    elif k == 'garage':
        n = 2 if min(m.w, m.h) > 5 and r.random() < .6 else 1
        for j in range(n):
            up = m.h > m.w
            x = m.x + m.w * (j + .5) / n if up else (m.x + m.X) / 2
            y = (m.y + m.Y) / 2 if up else m.y + m.h * (j + .5) / n
            if (m.w if up else m.h) / n > 2 and max(m.w, m.h) > 4.9:
                s.frame(x, y, (0 if up else 90) + pick(r, 0, 180))
                sy.car(s, r, st)
                s.home()
    elif k == 'storage' and r.random() < .5:
        L = r.uniform(.8, 2)
        m.put(s, r, L, .4, lambda: sy.closet(s, r, st, L, .4))
