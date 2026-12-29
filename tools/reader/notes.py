"""What draughtsmen write on plans: dimensions, room names, levels, axes, tables."""
import math
import numpy as np
from pen import FONTS
from style import grey, pick, vivid

ROOMS = {
    'he': dict(
        living=['סלון', 'חדר מגורים', 'סלון ופינת אוכל', 'פינת משפחה', 'חלל מגורים'], kitchen=['מטבח', 'מטבח ופינת אוכל', 'מטבחון'],
        dining=['פינת אוכל', 'פ. אוכל', 'פ.אוכל'], bed=['חדר שינה', 'ח. שינה', 'ח. שינה הורים', 'חדר שינה הורים', 'חדר ילדים', 'ח. ילדים', 'חדר הורים', 'ח.שינה ילד', 'יחידת הורים', 'חדר', 'ח. אורחים'],
        bath=['חדר רחצה', 'ח. רחצה', 'ח.רחצה', 'אמבטיה', 'חדר אמבטיה', 'ח. רחצה הורים', 'מקלחת'], wc=['שירותים', 'שירותי אורחים', 'ש. אורחים', 'ש.אורחים'],
        laundry=['חדר כביסה', 'כביסה', 'ח. כביסה', 'שירות'], closet=['חדר ארונות', 'ח. ארונות', 'ארונות'], storage=['מחסן', 'אחסנה', 'מזווה', 'מזוה'],
        hall=['כניסה', 'מבואה', 'מסדרון', 'פרוזדור', 'הול', 'לובי', 'מעבר'], office=['חדר עבודה', 'ח. עבודה', 'משרד', 'פינת עבודה'],
        safe=['ממ"ד', 'ממד', 'מ.מ.ד', 'ממ״ד'], garage=['חניה', 'חנייה', 'חניה מקורה', 'מוסך'], terrace=['מרפסת', 'מרפסת שמש', 'מרפסת גג', 'גג', 'מרפסת שירות'],
        stairs=['חלל מדרגות', 'מדרגות', 'חדר מדרגות'], tech=['חדר טכני', 'מערכות טכניות', 'חדר מכונות', 'פיר'], well=['חצר אנגלית', 'חצר פנימית', 'חצר'],
        void=['חלל כפול', 'חלל עובר'], gym=['חדר כושר', 'חדר משחקים', 'חדר משפחה', 'חדר קולנוע'], lift=['מעלית', 'פיר מעלית'], pool=['בריכה', 'בריכת שחיה', 'בריכת שחייה'], garden=['גינה', 'גינון', 'דשא', 'חצר']),
    'en': dict(
        living=['LIVING ROOM', 'Living Room', 'Living', 'LIVING', 'LOUNGE', 'Lounge', 'GREAT ROOM', 'FAMILY ROOM', 'Family Room', 'SITTING ROOM'], kitchen=['KITCHEN', 'Kitchen', 'KITCHENETTE', 'KIT.'],
        dining=['DINING', 'Dining Room', 'DINING ROOM', 'Dining'], bed=['BEDROOM', 'Bedroom', 'BEDROOM 1', 'BEDROOM 2', 'Bedroom 3', 'MASTER BEDROOM', 'Master Bedroom', 'BED 1', 'BED 2', 'BEDRM', 'Guest Room', 'KIDS ROOM', 'PRIMARY SUITE'],
        bath=['BATH', 'Bathroom', 'BATHROOM', 'Bath', 'ENSUITE', 'En-suite', 'M. BATH', 'SHOWER'], wc=['WC', 'W.C.', 'POWDER', 'Powder Room', 'TOILET'],
        laundry=['LAUNDRY', 'Laundry', 'UTILITY', 'Utility'], closet=['CLOSET', 'WIC', 'W.I.C.', 'WALK-IN CLOSET', 'WARDROBE', 'CL.'], storage=['STORAGE', 'Storage', 'STORE', 'PANTRY', 'Pantry'],
        hall=['HALL', 'Hall', 'ENTRY', 'Entry', 'FOYER', 'Foyer', 'CORRIDOR', 'LOBBY', 'Hallway'], office=['OFFICE', 'Office', 'STUDY', 'Study', 'DEN'],
        safe=['SAFE ROOM'], garage=['GARAGE', 'Garage', 'CARPORT', '2 CAR GARAGE'], terrace=['TERRACE', 'Terrace', 'BALCONY', 'Balcony', 'DECK', 'PATIO', 'PORCH', 'Roof Terrace'],
        stairs=['STAIRS', 'UP', 'DN', 'Stairs'], tech=['MECH.', 'MECHANICAL', 'BOILER', 'PLANT ROOM'], well=['LIGHT WELL', 'COURTYARD', 'Courtyard', 'PATIO'],
        void=['VOID', 'OPEN TO BELOW', 'Void'], gym=['GYM', 'PLAYROOM', 'Games Room', 'MEDIA ROOM', 'CINEMA'], lift=['LIFT', 'ELEVATOR', 'ELEV.'], pool=['POOL', 'Pool', 'SWIMMING POOL'], garden=['GARDEN', 'Garden', 'LAWN', 'YARD']),
    'xx': dict(
        living=['Wohnzimmer', 'Salon', 'Séjour', 'SALA', 'Soggiorno', 'Woonkamer', 'Estar', 'Гостиная'], kitchen=['Küche', 'Cuisine', 'COCINA', 'Cucina', 'Keuken', 'Cozinha', 'Кухня'],
        dining=['Essen', 'Comedor', 'Salle à manger', 'Pranzo'], bed=['Schlafen', 'Zimmer', 'Chambre', 'CHAMBRE 1', 'DORMITORIO', 'Camera', 'Slaapkamer', 'Quarto', 'HABITACIÓN', 'Спальня'],
        bath=['Bad', 'Salle de bain', 'SDB', 'BAÑO', 'Bagno', 'Badkamer', 'Banheiro', 'Ванная'], wc=['WC', 'Gäste-WC', 'ASEO', 'Toilet'], laundry=['HWR', 'Buanderie', 'LAVADERO', 'Lavanderia'],
        closet=['Ankleide', 'Dressing', 'VESTIDOR'], storage=['Abstellraum', 'Cellier', 'DESPENSA', 'Berging', 'Keller'], hall=['Flur', 'Diele', 'Entrée', 'Dégagement', 'HALL', 'PASILLO', 'Ingresso'],
        office=['Büro', 'Bureau', 'ESTUDIO', 'Studio', 'Arbeiten'], safe=['Zimmer'], garage=['Garage', 'GARAJE', 'Box'], terrace=['Terrasse', 'Balkon', 'TERRAZA', 'Terrazza', 'Balcon', 'Loggia'],
        stairs=['Treppe', 'auf', 'ab', 'SUBE', 'BAJA'], tech=['Technik', 'Heizung', 'Chaufferie'], well=['Patio', 'Innenhof'], void=['Luftraum', 'Vide', 'VACÍO'],
        gym=['Hobbyraum', 'Fitness', 'Salle de jeux'], lift=['Aufzug', 'Ascenseur', 'ASCENSOR'], pool=['Piscine', 'PISCINA', 'Pool'], garden=['Garten', 'Jardin', 'JARDÍN']),
}
NOTES = {
    'he': ['קו בניין', 'קו מגרש', 'מעקה תקני', 'H=110', 'קו קומה מעל', 'גבס', 'חיפוי אבן', 'קורת פרגולה', 'שיפוע 1.5%', 'סבכה', 'דלת אש', 'מעקה זכוכית', 'קו הקלה', 'ריצוף חוץ', 'צמ"ג4"', 'ניקוז 2%',
           'גדר חדשה', 'תקרה מונמכת', 'חלון ממ"ד', 'קיר בטון', 'UK=0.00', 'ארון חשמל', 'מזגן', 'עמוד פלדה', 'קו גג מעל', 'ארון כיבוי אש'],
    'en': ['SMOKE DETECTOR', 'LINE OF ROOF ABOVE', 'H=2.40', 'GLASS RAILING', 'DRAIN', 'SEE DETAIL A-5', 'BEAM ABOVE', 'REF.', 'DW', 'W/D', 'T.V.', '2x6 STUD', 'SLOPE 2%', 'PROPERTY LINE', 'SETBACK', 'A.C. UNIT',
           'EXISTING WALL', 'NEW WALL', 'CLG. HT. 9\'-0"', 'TYP.', 'FLOOR DRAIN', 'SHELF & ROD', 'NOT TO SCALE', 'FIRE DOOR', 'SHAFT', 'R=0.90'],
    'xx': ['Brüstung 90', 'OK +2.80', 'h=2.50', 'Estrich', 'DDA', 'Unterzug', 'pente 2%', 'Allège 0.90', 'Hauteur', 'RD', 'pavimento', 'NIVEL', 'proyección', 'Estufa', 'Kamin'],
}
TITLES = {'he': ['קומת קרקע', 'תכנית קומת קרקע', 'קומה א', 'קומת מרתף', 'עליית גג', 'תכנית קומה ראשונה', 'תכנית גגות', 'תכנית העמדה', 'קומה 1'],
          'en': ['GROUND FLOOR PLAN', 'FIRST FLOOR', 'Second Floor Plan', 'BASEMENT PLAN', 'FLOOR PLAN', 'ATTIC', 'Upper Level', 'MAIN LEVEL', 'Level 1', 'SITE PLAN'],
          'xx': ['Erdgeschoss', 'Obergeschoss', 'Rez-de-chaussée', 'Étage 1', 'PLANTA BAJA', 'PLANTA ALTA', 'Piano terra', 'Grundriss EG', 'Kellergeschoss', 'Dachgeschoss']}


def face(r, lang):
    fonts = FONTS['hebrew'] if lang == 'he' else FONTS['latin']
    return fonts[r.integers(len(fonts))]


def visual(text):
    """Hebrew runs right to left; the imaging library lays glyphs out left to right."""
    if not any('\u0590' <= c <= '\u05ff' for c in text):
        return text
    out, num = [], ''
    for c in text:
        if c.isdigit() or c in '.,%=/' and num:
            num += c
            continue
        if num:
            out.append(num)
            num = ''
        out.append({'(': ')', ')': '('}.get(c, c))
    if num:
        out.append(num)
    return ''.join(reversed(out))


def metres(r, v, kind):
    """A length as written on a drawing, and its value in metres."""
    if kind == 'cm':
        q = round(v * 100)
        return str(q), q / 100
    if kind == 'mm':
        q = int(round(v * 100) * 10)
        s = str(q)
        if r.random() < .12 and q >= 1000:
            s = s[:-3] + pick(r, ' ', ',') + s[-3:]
        return s, q / 1000
    if kind == 'm':
        q = round(v, 2)
        return f'{q:.2f}'.replace('.', pick(r, '.', '.', ',')), q
    if kind == 'm2':
        q = round(v, 2)
        return f'{q:.2f}' + pick(r, 'm', ' m', ' מ\'', 'm.'), q
    total = round(v / .0254)
    f, i = divmod(total, 12)
    if f == 0:
        return f'{i}"', total * .0254
    return (f"{f}'-{i}\"" if r.random() < .7 else f"{f}' {i}\"") if i or r.random() < .6 else f"{f}'", total * .0254


def tick(s, st, x, y, vertical):
    k, c = st.tick, st.dim
    s.home()
    a = .06
    if k == 0:
        s.line((x - a, y + a), (x + a, y - a), c, max(1, st.dw * 1.4))
    elif k == 1:
        s.oval(x, y, .025, .025, c, 1, c)
    elif k == 2:
        s.line((x - a, y - a), (x + a, y + a), c, max(1, st.dw * 1.4))
        s.line((x - a, y), (x + a, y), c, 1)
        s.line((x, y - a), (x, y + a), c, 1)
    elif k == 3:
        for q in (-1, 1):
            p = [(x, y), (x + q * .12, y - .03), (x + q * .12, y + .03)] if not vertical else [(x, y), (x - .03, y + q * .12), (x + .03, y + q * .12)]
            s.poly(p, c, 1, c)
    elif k == 4:
        s.line((x, y - .08), (x, y + .08), c, 1) if not vertical else s.line((x - .08, y), (x + .08, y), c, 1)
    else:
        s.line((x - a, y + a), (x + a, y - a), c, 1)
        s.line((x - a, y - a), (x + a, y + a), c, 1)
    s.points['tick'].append((x * s.ppm, y * s.ppm))


def chain(s, st, r, at, stops, vertical, path, side=-1, reach=0.0, unit=None):
    """A dimension line through `stops`, `at` metres across. Every length between two ticks is written."""
    stops = sorted(stops)
    if len(stops) < 2:
        return
    unit = unit or st.units_of_dims
    c, lw = st.dim, st.dw
    p = (lambda u: (at, u)) if vertical else (lambda u: (u, at))
    over = r.uniform(0, .18) if r.random() < .6 else 0
    s.home()
    s.line(p(stops[0] - over), p(stops[-1] + over), c, lw)
    size = st.dim_size
    gap = r.random()
    for u in stops:
        x, y = p(u)
        tick(s, st, x, y, vertical)
        if reach:
            q = r.uniform(.05, .15)
            s.line((x + (q if vertical else 0) * -np.sign(reach), y + (0 if vertical else q) * -np.sign(reach)),
                   (x + (reach if vertical else 0), y + (0 if vertical else reach)), c, 1)
    for a, b in zip(stops, stops[1:]):
        L = b - a
        text, value = metres(r, L, unit)
        w = len(text) * size * .62
        m = (a + b) / 2
        if w > L * 1.05:
            if r.random() < .5:
                continue
            m += pick(r, -1, 1) * (L / 2 + w * .6) if r.random() < .4 else 0
        off = side * size * r.uniform(.72, .95)
        paper = None
        if gap < .22:
            off, paper = 0, st.paper
        elif gap < .36:
            off = 0
        x, y = p(m)
        x, y = (x + off, y) if vertical else (x, y + off)
        s.text(text, x, y, size, path, st.dim if r.random() < .6 else st.word, 90 if vertical else 0, 'number', paper, spacing=0, value=value)


def label(s, st, r, kind, x, y, area, path, lang):
    names = ROOMS[lang].get(kind) or ROOMS['en'][kind]
    name = visual(names[r.integers(len(names))])
    size = st.word_size * r.uniform(.8, 1.15)
    bold = int(r.random() < .2)
    s.text(name, x, y, size, path, st.word, 90 if r.random() < .04 else 0, 'word', st.paper if r.random() < .08 else None, bold, r.uniform(0, .25) if lang != 'he' and r.random() < .15 else 0)
    if r.random() < .38:
        q = f'{area:.{r.integers(0, 3)}f}'
        q += pick(r, ' m²', 'm2', ' sqm', ' m²') if lang != 'he' else pick(r, ' ' + visual('מ"ר'), 'm2', '')
        if r.random() < .15:
            q = pick(r, 'A=', 'S=', '') + q
        s.text(q, x, y + size * 1.7, size * .8, path, st.word, 0, 'number')


def level(s, st, r, x, y, path):
    R = r.uniform(.09, .15)
    c = st.word
    s.home()
    s.oval(x, y, R, R, c, 1, st.paper)
    for a in (0, 180):
        s.fill([(x, y)] + [(x + R * math.cos(math.radians(a + q * 15)), y + R * math.sin(math.radians(a + q * 15))) for q in range(7)], c)
    v = r.uniform(-3.5, 7)
    t = f'{v:+.2f}' + (f'={v + 65:.2f}' if r.random() < .4 else '')
    size = st.dim_size * 1.1
    s.line((x, y - R * 1.5), (x + len(t) * size * .7 + .2, y - R * 1.5), c, 1) if r.random() < .5 else None
    s.text(t, x + R * 1.6 + len(t) * size * .32, y - size * .2, size, path, c, 0, 'number')


def axes(s, st, r, xs, ys, box, path):
    x0, y0, x1, y1 = box
    c = grey(r.uniform(60, 190)) if r.random() < .7 else vivid(r)
    R = r.uniform(.18, .32)
    for vertical, lines in ((True, xs), (False, ys)):
        for k, u in enumerate(lines):
            a, b = ((u, y0), (u, y1)) if vertical else ((x0, u), (x1, u))
            s.dashed(a, b, c, 1, .5, .12, True)
            for p in (a, b):
                if r.random() < .6:
                    s.oval(p[0], p[1], R, R, c, 1, st.paper)
                    s.text(str(k + 1) if vertical else chr(65 + k % 26), p[0], p[1], R * .9, path, c, 0, 'number' if vertical else 'word')


def section(s, st, r, x, y, path):
    R = r.uniform(.2, .35)
    c = st.word
    s.oval(x, y, R, R, c, 1, st.paper)
    a = r.integers(4) * 90
    q = [(x + R * 1.45 * math.cos(math.radians(a + t)), y + R * 1.45 * math.sin(math.radians(a + t))) for t in (-45, 0, 45)]
    s.poly([(x + R * math.cos(math.radians(a - 60)), y + R * math.sin(math.radians(a - 60))), (x + R * 1.7 * math.cos(math.radians(a)), y + R * 1.7 * math.sin(math.radians(a))),
            (x + R * math.cos(math.radians(a + 60)), y + R * math.sin(math.radians(a + 60)))], c, 1, c)
    s.oval(x, y, R * .96, R * .96, c, 1, st.paper)
    s.text(pick(r, 'A', 'B', '1', '2', 'א', 'ב', 'A-1'), x, y, R * .8, path, c, 0, 'word')


def north(s, st, r, x, y, path):
    R, a = r.uniform(.4, .9), r.uniform(0, 6.28)
    c = st.word
    s.oval(x, y, R, R, c, 1)
    p = lambda t, q: (x + q * R * math.cos(a + t), y + q * R * math.sin(a + t))
    s.poly([p(0, 1.1), p(2.6, .9), p(math.pi, .35), p(-2.6, .9)], c, 1, None)
    s.fill([p(0, 1.1), p(2.6, .9), p(math.pi, .35)], c)
    s.text(pick(r, 'N', 'צ'), *p(0, 1.4), .25, path, c)


def leader(s, st, r, x, y, path, lang):
    c = st.word if r.random() < .6 else st.dim
    dx, dy = r.uniform(-1.8, 1.8), r.uniform(-1.4, 1.4)
    X, Y = x + dx, y + dy
    text = visual(NOTES[lang][r.integers(len(NOTES[lang]))])
    size = st.dim_size * r.uniform(.75, 1.1)
    w = len(text) * size * .55
    e = pick(r, -1, 1)
    s.path([(x, y), (X, Y), (X + e * w, Y)], c, 1)
    a = math.atan2(Y - y, X - x)
    s.poly([(x, y), (x + .13 * math.cos(a + .2), y + .13 * math.sin(a + .2)), (x + .13 * math.cos(a - .2), y + .13 * math.sin(a - .2))], c, 1, c)
    s.text(text, X + e * w / 2, Y - size * .8, size, path, c, 0, 'word')


def title_block(s, st, r, x, y, w, h, path, lang):
    """A table of text: nothing in it is a building."""
    c = st.word
    rows, cols = int(r.integers(3, 14)), int(r.integers(1, 6))
    s.home()
    s.erase(x, y, x + w, y + h)
    s.box(x, y, x + w, y + h, c, max(1, st.fw), st.paper)
    for k in range(1, rows):
        s.line((x, y + h * k / rows), (x + w, y + h * k / rows), c, 1)
    cuts = sorted(r.uniform(.1, .9, cols - 1))
    for q in cuts:
        s.line((x + w * q, y), (x + w * q, y + h * r.uniform(.4, 1)), c, 1)
    for k in range(rows):
        for q in [0, *cuts]:
            if r.random() < .55:
                pool = NOTES[lang] + TITLES[lang]
                t = visual(pool[r.integers(len(pool))])
                size = min(h / rows * .42, .22)
                if size > .06:
                    s.text(t, x + w * q + len(t) * size * .35 + .1, y + h * (k + .5) / rows, size, path, c, 0, 'word')
