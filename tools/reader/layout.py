"""Rooms on a grid of wall lines, and the runs of wall between them."""
import numpy as np

OUT, TERRACE = -1, -2


def split(r, W, H, target):
    todo, done = [(0.0, 0.0, W, H)], []
    while todo:
        x, y, X, Y = todo.pop()
        w, h = X - x, Y - y
        area, long, short = w * h, max(w, h), min(w, h)
        if long < 2.6 or area < target * r.uniform(.5, 1.8) and long / short < 2.4 or area < 3.2:
            done.append((x, y, X, Y))
            continue
        across = w >= h if r.random() < .88 else w < h
        size = w if across else h
        if size < 2.5:
            across = not across
            size = w if across else h
        if r.random() < .3 and size > 3.4:
            cut = r.uniform(1.15, 2.3)
            cut = cut if r.random() < .5 else size - cut
        else:
            cut = size * r.uniform(.32, .68)
        cut = float(np.clip(cut, 1.1, size - 1.1))
        cut = round(cut, 2)
        if across:
            todo += [(x, y, x + cut, Y), (x + cut, y, X, Y)]
        else:
            todo += [(x, y, X, y + cut), (x, y + cut, X, Y)]
    return done


class Layout:
    """cells[j][i] holds the room of the grid cell, or OUT / TERRACE."""

    def __init__(self, r):
        self.r = r
        W, H = r.uniform(5.5, 19), r.uniform(5.5, 19)
        self.W, self.H = W, H
        rects = split(r, W, H, r.uniform(6, 24) if r.random() < .55 else r.uniform(16, 42))
        self.xs = np.array(sorted({v for q in rects for v in (q[0], q[2])}))
        self.ys = np.array(sorted({v for q in rects for v in (q[1], q[3])}))
        nx, ny = len(self.xs) - 1, len(self.ys) - 1
        self.cells = np.full((ny, nx), OUT, int)
        for k, (x, y, X, Y) in enumerate(rects):
            i0, i1 = np.searchsorted(self.xs, [x, X])
            j0, j1 = np.searchsorted(self.ys, [y, Y])
            self.cells[j0:j1, i0:i1] = k
        self.rects = {k: q for k, q in enumerate(rects)}
        self.terraces = []
        # Step the outline by leaving out rooms on the corners.
        if r.random() < .62 and len(rects) > 4:
            corners = {self.cells[0, 0], self.cells[0, -1], self.cells[-1, 0], self.cells[-1, -1]}
            edge = set(self.cells[0]) | set(self.cells[-1]) | set(self.cells[:, 0]) | set(self.cells[:, -1])
            pool = list(corners) + list(edge if r.random() < .3 else [])
            for k in r.permutation(pool)[:int(r.integers(1, 4))]:
                if k >= 0 and len(self.rects) > 4:
                    deck = r.random() < .35
                    self.cells[self.cells == k] = TERRACE if deck else OUT
                    gone = self.rects.pop(int(k), None)
                    if deck and gone:
                        self.terraces.append(gone)
        # Open plan: some rooms share one space.
        self.open = {}
        if r.random() < .6:
            for _ in range(int(r.integers(1, 4))):
                pairs = list(self.pairs())
                if not pairs:
                    break
                a, b = pairs[r.integers(len(pairs))]
                self.open[frozenset((a, b))] = True
        self.gone = set(self.open)

    def pairs(self):
        c = self.cells
        seen = set()
        for a, b in ((c[:, :-1], c[:, 1:]), (c[:-1], c[1:])):
            for p, q in zip(a.ravel(), b.ravel()):
                if p != q and p >= 0 and q >= 0:
                    seen.add((min(p, q), max(p, q)))
        return sorted((int(a), int(b)) for a, b in seen)

    def spans(self):
        """Wall between two crossings: (axis, line, lo, hi, room before, room after)."""
        c, out = self.cells, []
        ny, nx = c.shape
        for axis, lines, along, get in (
                ('v', self.xs, self.ys, lambda i, j: (c[j, i - 1] if i > 0 else OUT, c[j, i] if i < nx else OUT)),
                ('h', self.ys, self.xs, lambda i, j: (c[i - 1, j] if i > 0 else OUT, c[i, j] if i < ny else OUT))):
            for i, line in enumerate(lines):
                cur = None
                for j in range(len(along) - 1):
                    a, b = (int(v) for v in get(i, j))
                    wall = a != b and not (a < 0 and b < 0) and frozenset((a, b)) not in self.gone
                    if wall and cur and cur[4] == a and cur[5] == b:
                        cur[3] = float(along[j + 1])
                        continue
                    cur = None
                    if wall:
                        cur = [axis, float(line), float(along[j]), float(along[j + 1]), a, b]
                        out.append(cur)
        # A crossing wall ends a span even if the rooms on both sides stay the same: never happens on a grid of rooms.
        return [tuple(s) for s in out]

    def runs(self, spans):
        """Collinear spans of the same kind, joined end to end."""
        def outside(s):
            return s[4] < 0 or s[5] < 0
        out = []
        for s in sorted(spans, key=lambda s: (s[0], s[1], outside(s), s[2])):
            last = out[-1] if out else None
            if last and last['axis'] == s[0] and last['line'] == s[1] and last['out'] == outside(s) and abs(last['hi'] - s[2]) < 1e-6:
                last['hi'] = s[3]
                last['spans'].append(s)
            else:
                out.append(dict(axis=s[0], line=s[1], lo=s[2], hi=s[3], out=outside(s), spans=[s]))
        return out

    def outline(self, k):
        """Cells of a room as rectangles, for filling."""
        js, is_ = np.nonzero(self.cells == k)
        return [(self.xs[i], self.ys[j], self.xs[i + 1], self.ys[j + 1]) for j, i in zip(js, is_)]
