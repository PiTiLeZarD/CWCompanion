"""Draws the radios' LCD fonts, dot by dot, into src/fonts. Run it after changing a glyph:

    uv run --with fonttools --with brotli scripts/fonts.py

One LCD dot is 100 units, so a font set at (its height in dots) x (dot size) lands exactly on the dots.
"""
import math, pathlib
from fontTools.fontBuilder import FontBuilder
from fontTools.pens.ttGlyphPen import TTGlyphPen

OUT = pathlib.Path(__file__).parent.parent / 'src/fonts'
DOT = 100

def save(name, glyphs, height, descent=0):
    """glyphs: {char: (list of polygons, advance)}, in units, y up from the baseline."""
    names = {c: f'u{ord(c):04X}' for c in glyphs}
    fb = FontBuilder(height + descent, isTTF=True)
    fb.setupGlyphOrder(['.notdef', *names.values()])
    fb.setupCharacterMap({ord(c): n for c, n in names.items()})
    outlines, metrics = {'.notdef': TTGlyphPen(None).glyph()}, {'.notdef': (0, 0)}
    for c, (polygons, advance) in glyphs.items():
        pen = TTGlyphPen(None)
        for first, *rest in polygons:
            pen.moveTo(first)
            for p in rest: pen.lineTo(p)
            pen.closePath()
        outlines[names[c]] = pen.glyph()
        metrics[names[c]] = (advance, min((x for p in polygons for x, _ in p), default=0)) # the left edge, or it would be shifted to 0
    fb.setupGlyf(outlines)
    fb.setupHorizontalMetrics(metrics)
    fb.setupHorizontalHeader(ascent=height, descent=-descent)
    fb.setupNameTable({'familyName': name, 'styleName': 'Regular'})
    fb.setupOS2(sTypoAscender=height, sTypoDescender=-descent, sTypoLineGap=0, usWinAscent=height, usWinDescent=descent)
    fb.setupPost()
    fb.font.flavor = 'woff2'
    fb.save(OUT / f'{name}.woff2')

def build(name, glyphs, height, descent=0, dot=DOT):
    """glyphs: {char: (rows of booleans, advance in dots)}. dot < 100 leaves a gap between dots."""
    def polygons(rows):
        for y, row in enumerate(rows):
            x = 0
            while x < len(row):
                end = x + 1
                if row[x]:
                    while dot == DOT and end < len(row) and row[end]:
                        end += 1
                    x0, x1, top = x * DOT, (end - 1) * DOT + dot, (height - y) * DOT
                    yield [(x0, top), (x1, top), (x1, top - dot), (x0, top - dot)]
                x = end
    save(name, {c: (list(polygons(rows)), advance * DOT) for c, (rows, advance) in glyphs.items()}, height * DOT, descent * DOT)

# 5x7 characters, the usual character-LCD shapes: five columns each, top dot in the lowest bit
CHARS = {
    ' ': '0000000000', '0': '3E5149453E', '1': '00427F4000', '2': '4261514946', '3': '2141454B31', '4': '1814127F10', '5': '2745454539',
    '6': '3C4A494930', '7': '0171090503', '8': '3649494936', '9': '064949291E', 'A': '7E1111117E', 'B': '7F49494936', 'C': '3E41414122',
    'D': '7F4141221C', 'E': '7F49494941', 'F': '7F09090901', 'G': '3E4149497A', 'H': '7F0808087F', 'I': '00417F4100', 'J': '2040413F01',
    'K': '7F08142241', 'L': '7F40404040', 'M': '7F020C027F', 'N': '7F0408107F', 'O': '3E4141413E', 'P': '7F09090906', 'Q': '3E4151215E',
    'R': '7F09192946', 'S': '4649494931', 'T': '01017F0101', 'U': '3F4040403F', 'V': '1F2040201F', 'W': '3F4038403F', 'X': '6314081463',
    'Y': '0708700807', 'Z': '6151494543', 'd': '384444487F', 'k': '7F10284400', 'o': '3844444438', 'z': '4464544C44', '.': '0060600000',
    ',': '0050300000', ':': '0036360000', ';': '0056360000', '?': '0201510906', '/': '2010080402', '=': '1414141414', '+': '08083E0808',
    '-': '0808080808', '(': '001C224100', ')': '0041221C00', "'": '0005030000', '"': '0007000700', '!': '00005F0000', '*': '14083E0814',
    '%': '2313086462', '&': '3649552250', '#': '147F147F14', '—': '0808080808', '…': '4000400040', '▼': '02060E0602',
}
def columns(hexes):
    cols = bytes.fromhex(hexes)
    return [[bool(c >> y & 1) for c in cols] for y in range(8)]
char_lcd = {c: (columns(h), 6) for c, h in CHARS.items()}
build('lcd-dots', char_lcd, 7, 1, dot=86)
# on a graphic LCD the dots touch, and the meter scale is dotted three to a gap
build('lcd-pixels', {**char_lcd, '·': ([[0, 0, 0]] * 3 + [[0, 1, 0]], 3)}, 7, 1)

# 3x5 digits for the FT-891's meter scale, one octal digit per row
TINY = {'0': '75557', '1': '26227', '2': '71747', '3': '71717', '4': '55711', '5': '74717', '6': '74757', '7': '71111', '8': '75757', '9': '75717', 'd': '11757', 'B': '65656', ' ': '00000'}
tiny = {c: ([[bool(int(r) >> b & 1) for b in (2, 1, 0)] for r in rows], 4) for c, rows in TINY.items()}
build('lcd-tiny', {**tiny, '_': ([[0] * 4] * 4 + [[1] * 4], 4)}, 5, 1)

def yaesu(segments, w=9, h=17):
    """Tall squared digit with two-dot strokes: seven segments with the outer corners cut, and a thin slash through zero."""
    g = [[False] * w for _ in range(h)]
    def fill(x0, x1, y0, y1):
        for y in range(y0, y1):
            for x in range(x0, x1): g[y][x] = True
    m = h // 2
    s = set(segments)
    for seg, box in {'a': (0, w, 0, 2), 'd': (0, w, h - 2, h), 'g': (0, w, m - 1, m + 1), 'f': (0, 2, 0, m + 1), 'b': (w - 2, w, 0, m + 1), 'e': (0, 2, m - 1, h), 'c': (w - 2, w, m - 1, h)}.items():
        if seg in s: fill(*box)
    for need, absent, x, y in [('af', '', 0, 0), ('ab', '', w - 1, 0), ('de', '', 0, h - 1), ('cd', '', w - 1, h - 1), ('bg', 'c', w - 1, m), ('eg', 'f', 0, m - 1), ('fg', 'e', 0, m), ('cg', 'b', w - 1, m - 1)]:
        if s >= set(need) and not s & set(absent): g[y][x] = False
    if s == set('abcdef'):
        for y in range(3, h - 3):
            g[y][w - 3 - (y - 3) * (w - 4) // (h - 6)] = True
    return g
yaesu_digits = {str(d): (yaesu(s), 10) for d, s in enumerate(['abcdef', '', 'abdeg', 'abcdg', 'bcfg', 'acdfg', 'acdefg', 'abc', 'abcdefg', 'abcdfg'])}
yaesu_digits['1'] = ([[c == '#' for c in r] for r in ['...##'] * 2 + ['.####'] * 2 + ['...##'] * 11 + ['.######'] * 2], 10)
yaesu_digits['.'] = ([[0] * 4] * 14 + [[0, 1, 1, 1]] * 3, 5)
yaesu_digits['o'] = ([[0] * 8] * 6 + yaesu('abcdef', 8, 11), 9) # the small last zero
build('ft891', yaesu_digits, 17)

def pen(paths, w, h, stroke, top=0):
    """Bold digit drawn with a round pen along lines whose corners are rounded, then snapped to dots."""
    points = []
    for radius, path in paths:
        line = [path[0]]
        for a, b, c in zip(path, path[1:], path[2:]):
            def toward(p): # where the bend starts, on the way from b to p
                d = math.dist(b, p); t = min(radius, d / 2) / d
                return b[0] + (p[0] - b[0]) * t, b[1] + (p[1] - b[1]) * t
            p, q = toward(a), toward(c)
            line += [tuple((1 - t) ** 2 * p[i] + 2 * t * (1 - t) * b[i] + t * t * q[i] for i in (0, 1)) for t in [k / 8 for k in range(9)]]
        line.append(path[-1])
        for a, b in zip(line, line[1:]):
            n = max(1, int(math.dist(a, b) * 4))
            points += [(a[0] + (b[0] - a[0]) * k / n, a[1] + (b[1] - a[1]) * k / n) for k in range(n + 1)]
    return [[False] * w] * top + [[any(math.dist((x + .5, y + .5), p) <= stroke / 2 for p in points) for x in range(w)] for y in range(h)]
W, H, K = 21, 29, 5 # digit width, height and stroke
L, R, T, B, M, C = K / 2, W - K / 2, K / 2, H - K / 2, 14, W / 2
def ring(l, r, t, b): return [(l, (t + b) / 2), (l, t), (r, t), (r, b), (l, b), (l, (t + b) / 2)]
ICOM = {
    '0': [(7, ring(L, R, T, B))],
    '1': [(0, [(5, 7.5), (11.5, T), (11.5, H + 3)])],
    '2': [(7, [(L, 9), (L, T), (R, T), (R, 12), (L, B)]), (0, [(L, B), (W + 3, B)])],
    '3': [(7, [(L, 7.5), (L, T), (R - .5, T), (R - .5, M), (8, M)]), (7, [(8, M), (R, M), (R, B), (L, B), (L, 21.5)])],
    '4': [(0, [(14.5, H + 3), (14.5, T), (L, 19.5), (W + 3, 19.5)])],
    '5': [(0, [(W, T), (4, T), (3.5, 13)]), (7, [(3.5, 13), (R, 11), (R, B), (L, B), (L, 21.5)])],
    '6': [(7, ring(L, R, 11.5, B)), (9, [(L, 19), (L, T), (R - 1, T)])],
    '7': [(0, [(-3, T), (R, T), (7, H + 3)])],
    '8': [(6, ring(3.2, R - .7, T, 13.5)), (6, ring(L, R, 13.5, B))],
    '9': [(7, ring(L, R, T, 17.5)), (9, [(R, 10), (R, B), (3.5, B)])],
}
icom = {c: (pen(p, W, H, K), 24) for c, p in ICOM.items()}
icom['.'] = ([[0] * 6] * 24 + [[0] + [1] * 5] * 5, 9)
icom['o'] = (pen([(5, ring(2.25, 14.75, 2.25, 17.75))], 17, 20, 4.5, top=9), 18) # the small last zero
build('ic7100', icom, H)

def segments(name, w, h, shapes, chars, advance, dot):
    """Segment LCD. shapes: the top-left segments, in a w x h box with y down; the others are their mirror images. Leans right like the real one."""
    flip = {'x': lambda p: [(w - x, y) for x, y in p], 'y': lambda p: [(x, h - y) for x, y in p]}
    def shape(seg):
        base, mirrors = MIRRORS.get(seg, (seg, ''))
        p = shapes[base]
        for m in mirrors: p = flip[m](p)
        return p
    def units(p): return [(round((x + (h - y) * 0.1) * 10), round((h - y) * 10)) for x, y in p]
    glyphs = {c: ([units(shape(s)) for s in segs.split()], advance * 10) for c, segs in chars.items()}
    x, size, width = dot # the point sits in the gap before the next digit
    glyphs['.'] = ([units([(x, h - size), (x + size, h - size), (x + size, h), (x, h)])], width * 10)
    glyphs[':'] = ([units([(x, y), (x + size, y), (x + size, y + size), (x, y + size)]) for y in (h * 0.3, h * 0.62)], width * 10)
    save(name, glyphs, h * 10)

# a to f clockwise from the top, g1 g2 the middle, then the diagonals h j k m and the uprights i l of a starburst character
MIRRORS = {'b': ('f', 'x'), 'c': ('f', 'xy'), 'd': ('a', 'y'), 'e': ('f', 'y'), 'g2': ('g1', 'x'), 'j': ('h', 'x'), 'k': ('h', 'y'), 'm': ('h', 'xy'), 'l': ('i', 'y')}
SEVEN = {'0': 'a b c d e f', '1': 'b c', '2': 'a b d e g', '3': 'a b c d g', '4': 'b c f g', '5': 'a c d f g', '6': 'a c d e f g', '7': 'a b c', '8': 'a b c d e f g', '9': 'a b c d f g'}
segments('kx2-digits', 80, 118, {
    'a': [(5, 0), (75, 0), (61, 14), (19, 14)],
    'f': [(1, 4), (15, 18), (15, 51), (8, 57), (1, 54)],
    'g': [(10, 59), (18, 52), (62, 52), (70, 59), (62, 66), (18, 66)],
}, SEVEN, 100, (-17, 14, 0))
STARBURST = {
    **{c: s.replace('g', 'g1 g2') for c, s in SEVEN.items()},
    'A': 'a b c e f g1 g2', 'B': 'a b c d g2 i l', 'C': 'a d e f', 'D': 'a b c d i l', 'E': 'a d e f g1 g2', 'F': 'a e f g1 g2', 'G': 'a c d e f g2',
    'H': 'b c e f g1 g2', 'I': 'a d i l', 'J': 'b c d e', 'K': 'e f g1 j m', 'L': 'd e f', 'M': 'b c e f h j', 'N': 'b c e f h m', 'O': 'a b c d e f',
    'P': 'a b e f g1 g2', 'Q': 'a b c d e f m', 'R': 'a b e f g1 g2 m', 'S': 'a c d f g1 g2', 'T': 'a i l', 'U': 'b c d e f', 'V': 'e f j k', 'W': 'b c e f k m',
    'X': 'h j k m', 'Y': 'h j l', 'Z': 'a d j k', ' ': '', '-': 'g1 g2', '+': 'g1 g2 i l', '/': 'j k', '?': 'a b g2 l', '=': 'd g1 g2', '*': 'g1 g2 h i j k l m',
    ',': 'k', ';': 'i k', "'": 'i', '"': 'f i', '!': 'i d', '…': '',
}
segments('kx2-text', 54, 87, {
    'a': [(3, 0), (51, 0), (44, 7), (10, 7)],
    'f': [(0, 3), (7, 10), (7, 39), (3.5, 42), (0, 40)],
    'g1': [(5, 43.5), (9, 40), (22, 40), (25.5, 43.5), (22, 47), (9, 47)],
    'h': [(9, 9), (14, 9), (21.5, 31), (21.5, 38), (17, 38), (9, 16)],
    'i': [(23.5, 9), (30.5, 9), (30.5, 38), (27, 41.5), (23.5, 38)],
}, STARBURST, 67, (-11, 8, 0))
