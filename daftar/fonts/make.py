"""Cuts Cairo, the store's own letters, down to what a shop's book can contain and writes it inside fonts.css.
   python3 make.py <Cairo[slnt,wght].ttf> <IBMPlexSans[wdth,wght].ttf>   (needs fonttools; with brotli the result is smaller)
   Cairo has no sign for the Turkish lira, so that one sign is taken from IBM Plex Sans. Both are under the Open Font License."""
import base64, os, sys
from fontTools import subset
from fontTools.ttLib import TTFont
from fontTools.varLib import instancer

try:
    import brotli  # noqa: F401
    FLAVOR = 'woff2'
except ImportError:
    FLAVOR = 'woff'
HERE = os.path.dirname(os.path.abspath(__file__))
CSS = os.path.join(HERE, '../app/src/main/assets/fonts/fonts.css')
R = lambda *pairs: [c for a, b in pairs for c in range(a, b + 1)]
# Arabic with the letters Kurdish and Persian keyboards put into names, Latin with Turkish, digits and arrows
LETTERS = [0x20, 0xA0, 0x200C, 0x200D, 0x200E, 0x200F] + R((0x0600, 0x061F), (0x0620, 0x065F), (0x0660, 0x066D), (0x0670, 0x0671), (0x06F0, 0x06F9), (0x21, 0x7E), (0xA1, 0xAC), (0xAE, 0xFF), (0x2010, 0x2015), (0x2018, 0x201E)) + [
    0x0679, 0x067E, 0x0686, 0x0688, 0x0691, 0x0695, 0x0698, 0x06A4, 0x06A9, 0x06AF, 0x06B5, 0x06BA, 0x06BE, 0x06C0, 0x06C1, 0x06C6, 0x06C7, 0x06CA, 0x06CC, 0x06CE, 0x06D0, 0x06D2, 0x06D4, 0x06D5,
    0x011E, 0x011F, 0x0130, 0x0131, 0x015E, 0x015F, 0x2022, 0x2026, 0x20AC, 0x2190, 0x2191, 0x2192, 0x2193, 0x2212, 0x2248]


def cut(path, letters, features, axes):
    font = TTFont(path)
    options = subset.Options()
    options.layout_features, options.hinting, options.notdef_outline = features, False, True
    options.drop_tables += ['DSIG']
    tool = subset.Subsetter(options)
    tool.populate(unicodes=letters)
    tool.subset(font)
    font = instancer.instantiateVariableFont(font, axes)
    missing = [hex(c) for c in letters if c not in font.getBestCmap()]
    font.flavor = FLAVOR
    out = '/tmp/cut.' + FLAVOR
    font.save(out)
    print(os.path.basename(path), os.path.getsize(out), 'bytes; not in the font:', ' '.join(missing) or 'nothing')
    return base64.b64encode(open(out, 'rb').read()).decode()


face = '@font-face{font-family:%s;src:url(data:font/' + FLAVOR + ';base64,%s) format("' + FLAVOR + '");font-weight:%s;font-display:block}\n'
css = '/* Cairo, the letters of the UCHIHA store, under the Open Font License (OFL.txt), cut down to what a shop\'s book can contain.\n   Written inside this file so that no phone can refuse to load it. Made by fonts/make.py. */\n'
css += face % ('Cairo', cut(sys.argv[1], LETTERS, ['ccmp', 'init', 'medi', 'fina', 'rlig', 'liga', 'calt', 'mark', 'mkmk', 'kern', 'locl', 'rvrn'], {'wght': (400, 800), 'slnt': 0}), '400 800')
css += face % ('Lira', cut(sys.argv[2], [0x20BA], ['kern'], {'wght': (400, 700), 'wdth': 100}), '400 800')
open(CSS, 'w').write(css)
