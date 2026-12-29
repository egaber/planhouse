"""Lines of writing cut out of random plans, for the network that reads them. Runs without torch.

    python wordart.py <out.png>     shows some of them

One line of text at a time, forty pixels high, dark on light. Hebrew comes from left to right, as the glyphs lie on the paper.
"""
import math
import sys
import time
import unicodedata
import cv2
import numpy as np
import notes
from pen import Sheet
from style import Style, grey, lay, pick, tint
from wear import wear

HEIGHT, WIDTH = 40, 560
HEBREW = 'אבגדהוזחטיךכלםמןנסעףפץצקרשת'
CHARS = '0123456789abcdefghijklmnopqrstuvwxyz' + HEBREW + ' .,:+-=/%()\'"&²±'
INDEX = {c: i + 1 for i, c in enumerate(CHARS)}


def plain(text):
    """Letters without case and accents, or None if something remains that is not in the alphabet."""
    t = text.replace('×', 'x').replace('״', '"').replace('׳', "'").replace('–', '-').replace('°', '').replace('#', '')
    t = ''.join(c for c in unicodedata.normalize('NFD', t) if c == '²' or not unicodedata.combining(c)).lower()
    t = ' '.join(t.split())
    return t if t and all(c in INDEX for c in t) else None


# ---------------------------------------------------------------- pictures
def anything(r, lang):
    """Something that might stand on a plan."""
    q = r.random()
    if q < .40:
        table = notes.ROOMS[lang]
        words = table[list(table)[r.integers(len(table))]]
        return words[r.integers(len(words))]
    if q < .55:
        words = notes.NOTES[lang] + notes.TITLES[lang]
        return words[r.integers(len(words))]
    if q < .80:
        letters = HEBREW if lang == 'he' else 'abcdefghijklmnopqrstuvwxyz'
        some = lambda: ''.join(letters[r.integers(len(letters))] for _ in range(int(r.integers(1, 9))))
        t = ' '.join(some() for _ in range(int(r.integers(1, 4))))
        if lang == 'he':
            return t
        return t.upper() if r.random() < .5 else t.title()
    t = ' '.join(anything(r, lang) for _ in range(2)) if q < .9 else anything(r, lang) + ' ' + str(int(r.integers(1, 200)))
    return t[:34]


def number(r):
    q = r.random()
    if q < .30:
        return str(int(10 ** r.uniform(.8, 3.25)))
    if q < .42:
        return f'{r.uniform(.05, 25):.2f}'.replace('.', pick(r, '.', '.', ','))
    if q < .50:
        return str(int(r.integers(10, 1700)) * 10)
    if q < .58:
        return notes.metres(r, r.uniform(.2, 14), 'ft')[0]
    if q < .68:
        a = r.uniform(-9, 14)
        return f'{a:+.2f}' + (f'={a + r.uniform(5, 90):.2f}' if r.random() < .5 else '')
    if q < .73:
        return f'({r.uniform(1, 99):.2f})'
    if q < .79:
        return pick(r, 'H', 'h', 'R', 'S', 'A', 'TL', 'UK', 'OK') + pick(r, '=', ' = ') + pick(r, str(int(r.integers(10, 400))), f'{r.uniform(.1, 20):.2f}')
    if q < .85:
        return f'{r.uniform(1, 90):.{r.integers(0, 3)}f}' + pick(r, ' m²', 'm2', ' m2', ' sqm', ' ' + notes.visual('מ"ר'), 'm²')
    if q < .90:
        return f'{int(r.integers(10, 400))}/{int(r.integers(10, 400))}'
    if q < .95:
        return pick(r, '1:100', '1:50', '1:200', '1 : 100', '1:20', '1:75')
    return pick(r, f'{r.uniform(.5, 9):.1f}%', str(int(r.integers(1, 40))), f'{int(r.integers(40, 300))}x{int(r.integers(40, 300))}', f'+{int(r.integers(0, 9))}', '±0.00')


def scraps(r):
    """A corner of a sheet full of text, with everything that runs through and beside it."""
    ppm = math.exp(r.uniform(math.log(48), math.log(170)))
    side = 760 / ppm
    w, h = side * r.uniform(.8, 1.3), side * r.uniform(.5, .9)
    st = Style(r, ppm)
    s = Sheet(w, h, ppm, st.paper)
    path, words = notes.face(r, 'en' if st.lang != 'he' or r.random() < .7 else 'he'), notes.face(r, st.lang)
    m = np.ones((s.H, s.W), np.uint8)
    if r.random() < .22:
        lay(s, m, pick(r, 'grid', 'rows', 'cols', 'diag', 'cross', 'dots', 'plank'), r.uniform(.12, .6), grey(r.uniform(120, 225)), None, 1)
    elif r.random() < .15:
        s.im[:] = tint(r, .6, .97, .25)
    for _ in range(int(r.integers(0, 14))):
        a, b = (r.uniform(0, w), r.uniform(0, h)), (r.uniform(0, w), r.uniform(0, h))
        if r.random() < .8:
            b = (a[0], b[1]) if r.random() < .5 else (b[0], a[1])
        c = st.furn if r.random() < .7 else st.ink
        s.dashed(a, b, c, 1, .15, .1) if r.random() < .3 else s.line(a, b, c, st.fw if r.random() < .8 else st.ww)
    y = r.uniform(.12, .3)
    while y < h - .1:
        size, x = r.uniform(.10, .34) * (1 if r.random() < .8 else 1.6), r.uniform(.05, .6)
        while x < w - .2:
            kind = 'number' if r.random() < .5 else 'word'
            t = number(r) if kind == 'number' else notes.visual(anything(r, st.lang))
            face = path if kind == 'number' else words
            long = len(t) * size * .6
            if r.random() < .10:
                u = np.sort(r.uniform(x, min(w - .05, x + r.uniform(.8, 4)), int(r.integers(2, 6))))
                notes.chain(s, st, r, y, [v for i, v in enumerate(u) if i == 0 or v - u[i - 1] > .1], False, path)
                x += 1.5
                continue
            if x + long < w - .03:
                s.text(t, x + long / 2, y, size, face, st.dim if r.random() < .5 else st.word, r.normal(0, .7) if r.random() < .15 else 0, kind,
                       st.paper if r.random() < .12 else None, int(r.random() < .12), r.uniform(0, .3) if r.random() < .08 and st.lang != 'he' else 0, r.uniform(.72, 1.15) if r.random() < .3 else 1)
            x += long + r.uniform(.12, .8)
        y += size * r.uniform(1.5, 3)
    return s


def lines(s, r, most=40):
    """Cut the lines of a sheet out the way the plan reader finds them: roughly."""
    im = wear(s.im, r)
    grey_ = cv2.cvtColor(im, cv2.COLOR_RGB2GRAY)
    order = r.permutation(len(s.texts))[:most]
    for i in order:
        t = s.texts[i]
        want = plain(t['text'])
        if not want or len(want) > 40 or t['h'] < 7:
            continue
        h = t['h'] * r.uniform(.98, 1.42)
        w = t['w'] + t['h'] * r.uniform(-.02, .55)
        k = HEIGHT / h
        W = int(round(w * k))
        if W > WIDTH or W < 8:
            continue
        a = math.radians(-t['deg'] + r.normal(0, .9))
        c, n = math.cos(a) / k, math.sin(a) / k
        x, y = t['x'] + r.normal(0, .05) * t['h'], t['y'] + r.normal(0, .045) * t['h']
        M = np.float32([[c, -n, x - c * W / 2 + n * HEIGHT / 2], [n, c, y - n * W / 2 - c * HEIGHT / 2]])
        flags = cv2.INTER_AREA if k < 1 else pick(r, cv2.INTER_LINEAR, cv2.INTER_CUBIC)
        q = grey_
        if k < .6:
            q = cv2.GaussianBlur(q, (0, 0), .35 / k)
        out = cv2.warpAffine(q, M, (W, HEIGHT), flags=(cv2.INTER_LINEAR if flags == cv2.INTER_AREA else flags) | cv2.WARP_INVERSE_MAP, borderMode=cv2.BORDER_REPLICATE)
        yield normal(out), want


def normal(g):
    """Dark ink on light paper, stretched to the full range."""
    lo, hi = np.percentile(g, 2), np.percentile(g, 95)
    x = ((g.astype(np.float32) - lo) / max(24., hi - lo)).clip(0, 1)
    if np.median(x) < .4:
        x = 1 - x
    return (x * 255).astype(np.uint8)


# Every new shape costs the graphics card ten seconds of preparation, so there are only a few: width and lines in a batch.
SHAPES = ((64, 192), (112, 192), (176, 192), (288, 160), (560, 80))


def batches(seed):
    """Lines and their letters as numbers, for ever."""
    from plans import compose
    cv2.setNumThreads(1)
    r = np.random.default_rng((seed, int(time.time())))
    some = {w: [] for w, _ in SHAPES}
    while True:
        try:
            for g, t in lines(compose(r) if r.random() < .04 else scraps(r), r):
                some[next(w for w, _ in SHAPES if w >= g.shape[1])].append((g, t))
        except Exception as e:
            print('skipped:', repr(e)[:160], flush=True)
        for w, n in SHAPES:
            if len(some[w]) < n:
                continue
            part, some[w] = some[w][:n], some[w][n:]
            x = np.full((n, HEIGHT, w), 255, np.uint8)
            for i, (g, _) in enumerate(part):
                x[i, :, :g.shape[1]] = g
            yield x, np.concatenate([[INDEX[c] for c in t] for _, t in part]).astype(np.int64), np.array([len(t) for _, t in part], np.int64)


def show():
    r = np.random.default_rng(int(time.time()))
    rows = []
    while len(rows) < 26:
        for g, t in list(lines(scraps(r), r))[:5]:
            q = np.full((HEIGHT + 4, WIDTH), 200, np.uint8)
            q[2:-2, :g.shape[1]] = g
            rows.append(q)
            print(len(rows), t)
    cv2.imencode('.png', np.concatenate([np.concatenate(rows[:13]), np.concatenate(rows[13:26])], 1))[1].tofile(sys.argv[1])


if __name__ == '__main__':
    show()
